import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatCompanyWhen } from "@/lib/decision-deck";
import { getMyCompany } from "@/lib/companies.functions";
import { listMyServices } from "@/lib/services.functions";
import { listWaitlist } from "@/lib/workflows.functions";
import {
  notificationStateLabel,
  offerWaitlistEntryToNextSlot,
} from "@/lib/recovery-actions.functions";

export function BookingWaitlist({ timezone }: { timezone: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="border-y border-border py-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">Waitlist</summary>
      {open && <WaitlistEntries timezone={timezone} />}
    </details>
  );
}

function WaitlistEntries({ timezone }: { timezone: string | null }) {
  const getCompany = useServerFn(getMyCompany);
  const list = useServerFn(listWaitlist);
  const getServices = useServerFn(listMyServices);
  const query = useQuery({
    queryKey: ["operator-waitlist"],
    queryFn: async () => {
      const company = await getCompany();
      if (!company) throw new Error("Workspace unavailable");
      const [entries, services] = await Promise.all([
        list({ data: { companyId: company.id } }),
        getServices().catch(() => []),
      ]);
      const names = new Map(services.map((service) => [service.id, service.name]));
      return entries.map((row) => ({
        id: row.id,
        name: row.customer_name,
        service: names.get(row.service_id),
        status: row.status,
        expiresAt: row.offer_expires_at,
        partySize: row.party_size,
      }));
    },
  });
  if (query.isPending)
    return (
      <p className="mt-3 text-sm" role="status">
        Loading waitlist…
      </p>
    );
  if (query.isError)
    return (
      <p className="mt-3 text-sm" role="alert">
        Couldn’t load the waitlist.{" "}
        <button
          type="button"
          className="workspace-panel__link"
          onClick={() => void query.refetch()}
        >
          Try again
        </button>
      </p>
    );
  if (!query.data.length)
    return <p className="mt-3 text-sm text-muted-foreground">No waitlist requests yet.</p>;
  return (
    <ul className="mt-3 divide-y divide-border">
      {query.data.map((row) => (
        <WaitlistEntryRow key={row.id} row={row} timezone={timezone} />
      ))}
    </ul>
  );
}

function WaitlistEntryRow({
  row,
  timezone,
}: {
  row: {
    id: string;
    name: string;
    service: string | undefined;
    status: string;
    expiresAt: string | null;
    partySize: number;
  };
  timezone: string | null;
}) {
  const queryClient = useQueryClient();
  const offerFn = useServerFn(offerWaitlistEntryToNextSlot);
  const [message, setMessage] = useState<string | null>(null);
  const expiry = row.expiresAt ? formatCompanyWhen(row.expiresAt, timezone) : null;
  const mutation = useMutation({
    mutationFn: () =>
      offerFn({ data: { waitlistEntryId: row.id, operationId: crypto.randomUUID() } }),
    onSuccess: async (result) => {
      if (result.offered) {
        setMessage(
          `Offer recorded. ${notificationStateLabel(result.notificationStatus, result.channel)}.`,
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["operator-waitlist"] }),
          queryClient.invalidateQueries({ queryKey: ["recovery-offer-board"] }),
        ]);
      } else {
        setMessage(result.message);
      }
    },
    onError: () => setMessage("The offer could not be recorded. Try again."),
  });

  return (
    <li className="flex flex-wrap justify-between gap-2 py-3 text-sm">
      <div className="min-w-0 break-words">
        <p className="font-semibold">{row.name}</p>
        <p className="text-muted-foreground">
          {row.service ?? "Service unavailable"} · Party of {row.partySize}
        </p>
        {row.status === "waiting" ? (
          <button
            type="button"
            className="workspace-panel__link mt-1 min-h-11"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Recording offer…" : "Offer next released slot"}
          </button>
        ) : null}
        {message ? (
          <p className="mt-1 text-muted-foreground" role="status">
            {message}
          </p>
        ) : null}
      </div>
      <div>
        <p className="capitalize">
          {row.status === "notified" ? "Offer recorded" : row.status.replaceAll("_", " ")}
        </p>
        {expiry && (
          <p className="text-muted-foreground">
            Offer expiry{" "}
            <time dateTime={row.expiresAt ?? undefined}>
              {expiry.day} at {expiry.time}
            </time>
          </p>
        )}
      </div>
    </li>
  );
}
