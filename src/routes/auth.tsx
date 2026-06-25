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
  const checkLimit = useServerFn(checkAuthRateLimit);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) navigate({ to: await destinationFor(data.session.user.id) });
    });
  }, [navigate]);

  async function guardLimit(action: string) {
    const limit = await checkLimit({ data: { email, action } });
    if (!limit.allowed) throw new Error(limit.message ?? "Too many attempts");
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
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
        navigate({ to: await destinationFor(data.user.id) });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Auth failed");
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
      if (data.user) navigate({ to: await destinationFor(data.user.id) });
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

  const tabs: { id: Tab; label: string }[] = [
    { id: "password", label: "Password" },
    { id: "magic", label: "Magic link" },
    { id: "otp", label: "Email code" },
    { id: "forgot", label: "Forgot" },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md">
        <Link to="/" className="font-display text-2xl font-bold">QUE</Link>
        <div className="mt-8 rounded-xl border border-border bg-card p-8">
          <h1 className="font-display text-3xl">
            {tab === "forgot" ? "Reset password" : mode === "signup" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {tab === "forgot" ? "Enter your email to receive a reset link."
              : tab === "magic" ? "We'll email you a one-tap sign-in link."
              : tab === "otp" ? "We'll email you a 6-digit code."
              : mode === "signup" ? "Claim your editorial profile in under a minute." : "Sign in to your dashboard."}
          </p>

          <button onClick={handleGoogle} disabled={busy} className="mt-6 w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium hover:bg-accent disabled:opacity-60">
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>

          <div className="mb-4 flex gap-1 rounded-lg border border-border p-1 text-xs">
            {tabs.map(t => (
              <button key={t.id} onClick={() => { setTab(t.id); setOtpSent(false); }}
                className={`flex-1 rounded-md px-2 py-1.5 font-medium transition ${tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>

          <input type="email" aria-label="Email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
            className="mb-3 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none" />

          {tab === "password" && (
            <form onSubmit={handlePassword} className="space-y-3">
              <input type="password" aria-label="Password" required minLength={8} placeholder="Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none" />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
              </button>
              <button type="button" onClick={() => setMode(mode === "signup" ? "signin" : "signup")} className="w-full text-center text-sm text-muted-foreground hover:text-foreground">
                {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
              </button>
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
            <form onSubmit={handleForgot}>
              <button type="submit" disabled={busy || !email} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Locked out? <Link to="/help" className="underline hover:text-foreground">Contact account recovery</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
