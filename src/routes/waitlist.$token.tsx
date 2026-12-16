/**
 * Phase 2.2 — waitlist offer page. A waiter who receives an offer opens
 * this link (from SMS/email) and accepts or declines the freed slot.
 * The notify token is the secret, as with a booking management token.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  getWaitlistOffer,
  acceptWaitlistOffer,
  declineWaitlistOffer,
} from "@/lib/confirm-release.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/waitlist/$token")({
  component: WaitlistOffer,
  head: () => ({
    meta: [
      { title: "Your waitlist offer" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function WaitlistOffer() {
  const { token } = Route.useParams();
  const fetchOffer = useServerFn(getWaitlistOffer);
  const doAccept = useServerFn(acceptWaitlistOffer);
  const doDecline = useServerFn(declineWaitlistOffer);

  const q = useQuery({
    queryKey: ["waitlist-offer", token],
    queryFn: () => fetchOffer({ data: { token } }),
  });
  const offer = q.data;

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [declined, setDeclined] = useState(false);

  if (q.isLoading)
    return <div className="mx-auto max-w-xl p-12 text-sm text-muted-foreground">Loading…</div>;
  if (!offer) {
    return (
      <div className="mx-auto max-w-xl p-12">
        <h1 className="text-2xl font-medium">Offer not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">This link is invalid or has expired.</p>
      </div>
    );
  }

  const entry = offer.entry ?? {};
  const when = offer.scheduledAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "full",
        timeStyle: "short",
      }).format(new Date(offer.scheduledAt))
    : null;
  const expires = entry.offer_expires_at
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "full",
        timeStyle: "short",
      }).format(new Date(entry.offer_expires_at))
    : null;

  async function accept() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await doAccept({ data: { token } });
      if (r?.ok) {
        setAccepted(true);
      } else {
        setMsg(
          "This spot is no longer available. You're back in line — we'll contact you if another spot opens.",
        );
        await q.refetch();
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not accept the offer.");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!confirm("Decline this offer? You won't be contacted again for this spot.")) return;
    setBusy(true);
    setMsg(null);
    try {
      await doDecline({ data: { token } });
      setDeclined(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not decline the offer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-8 p-8">
      <header>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          {offer.companyName}
        </p>
        <h1 className="mt-2 text-3xl font-medium">A spot opened up</h1>
      </header>

      {accepted ? (
        <section className="rounded-lg border bg-card p-6 text-sm">
          <p className="font-medium text-emerald-600">You're booked.</p>
          <p className="mt-2 text-muted-foreground">
            The spot is yours{when ? ` for ${when}` : ""}. A confirmation message is on its way.
          </p>
        </section>
      ) : declined ? (
        <section className="rounded-lg border bg-card p-6 text-sm">
          <p className="font-medium">Offer declined.</p>
          <p className="mt-2 text-muted-foreground">
            You won't be contacted again for this spot. You can join the waitlist again any time.
          </p>
        </section>
      ) : entry.status === "booked" ? (
        <section className="rounded-lg border bg-card p-6 text-sm">
          <p className="font-medium text-emerald-600">You've already claimed this spot.</p>
          {when && <p className="mt-2 text-muted-foreground">{when}</p>}
        </section>
      ) : !offer.live ? (
        <section className="rounded-lg border bg-card p-6 text-sm">
          <p className="font-medium">This offer has expired.</p>
          <p className="mt-2 text-muted-foreground">
            You're back in line — we'll contact you if another spot opens.
          </p>
        </section>
      ) : (
        <section className="rounded-lg border bg-card p-6 text-sm">
          <dl className="space-y-2">
            <Row label="Service" value={offer.serviceName} />
            <Row label="With" value={offer.staffName} />
            <Row label="Location" value={offer.locationName} />
            <Row label="When" value={when} />
            <Row label="Offer expires" value={expires} />
          </dl>
          <p className="mt-4 text-muted-foreground">
            Accepting books this slot for you right away. If you don't respond by the expiry time,
            the offer goes to the next person in line and you keep your place.
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={accept} disabled={busy}>
              Accept this spot
            </Button>
            <Button variant="outline" onClick={decline} disabled={busy}>
              Decline
            </Button>
          </div>
        </section>
      )}

      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b pb-1.5 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
