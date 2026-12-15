import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { bindCustomerAccount, unbindCustomerAccount } from "@/lib/customer.functions";
import { CustomerAccountBooking } from "@/components/customer-account-booking";
import { readCustomerBookingHistory, type CustomerBooking } from "@/lib/customer-booking-account";
import { PERSONA_AUTHORITY_QUERY_KEY } from "@/hooks/use-persona";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { AuthUser } from "@supabase/supabase-js";

export const Route = createFileRoute("/u/$slug/account")({
  // Render the same loading shell on the server and during hydration.
  // Authentication and account reads still run only in the browser effect.
  head: ({ params }) => ({
    meta: [
      { title: `My account — ${params.slug}` },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: TenantAccountRoute,
});

function TenantAccountRoute() {
  const { slug } = Route.useParams();
  return <CustomerPortal key={slug} slug={slug} />;
}

const HISTORY_PAGE_SIZE = 20;

// MFA factors as returned by supabase.auth.mfa.listFactors(). Factor is not
// re-exported by @supabase/supabase-js, so the element type is derived from
// the client's own method instead of importing @supabase/auth-js directly.
type TotpFactor = NonNullable<
  Awaited<ReturnType<typeof supabase.auth.mfa.listFactors>>["data"]
>["totp"][number];

function CustomerPortal({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const bind = useServerFn(bindCustomerAccount);
  const unbind = useServerFn(unbindCustomerAccount);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountId, setAccountId] = useState<string | null>(null);
  const linked = accountId !== null;
  const [bindingPending, setBindingPending] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompany] = useState<{ id: string; name: string } | null>(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [profile, setProfile] = useState({ display_name: "", phone: "" });
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(
    null,
  );
  const [code, setCode] = useState("");

  const historyKey = ["tenant-customer-history", company?.id, accountId, historyPage];
  const history = useQuery({
    queryKey: historyKey,
    enabled: Boolean(company && accountId && !accountLoading),
    retry: false,
    queryFn: async () => {
      const rows = await readCustomerBookingHistory(
        supabase,
        slug,
        historyPage * HISTORY_PAGE_SIZE,
      );
      return {
        bookings: rows.slice(0, HISTORY_PAGE_SIZE),
        hasNextPage: rows.length > HISTORY_PAGE_SIZE,
      };
    },
  });
  const bookings = linked ? (history.data?.bookings ?? []) : [];

  function onBookingPersisted(next: CustomerBooking) {
    cache.setQueryData(
      historyKey,
      (current: typeof history.data) =>
        current && {
          ...current,
          bookings: current.bookings.map((row) => (row.id === next.id ? next : row)),
        },
    );
    void Promise.all([
      cache.invalidateQueries({ queryKey: ["tenant-customer-history", company?.id, accountId] }),
      cache.invalidateQueries({ queryKey: ["account-bookings"] }),
    ]);
  }

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        navigate({ to: `/u/${slug}/login` });
        return;
      }
      setUser(data.user);
      const { data: c, error: companyError } = await supabase
        .from("companies")
        .select("id, name")
        .eq("slug", slug)
        .maybeSingle();
      if (!c || companyError) {
        setAccountError("This business could not be loaded.");
        setAccountLoading(false);
        return;
      }
      setCompany(c);
      const { data: acct, error: accountReadError } = await supabase
        .from("customer_accounts")
        .select("id, display_name, phone")
        .eq("user_id", data.user.id)
        .eq("company_id", c.id)
        .maybeSingle();
      if (accountReadError) {
        setAccountId(null);
        setAccountError("Your booking account could not be read.");
        setAccountLoading(false);
        return;
      }
      setAccountId(acct?.id ?? null);
      if (acct) setProfile({ display_name: acct.display_name ?? "", phone: acct.phone ?? "" });
      else setProfile({ display_name: "", phone: "" });
      setAccountLoading(false);
      const { data: fac } = await supabase.auth.mfa.listFactors();
      setFactors(fac?.totp ?? []);
    })();
  }, [slug, navigate, refresh]);

  async function changeBinding(nextLinked: boolean) {
    setBindingPending(true);
    setAccountError("");
    try {
      if (nextLinked) {
        const result = await bind({ data: { slug, relink: true } });
        if (!result.bound) throw new Error("This account cannot be linked to this business.");
      } else {
        await unbind({ data: { slug } });
        setAccountId(null);
      }
      setHistoryPage(0);
      setConfirmUnlink(false);
      setAccountLoading(true);
      setRefresh((current) => current + 1);
      cache.removeQueries({ queryKey: ["tenant-customer-history", company?.id] });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["account-bookings"] }),
        cache.invalidateQueries({ queryKey: ["customer-appointment-context"] }),
        cache.invalidateQueries({ queryKey: [PERSONA_AUTHORITY_QUERY_KEY] }),
      ]);
      toast.success(nextLinked ? "Booking account linked" : "Booking account unlinked");
    } catch {
      setAccountError(
        nextLinked
          ? "Your booking account could not be linked."
          : "Your booking account could not be unlinked.",
      );
    } finally {
      setBindingPending(false);
    }
  }

  async function saveProfile() {
    if (!user || !company || !linked) return;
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

  if (!accountLoading && !company)
    return (
      <p role="alert" className="p-8">
        {accountError}
      </p>
    );
  if (!user || !company || accountLoading)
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

      <section
        className="rounded-xl border bg-card p-5 space-y-3"
        aria-labelledby="customer-account-link"
      >
        <h2 id="customer-account-link" className="font-medium">
          Booking account
        </h2>
        <p className="text-sm text-muted-foreground">
          {linked
            ? "Linked to this business."
            : "Link this account to see your appointments with this business."}
        </p>
        {accountError && (
          <p role="alert" className="text-sm text-destructive">
            {accountError}
          </p>
        )}
        {confirmUnlink ? (
          <div className="space-y-2">
            <p className="text-sm">Unlink this account? Your appointments will stay booked.</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={bindingPending}
                onClick={() => void changeBinding(false)}
              >
                Confirm unlink
              </button>
              <button
                type="button"
                disabled={bindingPending}
                onClick={() => setConfirmUnlink(false)}
              >
                Keep account linked
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={bindingPending}
            className="rounded-md border px-4 py-2 text-sm"
            onClick={() => (linked ? setConfirmUnlink(true) : void changeBinding(true))}
          >
            {bindingPending
              ? "Updating…"
              : linked
                ? "Unlink booking account"
                : "Link booking account"}
          </button>
        )}
      </section>

      <section className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Your bookings</h2>
          <Link
            to="/u/$slug/book"
            params={{ slug }}
            search={{ embed: undefined, publication: undefined }}
            className="text-sm text-primary hover:underline"
          >
            Book again →
          </Link>
        </div>
        {linked && history.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading booking history…
          </p>
        ) : linked && history.isError ? (
          <div role="alert" className="space-y-2 text-sm">
            <p>Booking history is unavailable.</p>
            <button
              type="button"
              className="text-primary underline"
              onClick={() => history.refetch()}
            >
              Retry booking history
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {linked
              ? "No linked bookings yet."
              : "Link your booking account to see your appointments here."}
          </p>
        ) : (
          <ul className="divide-y">
            {bookings.map((b) => (
              <CustomerAccountBooking
                key={b.id}
                booking={b}
                slug={slug}
                onPersisted={onBookingPersisted}
                refresh={history.refetch}
              />
            ))}
          </ul>
        )}
        {linked && (historyPage > 0 || history.data?.hasNextPage) && (
          <nav
            aria-label="Booking history pages"
            className="flex flex-wrap items-center gap-3 border-t pt-3 text-sm"
          >
            <button
              type="button"
              className="text-primary disabled:text-muted-foreground"
              disabled={historyPage === 0}
              onClick={() => setHistoryPage((page) => page - 1)}
            >
              Previous bookings
            </button>
            <span>Page {historyPage + 1}</span>
            <button
              type="button"
              className="text-primary disabled:text-muted-foreground"
              disabled={!history.data?.hasNextPage}
              onClick={() => setHistoryPage((page) => page + 1)}
            >
              Next bookings
            </button>
          </nav>
        )}
      </section>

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
          disabled={!linked || bindingPending}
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
    </div>
  );
}
