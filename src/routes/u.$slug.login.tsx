import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { bindCustomerAccount } from "@/lib/customer.functions";
import { checkAuthRateLimit } from "@/lib/auth-protection.functions";

export const Route = createFileRoute("/u/$slug/login")({
  // SSR like every sibling tenant route (account, book, token). This
  // route was the tenant tree's only ssr:false exception: nested under
  // the SSR tenant layout, the server flushed the outlet boundary as
  // complete-but-empty and the client filled it with the form during
  // hydration - React #418 on every direct entry (muse-frontend,
  // 2026-12-02). The component is SSR-safe: every browser API use is
  // inside an effect or an event handler.
  head: ({ params }) => ({
    meta: [
      { title: `Sign in — ${params.slug}` },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: TenantLogin,
});

type Tab = "password" | "magic" | "otp" | "forgot";

function TenantLogin() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const portal = `/u/${slug}/account`;
  const [tab, setTab] = useState<Tab>("magic");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const bind = useServerFn(bindCustomerAccount);
  const checkLimit = useServerFn(checkAuthRateLimit);

  // Same app-level brute-force guard as business login (auth.tsx):
  // 5/email+IP and 50/IP per 15 min, fail-closed, before any credential
  // or email-code attempt reaches the provider.
  async function guardLimit(action: "signin" | "signup" | "magic_link" | "otp" | "forgot") {
    const limit = await checkLimit({ data: { email, action } });
    if (!limit.allowed) throw new Error(limit.message ?? "Too many attempts");
  }

  useEffect(() => {
    // Already signed in (e.g. as a QUE user on a different tenant): bind to
    // THIS tenant first, then go to portal. Owner/staff of this tenant are
    // refused by the server fn and bounced to the dashboard.
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      try {
        const res = await bind({ data: { slug } });
        if (res && "bound" in res && !res.bound && res.reason === "privileged_member") {
          toast.info("You manage this business — opening the dashboard.");
          navigate({ to: "/dashboard" });
          return;
        }
      } catch {
        /* non-fatal: still allow portal access */
      }
      navigate({ to: portal });
    });
    // Centralized post-auth membership bind: covers password, magic link,
    // OTP, and OAuth returns in one place.
    const { data: sub } = supabase.auth.onAuthStateChange(async (event) => {
      if (event !== "SIGNED_IN") return;
      try {
        const res = await bind({ data: { slug } });
        if (res && "bound" in res && !res.bound && res.reason === "privileged_member") {
          toast.error("This account is a staff/owner of this business. Use the dashboard.");
          await supabase.auth.signOut();
          return;
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not link account");
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [navigate, portal, slug, bind]);

  async function run<T>(fn: () => Promise<T>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function pwd(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await guardLimit(mode === "signup" ? "signup" : "signin");
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + portal },
        });
        if (error) throw error;
        toast.success("Check your email to confirm");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: portal });
      }
    });
  }

  async function magic(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await guardLimit("magic_link");
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + portal },
      });
      if (error) throw error;
      toast.success("Magic link sent");
    });
  }

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await guardLimit("otp");
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setOtpSent(true);
      toast.success("Code sent to your email");
    });
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      const { error } = await supabase.auth.verifyOtp({ email, token: otp, type: "email" });
      if (error) throw error;
      navigate({ to: portal });
    });
  }

  async function forgot(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await guardLimit("forgot");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
      toast.success("Reset link sent");
    });
  }

  async function google() {
    await run(async () => {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin + portal,
      });
      if (result.error) throw new Error(result.error.message ?? "Google sign-in failed");
    });
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 shadow-sm">
        <div>
          <h1 className="text-2xl font-semibold">Customer sign in</h1>
          <p className="text-sm text-muted-foreground">Manage your bookings with this business.</p>
        </div>

        <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
          {(["magic", "otp", "password", "forgot"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setOtpSent(false);
              }}
              className={`flex-1 rounded-md px-2 py-1.5 capitalize ${tab === t ? "bg-background shadow-sm" : ""}`}
            >
              {t === "magic" ? "Magic link" : t === "otp" ? "Email code" : t}
            </button>
          ))}
        </div>

        <form
          onSubmit={
            tab === "password"
              ? pwd
              : tab === "magic"
                ? magic
                : tab === "forgot"
                  ? forgot
                  : otpSent
                    ? verifyOtp
                    : sendOtp
          }
          className="space-y-3"
        >
          <input
            type="email"
            required
            placeholder="you@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />

          {tab === "password" && (
            <>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <div className="flex justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                  className="text-muted-foreground hover:underline"
                >
                  {mode === "signin" ? "Create account" : "Have an account? Sign in"}
                </button>
              </div>
            </>
          )}

          {tab === "otp" && otpSent && (
            <input
              type="text"
              required
              placeholder="6-digit code"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm tracking-widest text-center"
            />
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy
              ? "Working…"
              : tab === "password"
                ? mode === "signup"
                  ? "Sign up"
                  : "Sign in"
                : tab === "magic"
                  ? "Send magic link"
                  : tab === "forgot"
                    ? "Send reset link"
                    : otpSent
                      ? "Verify code"
                      : "Send code"}
          </button>
        </form>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-card px-2 text-muted-foreground">or</span>
          </div>
        </div>

        <button
          type="button"
          onClick={google}
          disabled={busy}
          className="w-full rounded-md border bg-background px-4 py-2 text-sm font-medium hover:bg-accent"
        >
          Continue with Google
        </button>
      </div>
    </div>
  );
}
