import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/security")({
  head: () => ({ meta: [{ title: "Security — Que" }] }),
  component: SecurityPage,
});

type Factor = { id: string; friendly_name?: string | null; factor_type: string; status: string };

function SecurityPage() {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return toast.error(error.message);
    setFactors((data?.all ?? []) as Factor[]);
  }
  useEffect(() => {
    refresh();
  }, []);

  async function startEnroll() {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${Date.now()}`,
      });
      if (error) throw error;
      setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start enrollment");
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnroll() {
    if (!enrolling) return;
    setBusy(true);
    try {
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: enrolling.id,
      });
      if (chErr) throw chErr;
      const { error } = await supabase.auth.mfa.verify({
        factorId: enrolling.id,
        challengeId: ch.id,
        code,
      });
      if (error) throw error;
      toast.success("MFA enabled.");
      setEnrolling(null);
      setCode("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setBusy(false);
    }
  }

  // Step-up for an already-enrolled factor: a fresh sign-in is AAL1;
  // super-admin surfaces require AAL2, reached by challenging here.
  async function stepUp(factorId: string) {
    if (code.length !== 6) return toast.error("Enter the 6-digit code from your authenticator.");
    setBusy(true);
    try {
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr) throw chErr;
      const { error } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code,
      });
      if (error) throw error;
      toast.success("Step-up complete. This session now has AAL2 assurance.");
      setCode("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setBusy(false);
    }
  }

  async function unenroll(id: string) {
    if (!confirm("Remove this authenticator?")) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) return toast.error(error.message);
    toast.success("Authenticator removed.");
    refresh();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <header>
        <h1 className="font-display text-3xl">Security</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Two-factor authentication and session protection.
        </p>
      </header>

      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-medium">Authenticator app (TOTP)</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use Google Authenticator, 1Password, Authy, or any TOTP app.
        </p>

        {factors.length === 0 && !enrolling && (
          <button
            onClick={startEnroll}
            disabled={busy}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Preparing…" : "Add authenticator"}
          </button>
        )}

        {enrolling && (
          <div className="mt-4 space-y-3 rounded-lg border border-border p-4">
            <p className="text-sm">Scan this QR code, then enter the 6-digit code:</p>
            <div className="inline-flex rounded-lg border border-border bg-white/95 p-2 shadow-[0_10px_32px_-14px_rgba(210,255,63,0.35)]">
              <img
                src={enrolling.qr}
                alt="MFA QR"
                loading="lazy"
                className="h-44 w-44 rounded-md"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Or enter the secret manually: <code className="font-mono">{enrolling.secret}</code>
            </p>
            <input
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="w-40 rounded-md border border-input bg-background px-3 py-2 text-center font-mono tracking-widest"
            />
            <div className="flex gap-2">
              <button
                onClick={verifyEnroll}
                disabled={busy || code.length !== 6}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                Verify & enable
              </button>
              <button
                onClick={() => {
                  setEnrolling(null);
                  setCode("");
                }}
                className="rounded-lg border border-border px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {factors.some((f) => f.status === "verified") && !enrolling && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              aria-label="Authenticator code for step-up"
              className="w-40 rounded-md border border-input bg-background px-3 py-2 text-center font-mono tracking-widest"
            />
            <button
              onClick={() => stepUp(factors.find((f) => f.status === "verified")?.id ?? "")}
              disabled={busy || code.length !== 6}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
            >
              Verify for this session (step-up)
            </button>
          </div>
        )}

        {factors.length > 0 && (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
            {factors.map((f) => (
              <li key={f.id} className="flex items-center justify-between p-3 text-sm">
                <div>
                  <div className="font-medium">{f.friendly_name ?? "Authenticator"}</div>
                  <div className="text-xs text-muted-foreground">
                    {f.factor_type.toUpperCase()} · {f.status}
                  </div>
                </div>
                <button
                  onClick={() => unenroll(f.id)}
                  className="text-xs text-destructive hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
