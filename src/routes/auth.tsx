import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { checkAuthRateLimit } from "@/lib/auth-protection.functions";

const searchSchema = z.object({ mode: z.enum(["signin", "signup"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  ssr: false,
  head: () => ({ meta: [{ title: "Sign in — Que" }, { name: "description", content: "Sign in or create a Que account." }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AuthPage,
});

type Tab = "password" | "magic" | "otp" | "forgot";

async function destinationFor(userId: string): Promise<"/admin" | "/dashboard"> {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  return data ? "/admin" : "/dashboard";
}

function AuthPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [tab, setTab] = useState<Tab>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const checkLimit = useServerFn(checkAuthRateLimit);

  const passwordLocked = failedAttempts >= 2 && mode === "signin";

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) navigate({ to: await destinationFor(data.session.user.id) });
    });
  }, [navigate]);

  // When password gets locked, push the user to a passwordless tab.
  useEffect(() => {
    if (passwordLocked && tab === "password") setTab("magic");
  }, [passwordLocked, tab]);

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
          email, password,
          options: { emailRedirectTo: window.location.origin + "/dashboard" },
        });
        if (error) throw error;
        if (data.session) navigate({ to: await destinationFor(data.session.user.id) });
        else toast.success("Check your inbox to confirm your email.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setFailedAttempts(0);
        navigate({ to: await destinationFor(data.user.id) });
      }
    } catch (err) {
      if (mode === "signin") {
        setFailedAttempts((n) => {
          const next = n + 1;
          if (next >= 2) {
            toast.error("Too many failed attempts. Use a magic link or email code instead.");
          } else {
            toast.error(err instanceof Error ? err.message : "Auth failed");
          }
          return next;
        });
      } else {
        toast.error(err instanceof Error ? err.message : "Auth failed");
      }
    } finally { setBusy(false); }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await guardLimit("magic_link");
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + "/dashboard", shouldCreateUser: true },
      });
      if (error) throw error;
      toast.success("Magic link sent. Check your email.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send link");
    } finally { setBusy(false); }
  }

  async function handleOtpRequest(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await guardLimit("otp");
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw error;
      setOtpSent(true);
      toast.success("6-digit code sent to your email.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send code");
    } finally { setBusy(false); }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email, token: otp, type: "email" });
      if (error) throw error;
      if (data.user) {
        setFailedAttempts(0);
        navigate({ to: await destinationFor(data.user.id) });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid code");
    } finally { setBusy(false); }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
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
    } finally { setBusy(false); }
  }

  async function handleGoogle() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/dashboard" });
    if (result.error) { toast.error(result.error.message || "Google sign-in failed"); setBusy(false); return; }
    if (result.redirected) return;
    const { data } = await supabase.auth.getSession();
    navigate({ to: data.session ? await destinationFor(data.session.user.id) : "/dashboard" });
  }

  const tabs: { id: Tab; label: string; disabled?: boolean }[] = [
    { id: "password", label: "Password", disabled: passwordLocked },
    { id: "magic", label: "Magic link" },
    { id: "otp", label: "Email code" },
    { id: "forgot", label: "Forgot" },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/40 px-4 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="inline-flex items-center gap-2" aria-label="Qubickle home">
          <img src="/qubickle-logo.svg" alt="Qubickle" className="h-9 w-9" width={36} height={36} />
        </Link>
        <div className="mt-6 rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-8">
          <h1 className="font-display text-3xl tracking-tight">
            {tab === "forgot" ? "Reset password" : mode === "signup" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {tab === "forgot" ? "Enter your email to receive a secure reset link."
              : tab === "magic" ? "We'll email you a one-tap sign-in link."
              : tab === "otp" ? "We'll email you a 6-digit code."
              : mode === "signup" ? "Claim your editorial profile in under a minute." : "Sign in to your dashboard."}
          </p>

          <button onClick={handleGoogle} disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium shadow-sm hover:bg-accent disabled:opacity-60">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-7.8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.3 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.2V7.2H2.1a11 11 0 0 0 0 9.6l3.7-2.6z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.2L5.8 10c.9-2.6 3.3-4.5 6.2-4.5z"/></svg>
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>

          {passwordLocked && (
            <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              Password sign-in is temporarily locked after repeated failed attempts. Continue with a <strong>magic link</strong> or <strong>email code</strong>, or reset your password.
            </div>
          )}

          <div className="mb-4 grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/40 p-1 text-xs">
            {tabs.map(t => (
              <button key={t.id} type="button" disabled={t.disabled} onClick={() => { setTab(t.id); setOtpSent(false); }}
                className={`rounded-md px-2 py-1.5 font-medium transition ${tab === t.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"} ${t.disabled ? "cursor-not-allowed opacity-40" : ""}`}>
                {t.label}
              </button>
            ))}
          </div>

          <input type="email" aria-label="Email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)}
            className="mb-3 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none" />

          {tab === "password" && (
            <form onSubmit={handlePassword} className="space-y-3">
              <input type="password" aria-label="Password" required minLength={8} placeholder="Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)}
                disabled={passwordLocked}
                className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none disabled:opacity-60" />
              <button type="submit" disabled={busy || passwordLocked} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={() => setMode(mode === "signup" ? "signin" : "signup")} className="text-muted-foreground hover:text-foreground">
                  {mode === "signup" ? "Have an account? Sign in" : "New here? Create account"}
                </button>
                <button type="button" onClick={() => setTab("forgot")} className="font-medium text-primary hover:underline">
                  Forgot password?
                </button>
              </div>
            </form>
          )}

          {tab === "magic" && (
            <form onSubmit={handleMagicLink}>
              <button type="submit" disabled={busy || !email} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {busy ? "Sending…" : "Send magic link"}
              </button>
            </form>
          )}

          {tab === "otp" && (
            !otpSent ? (
              <form onSubmit={handleOtpRequest}>
                <button type="submit" disabled={busy || !email} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                  {busy ? "Sending…" : "Send 6-digit code"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleOtpVerify} className="space-y-3">
                <input inputMode="numeric" maxLength={6} required placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-center font-mono text-lg tracking-[0.5em] focus:border-primary focus:outline-none" />
                <button type="submit" disabled={busy || otp.length !== 6} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                  {busy ? "Verifying…" : "Verify & sign in"}
                </button>
                <button type="button" onClick={() => setOtpSent(false)} className="w-full text-center text-xs text-muted-foreground hover:text-foreground">
                  Resend code
                </button>
              </form>
            )
          )}

          {tab === "forgot" && (
            <div className="space-y-4">
              <form onSubmit={handleForgot}>
                <button type="submit" disabled={busy || !email} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                  {busy ? "Sending…" : "Send reset link"}
                </button>
              </form>
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Reset link didn't arrive?</p>
                <p className="mt-1">Check your spam folder, then try a <button type="button" onClick={() => setTab("magic")} className="underline hover:text-foreground">magic link</button> or <button type="button" onClick={() => setTab("otp")} className="underline hover:text-foreground">email code</button>. Still locked out?{" "}
                  <Link to="/help" className="underline hover:text-foreground">Contact account recovery</Link>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
