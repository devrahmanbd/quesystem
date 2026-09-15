// @ts-nocheck
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/u/$slug/account")({
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: `My account — ${params.slug}` },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: CustomerPortal,
});

function CustomerPortal() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [profile, setProfile] = useState({ display_name: "", phone: "" });
  const [factors, setFactors] = useState<any[]>([]);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        navigate({ to: `/u/${slug}/login` });
        return;
      }
      setUser(data.user);
      const { data: c } = await supabase
        .from("companies")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (!c) return;
      setCompany(c);
      const { data: acct } = await supabase
        .from("customer_accounts")
        .select("*")
        .eq("user_id", data.user.id)
        .eq("company_id", c.id)
        .maybeSingle();
      if (acct) setProfile({ display_name: acct.display_name ?? "", phone: acct.phone ?? "" });
      // Membership binding + booking backfill is handled server-side by
      // bindCustomerAccount on the login page. Don't upsert here.
      const acctId = acct?.id;
      const bq = supabase
        .from("bookings")
        .select("*, services(name)")
        .eq("company_id", c.id)
        .order("scheduled_at", { ascending: false })
        .limit(20);
      const { data: bks } = acctId
        ? await bq.eq("customer_account_id", acctId)
        : await bq.eq("customer_email", data.user.email!);
      setBookings(bks ?? []);

      const { data: fac } = await supabase.auth.mfa.listFactors();
      setFactors(fac?.totp ?? []);
    })();
  }, [slug, navigate]);

  async function saveProfile() {
    if (!user || !company) return;
    const { error } = await supabase
      .from("customer_accounts")
      .update(profile)
      .eq("user_id", user.id)
      .eq("company_id", company.id);
    if (error) toast.error(error.message);
    else toast.success("Saved");
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: `/u/${slug}/login` });
  }

  async function enroll() {
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
    if (error) return toast.error(error.message);
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify() {
    if (!enrolling) return;
    const { data: ch, error: ce } = await supabase.auth.mfa.challenge({ factorId: enrolling.id });
    if (ce) return toast.error(ce.message);
    const { error } = await supabase.auth.mfa.verify({
      factorId: enrolling.id,
      challengeId: ch.id,
      code,
    });
    if (error) return toast.error(error.message);
    toast.success("MFA enabled");
    setEnrolling(null);
    setCode("");
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors(data?.totp ?? []);
  }

  async function unenroll(id: string) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) return toast.error(error.message);
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors(data?.totp ?? []);
  }

  if (!user || !company)
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{company.name}</h1>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </div>
        <button onClick={signOut} className="text-sm text-muted-foreground hover:underline">
          Sign out
        </button>
      </header>

      <section className="rounded-xl border bg-card p-5 space-y-3">
        <h2 className="font-medium">Profile</h2>
        <input
          placeholder="Display name"
          value={profile.display_name}
          onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <input
          placeholder="Phone"
          value={profile.phone}
          onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <button
          onClick={saveProfile}
          className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          Save
        </button>
      </section>

      <section className="rounded-xl border bg-card p-5 space-y-3">
        <h2 className="font-medium">Two-factor authentication</h2>
        {factors
          .filter((f) => f.status === "verified")
          .map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between rounded-md border p-3 text-sm"
            >
              <span>{f.friendly_name ?? "Authenticator app"} · enabled</span>
              <button onClick={() => unenroll(f.id)} className="text-destructive hover:underline">
                Remove
              </button>
            </div>
          ))}
        {!enrolling && !factors.some((f) => f.status === "verified") && (
          <button onClick={enroll} className="rounded-md border px-4 py-2 text-sm hover:bg-accent">
            Set up authenticator
          </button>
        )}
        {enrolling && (
          <div className="space-y-2">
            <img src={enrolling.qr} alt="MFA QR" className="mx-auto h-44 w-44" />
            <p className="text-xs text-muted-foreground break-all">Secret: {enrolling.secret}</p>
            <input
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm tracking-widest text-center"
            />
            <button
              onClick={verify}
              className="w-full rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
            >
              Verify & enable
            </button>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Your bookings</h2>
          <Link
            to="/u/$slug/book"
            params={{ slug }}
            className="text-sm text-primary hover:underline"
          >
            Book again →
          </Link>
        </div>
        {bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bookings yet.</p>
        ) : (
          <ul className="divide-y">
            {bookings.map((b) => (
              <li key={b.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-medium">{b.services?.name ?? "Booking"}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(b.scheduled_at).toLocaleString()} · {b.status}
                  </div>
                </div>
                {b.management_token && (
                  <Link
                    to="/u/$slug/booking/$token"
                    params={{ slug, token: b.management_token }}
                    className="text-xs text-primary hover:underline"
                  >
                    Manage
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
