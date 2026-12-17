import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { checkAuthRateLimit } from "@/lib/auth-protection.functions";
import { resolvePostAuthDestination } from "@/lib/workspace-reliability";
import { ArrowLeft, Lock, Mail, Sparkles } from "@/components/icons";
import { QueLogo } from "@/components/que-logo";

// 2.6: strict allow-list on query params. `error`/`message` are sanitized to
// printable ASCII and length-capped before any rendering, so reflected XSS
// via ?error=<script>… is impossible even if a future change displays them.
const sanitizeMsg = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/[<>"'`\\\r\n\t]/g, "")
        .replace(/[^\x20-\x7E]/g, "")
        .slice(0, 200)
    : undefined;
const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
  // Sanitized at use (resolvePostAuthDestination) before any navigation.
  returnTo: z.string().max(512).optional(),
  error: z.unknown().transform(sanitizeMsg).optional(),
  message: z.unknown().transform(sanitizeMsg).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in or create account — Que" },
      {
        name: "description",
        content:
          "Sign in to your Que dashboard or create a new account to start managing bookings.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: AuthPage,
});

type View = "landing" | "main" | "forgot" | "otp" | "emaillogin";

/**
 * Security: Only whitelisted admin emails can be routed to /admin.
 * Even if the DB incorrectly assigns super_admin to a user,
 * they won't reach the admin panel without a whitelisted email.
 */
const ADMIN_EMAIL_WHITELIST = new Set(["admin@qubickle.com", "devrahmanbd@gmail.com"]);

async function destinationFor(userId: string): Promise<"/admin" | "/dashboard"> {
  // DB-level check, bounded: a slow backend must not strand a signed-in
  // user on the auth page; /dashboard is the safe default destination.
  const { data: roleData } = await Promise.race([
    supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
    new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 3_000)),
  ]);
  if (!roleData) return "/dashboard";

  // Code-level defense-in-depth: verify email is whitelisted
  const { data: userData } = await supabase.auth.getUser();
  const userEmail = userData?.user?.email?.toLowerCase();
  const emailWhitelisted = userEmail ? ADMIN_EMAIL_WHITELIST.has(userEmail) : false;

  return roleData && emailWhitelisted ? "/admin" : "/dashboard";
}

function goToDestination(destination: string, navigate: ReturnType<typeof useNavigate>) {
  if (destination === "/admin" || destination === "/dashboard") {
    void navigate({ to: destination });
  } else {
    // Validated same-origin deep link (sanitizeReturnTo); a document load
    // re-runs the local guard and lands exactly where the user was headed.
    window.location.assign(destination);
  }
}

function AuthPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signup");
  const [view, setView] = useState<View>("landing");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const [lastMethod, setLastMethod] = useState<"code" | "link" | null>(null);
  const checkLimit = useServerFn(checkAuthRateLimit);

  const passwordLocked = failedAttempts >= 2 && mode === "signin";
  const accountLocked = resendCount >= 3;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        goToDestination(
          resolvePostAuthDestination(search.returnTo, await destinationFor(data.session.user.id)),
          navigate,
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  useEffect(() => {
    if (search.error) toast.error(search.error);
    else if (search.message) toast.message(search.message);
    // Only fires when sanitized values change.
  }, [search.error, search.message]);

  async function guardLimit(action: string) {
    const limit = await checkLimit({ data: { email, action } });
    if (!limit.allowed) throw new Error(limit.message ?? "Too many attempts");
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
    if (passwordLocked) return;
    setBusy(true);
    try {
      await guardLimit(mode === "signup" ? "signup" : "signin");
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/dashboard" },
        });
        if (error) throw error;
        if (data.session)
          goToDestination(
            resolvePostAuthDestination(search.returnTo, await destinationFor(data.session.user.id)),
            navigate,
          );
        else toast.success("Check your inbox to confirm your email.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setFailedAttempts(0);
        goToDestination(
          resolvePostAuthDestination(search.returnTo, await destinationFor(data.user.id)),
          navigate,
        );
      }
    } catch (err) {
      if (mode === "signin") {
        setFailedAttempts((n) => {
          const next = n + 1;
          if (next >= 2) {
            toast.error("Too many failed attempts. Sign in with an email code instead.");
          } else {
            toast.error(err instanceof Error ? err.message : "Auth failed");
          }
          return next;
        });
      } else {
        toast.error(err instanceof Error ? err.message : "Auth failed");
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendEmailCode() {
    if (!email) {
      toast.error("Enter your email first.");
      return;
    }
    if (accountLocked) {
      toast.error("Account locked. Contact account recovery.");
      return;
    }
    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown}s before resending.`);
      return;
    }
    setBusy(true);
    try {
      await guardLimit("otp");
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setOtpSent(true);
      setLastMethod("code");
      setResendCount((n) => n + 1);
      setResendCooldown(45);
      setView("otp");
      toast.success("6-digit code sent. Check your inbox (and spam).");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send code";
      toast.error(
        /rate|too many/i.test(msg) ? "Too many attempts. Try again in a few minutes." : msg,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email, token: otp, type: "email" });
      if (error) throw error;
      if (data.user) {
        setFailedAttempts(0);
        setResendCount(0);
        goToDestination(
          resolvePostAuthDestination(search.returnTo, await destinationFor(data.user.id)),
          navigate,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid or expired code");
    } finally {
      setBusy(false);
    }
  }

  async function sendMagicLink() {
    if (!email) {
      toast.error("Enter your email first.");
      return;
    }
    if (accountLocked) {
      toast.error("Account locked. Contact account recovery.");
      return;
    }
    if (resendCooldown > 0) {
      toast.error(`Please wait ${resendCooldown}s before resending.`);
      return;
    }
    setBusy(true);
    try {
      await guardLimit("magic_link");
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + "/dashboard", shouldCreateUser: true },
      });
      if (error) throw error;
      setLastMethod("link");
      setResendCount((n) => n + 1);
      setResendCooldown(45);
      toast.success("Magic link sent. Check your email.");
      setView("main");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send link";
      toast.error(
        /rate|too many/i.test(msg) ? "Too many attempts. Try again in a few minutes." : msg,
      );
    } finally {
      setBusy(false);
    }
  }

  async function resendLogin() {
    if (lastMethod === "link") return sendMagicLink();
    return sendEmailCode();
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    if (!email) {
      toast.error("Enter your email first.");
      return;
    }
    setBusy(true);
    try {
      await guardLimit("forgot");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
      toast.success("Password reset link sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send reset email");
    } finally {
      setBusy(false);
    }
  }

  // Landing view - clear choice between Sign in and Create account
  if (view === "landing") {
    return (
      <main
        id="que-main-content"
        tabIndex={-1}
        className="que-auth flex min-h-screen items-center px-4 py-8 sm:px-6"
      >
        <div className="que-auth__ambient" aria-hidden="true" />
        <div className="que-auth__frame que-auth__frame--landing">
          <section className="que-auth__landmark" aria-label="QUE booking workspace">
            <Link to="/" className="que-auth__brand" aria-label="Que home">
              <span className="que-auth__brand-mark" aria-hidden="true">
                <QueLogo contextual className="h-8 w-8" />
              </span>
            </Link>
            <p className="que-auth__eyebrow">Booking operations, made deliberate</p>
            <h1>Make the next booking the clearest move of the day.</h1>
            <p className="que-auth__landmark-copy">
              QUE brings availability, booking operations, publishing, and customer follow-up into
              one focused workspace.
            </p>
            <p className="que-auth__trust-note">
              <Sparkles className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              Use a password, a time-limited code, or a secure email link.
            </p>
          </section>
          <section
            className="que-auth__panel que-auth__panel--choice"
            aria-labelledby="auth-choice-heading"
          >
            <p className="que-auth__panel-kicker">Your workspace starts here</p>
            <h2 id="auth-choice-heading">Choose how you want to enter.</h2>
            <p className="que-auth__panel-copy">
              Create an account for a new workspace, or continue to the work already in motion.
            </p>
            <div className="mt-7 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setView("main");
                }}
                className="que-auth__primary w-full min-h-[46px] px-6 py-3.5 text-base font-semibold active:scale-[0.98] transition-transform"
              >
                Create your account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setView("main");
                }}
                className="que-auth__secondary w-full min-h-[46px] px-6 py-3.5 text-base font-semibold active:scale-[0.98] transition-transform"
              >
                Sign in
              </button>
            </div>
            <p className="que-auth__footnote mt-6">
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setView("main");
                }}
                className="font-semibold text-primary underline hover:no-underline"
              >
                Sign in here
              </button>
            </p>
          </section>
        </div>
      </main>
    );
  }

  const heading =
    view === "forgot"
      ? "Reset password"
      : view === "otp"
        ? "Enter your code"
        : view === "emaillogin"
          ? "Email me a login"
          : mode === "signup"
            ? "Create your account"
            : "Welcome back";

  const subheading =
    view === "forgot"
      ? "Enter your email to receive a secure reset link."
      : view === "otp"
        ? "We emailed you a 6-digit code. It expires in 10 minutes."
        : view === "emaillogin"
          ? "Enter your email, then choose how you want to sign in."
          : mode === "signup"
            ? "Start managing your bookings in under a minute."
            : "Sign in to your dashboard.";

  return (
    <main
      id="que-main-content"
      tabIndex={-1}
      className="que-auth flex min-h-screen items-center px-4 py-8 sm:px-6"
    >
      <div className="que-auth__ambient" aria-hidden="true" />
      <div className="que-auth__frame que-auth__frame--form">
        <aside
          className="que-auth__landmark que-auth__landmark--form"
          aria-label="QUE account access"
        >
          <Link to="/" className="que-auth__brand" aria-label="Que home">
            <span className="que-auth__brand-mark" aria-hidden="true">
              <QueLogo contextual className="h-8 w-8" />
            </span>
          </Link>
          <p className="que-auth__eyebrow">Account access</p>
          <h2>Secure sign-in without the operational clutter.</h2>
          <p className="que-auth__landmark-copy">
            Choose the route that fits: password, time-limited code, or secure email link.
          </p>
        </aside>
        <section className="que-auth__panel" aria-labelledby="auth-heading">
          <Link to="/" className="que-auth__compact-brand" aria-label="Que home">
            <QueLogo contextual className="h-7 w-7" />
          </Link>
          <div className="flex items-center justify-between mb-2">
            <h1 className="font-display text-2xl tracking-tight">{heading}</h1>
            <button
              type="button"
              onClick={() => setView("landing")}
              className="que-auth__back-button"
              aria-label="Go back to options"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              Options
            </button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{subheading}</p>

          {view === "main" && (
            <>
              {passwordLocked && (
                <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  Password sign-in is temporarily locked after repeated failed attempts. Use the{" "}
                  <strong>email code</strong> below, or reset your password.
                </div>
              )}

              <form onSubmit={handlePassword} className="space-y-4 mt-4">
                <input
                  type="email"
                  aria-label="Email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                />
                <input
                  type="password"
                  aria-label="Password"
                  required
                  minLength={8}
                  placeholder="Password (8+ chars)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={passwordLocked}
                  className="w-full min-h-[44px] rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={busy || passwordLocked}
                  className="w-full min-h-[44px] rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    {mode === "signup" ? "Have an account? Sign in" : "New here? Create account"}
                  </button>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => setView("forgot")}
                      className="font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              </form>

              {mode === "signin" && (
                <div className="mt-5 border-t border-border pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => setView("emaillogin")}
                    disabled={busy}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Trouble signing in?{" "}
                    <span className="font-medium text-primary underline">Email me a login</span>
                  </button>
                </div>
              )}
            </>
          )}

          {view === "emaillogin" && (
            <div className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Step 1 — Your email
                </label>
                <input
                  type="email"
                  aria-label="Email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Step 2 — How should we sign you in?
                </p>
                <div className="grid gap-4">
                  <button
                    type="button"
                    onClick={sendEmailCode}
                    disabled={busy || !email}
                    className="que-auth__method flex items-start gap-3 p-3.5 min-h-[48px] rounded-xl text-left text-sm transition-all duration-200 hover:border-primary/60 active:scale-[0.98] disabled:opacity-60"
                  >
                    <span className="que-auth__method-icon" aria-hidden="true">
                      <Mail className="h-4 w-4" strokeWidth={1.9} />
                    </span>
                    <span>
                      <span className="block font-medium">6-digit code</span>
                      <span className="block text-xs text-muted-foreground">
                        We email an alphanumeric code you type here.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={sendMagicLink}
                    disabled={busy || !email}
                    className="que-auth__method flex items-start gap-3 p-3.5 min-h-[48px] rounded-xl text-left text-sm transition-all duration-200 hover:border-primary/60 active:scale-[0.98] disabled:opacity-60"
                  >
                    <span className="que-auth__method-icon" aria-hidden="true">
                      <Lock className="h-4 w-4" strokeWidth={1.9} />
                    </span>
                    <span>
                      <span className="block font-medium">Magic link</span>
                      <span className="block text-xs text-muted-foreground">
                        We email a one-tap link that signs you in.
                      </span>
                    </span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setView("main")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ← Back to sign in
              </button>
            </div>
          )}

          {view === "otp" && (
            <form onSubmit={handleOtpVerify} className="mt-6 space-y-4">
              {accountLocked && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  <p className="font-medium">Account locked after 3 resend attempts.</p>
                  <p className="mt-1">
                    To recover access,{" "}
                    <Link to="/help" className="underline">
                      contact account recovery
                    </Link>
                    . You'll be asked for proof of ownership — a recent invoice or a photo of the
                    credit/debit card used on your account (mask all digits except the last 4), plus
                    answers to security questions.
                  </p>
                </div>
              )}
              <input
                inputMode="numeric"
                aria-label="Six-digit verification code"
                maxLength={6}
                required
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                disabled={accountLocked}
                className="w-full min-h-[48px] rounded-lg border border-input bg-background px-3 py-2.5 text-center font-mono text-lg tracking-[0.5em] focus:border-primary focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={busy || otp.length !== 6 || accountLocked}
                className="w-full min-h-[44px] rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 active:scale-[0.98] transition-transform disabled:opacity-60"
              >
                {busy ? "Verifying…" : "Verify & sign in"}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setView("main");
                    setOtp("");
                    setOtpSent(false);
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ← Back to sign in
                </button>
                <button
                  type="button"
                  onClick={resendLogin}
                  disabled={busy || accountLocked || resendCooldown > 0}
                  className="text-primary hover:underline disabled:opacity-60 disabled:no-underline"
                >
                  {accountLocked
                    ? "Locked"
                    : resendCooldown > 0
                      ? `Resend in ${resendCooldown}s`
                      : `Resend ${lastMethod === "link" ? "link" : "code"} (${3 - resendCount} left)`}
                </button>
              </div>
            </form>
          )}

          {view === "forgot" && (
            <div className="mt-6 space-y-4">
              <form onSubmit={handleForgot} className="space-y-4">
                <input
                  type="email"
                  aria-label="Email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !email}
                  className="w-full min-h-[44px] rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  {busy ? "Sending…" : "Send reset link"}
                </button>
              </form>
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Reset link didn't arrive?</p>
                <p className="mt-1">
                  Check your spam folder, then try an{" "}
                  <button
                    type="button"
                    onClick={sendEmailCode}
                    className="underline hover:text-foreground"
                  >
                    email code
                  </button>
                  . Still locked out?{" "}
                  <Link to="/help" className="underline hover:text-foreground">
                    Contact account recovery
                  </Link>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView("main")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ← Back to sign in
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
