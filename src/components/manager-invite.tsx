import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { listLocations } from "@/lib/locations.functions";
import { issueManagerInvitation } from "@/lib/manager-workspace.functions";

export function ManagerInvite() {
  const read = useServerFn(listLocations);
  const issue = useServerFn(issueManagerInvitation);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const locations = useQuery({
    queryKey: ["manager-invite-locations"],
    queryFn: () => read({ data: {} }),
    enabled: open,
  });

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) {
          setUrl("");
          setStatus("");
        }
      }}
    >
      <SheetTrigger asChild>
        <button type="button" className="workspace-button workspace-button--secondary">
          Invite manager
        </button>
      </SheetTrigger>
      <SheetContent className="max-w-full overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Invite manager</SheetTitle>
          <SheetDescription>
            Assign a company or location scope before sharing the invitation link.
          </SheetDescription>
        </SheetHeader>
        {url ? (
          <div className="mt-5 space-y-3">
            <p className="text-sm">
              Send this single-use link to the invited address. It expires in 72 hours.
            </p>
            <label className="grid gap-1 text-sm">
              Invitation link
              <input
                className="rounded-md border border-border px-3 py-2"
                readOnly
                value={url}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setStatus("Invitation link copied.");
                } catch {
                  setStatus("Select the link to copy it manually.");
                }
              }}
            >
              Copy link
            </button>
          </div>
        ) : (
          <form
            className="mt-5 space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              setStatus("");
              setPending(true);
              try {
                const result = await issue({
                  data: {
                    email: String(values.get("email") ?? ""),
                    locationId: String(values.get("location") ?? "") || null,
                  },
                });
                if (result.token) setUrl(`${window.location.origin}/join-manager#${result.token}`);
                else
                  setStatus(
                    "The invitation could not be issued. Check the address, scope, and any existing invite.",
                  );
              } catch {
                setStatus("The invitation result could not be verified.");
              } finally {
                setPending(false);
              }
            }}
          >
            <label className="grid gap-1 text-sm">
              Manager email
              <input
                className="rounded-md border border-border px-3 py-2"
                type="email"
                name="email"
                required
                maxLength={254}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Operational scope
              <select
                className="rounded-md border border-border px-3 py-2"
                name="location"
                disabled={!locations.isSuccess}
              >
                <option value="">Full company</option>
                {locations.data
                  ?.filter((location) => location.is_active)
                  .map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
              </select>
            </label>
            {locations.isError && (
              <button
                type="button"
                className="workspace-panel__link"
                onClick={() => void locations.refetch()}
              >
                Retry loading scope
              </button>
            )}
            <button
              type="submit"
              className="workspace-button workspace-button--primary"
              disabled={pending || !locations.isSuccess}
            >
              {pending ? "Issuing invitation…" : "Create invitation"}
            </button>
          </form>
        )}
        {!!status && (
          <p role="status" className="mt-3 text-sm">
            {status}
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
