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
import { issueTeamInvitation } from "@/lib/team-invitations.functions";

/** Owner-issued staff invitation link (72h, single-use, email-bound). */
export function TeamInvite() {
  const issue = useServerFn(issueTeamInvitation);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");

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
          Invite staff
        </button>
      </SheetTrigger>
      <SheetContent className="max-w-full overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Invite staff</SheetTitle>
          <SheetDescription>
            The invited person signs in with this email address and accepts the link to join your
            team.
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
                  data: { email: String(values.get("email") ?? "") },
                });
                if (result.token) setUrl(`${window.location.origin}/join#${result.token}`);
                else
                  setStatus(
                    "The invitation could not be issued. Check the address and any existing invite.",
                  );
              } catch {
                setStatus("The invitation result could not be verified.");
              } finally {
                setPending(false);
              }
            }}
          >
            <label className="grid gap-1 text-sm">
              Staff email
              <input
                className="rounded-md border border-border px-3 py-2"
                type="email"
                name="email"
                required
                maxLength={254}
              />
            </label>
            <button
              type="submit"
              className="workspace-button workspace-button--primary"
              disabled={pending}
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
