import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { joinWaitlist } from "@/lib/workflows.functions";

/**
 * Customer waitlist join surface (audit 2026-12-19: joinWaitlist was a
 * hardened public write with no frontend caller, so the refill loop was
 * broken at entry). Shown in the public booking flow's no-slots state
 * for the chosen service/staff/day.
 *
 * Honest copy contract: joining records a request. It does not reserve
 * or hold a slot, and it does not promise a message — notification
 * channels ship off in beta (email is the only channel that can be on),
 * so an offer is recorded for the business and delivery is never
 * claimed here.
 */
export function WaitlistJoin({
  companyId,
  serviceId,
  serviceName,
  staffId,
  staffName,
  dateLabel,
  preferredFrom,
  preferredTo,
  partySize,
}: {
  companyId: string;
  serviceId: string;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  dateLabel: string;
  preferredFrom: string;
  preferredTo: string;
  partySize: number;
}) {
  const joinFn = useServerFn(joinWaitlist);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      joinFn({
        data: {
          companyId,
          serviceId,
          staffId,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          preferredFrom,
          preferredTo,
          partySize,
        },
      }),
    onError: (e: Error) => setError(e.message || "Could not join the waitlist. Please try again."),
  });

  if (mutation.isSuccess) {
    return (
      <div
        className="mt-4 rounded-xl border border-border bg-muted/40 p-4"
        role="status"
        aria-live="polite"
      >
        <h3 className="font-semibold text-foreground">
          {mutation.data.alreadyJoined
            ? "You are already on the waitlist for this day."
            : "You are on the waitlist for this day."}
        </h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Your request for {serviceName}
          {staffName ? ` with ${staffName}` : ""} on {dateLabel} is recorded. This does not hold or
          reserve a time. If a slot opens, the business can record an offer for you; message
          delivery depends on the channels the business has enabled, so please also check back here
          for newly opened times.
        </p>
      </div>
    );
  }

  const canSubmit = name.trim().length > 0 && /.+@.+\..+/.test(email.trim()) && !mutation.isPending;

  return (
    <form
      className="mt-4 rounded-xl border border-border bg-muted/40 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmit) return;
        setError(null);
        mutation.mutate();
      }}
    >
      <h3 className="font-semibold text-foreground">Join the waitlist for this day</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        No times are open for {serviceName}
        {staffName ? ` with ${staffName}` : ""} on {dateLabel}. Join the waitlist and your request
        is recorded for the business. Joining does not hold or reserve a time, and it does not
        guarantee a message if a slot opens.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="waitlist-name">Full name</Label>
          <Input
            id="waitlist-name"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="waitlist-email">Email</Label>
          <Input
            id="waitlist-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="waitlist-phone">Phone (optional)</Label>
          <Input
            id="waitlist-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      </div>
      {error ? (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="mt-4 min-h-11" disabled={!canSubmit}>
        {mutation.isPending ? "Joining waitlist…" : "Join waitlist"}
      </Button>
    </form>
  );
}
