import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { acceptManagerInvitation } from "@/lib/manager-workspace.functions";

export const Route = createFileRoute("/join-manager")({
  component: JoinManager,
  head: () => ({
    meta: [
      { title: "Accept workspace invitation | QUE" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
});

function JoinManager() {
  const accept = useServerFn(acceptManagerInvitation);
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const value = window.location.hash.slice(1);
    setToken(/^[A-Za-z0-9_-]{43}$/.test(value) ? value : "");
  }, []);
  return (
    <main className="mx-auto max-w-lg space-y-4 px-5 py-12">
      <h1 className="text-2xl font-medium">Accept workspace invitation</h1>
      {token === null && <p role="status">Loading invitation…</p>}
      {token === "" && <p role="alert">Open the full invitation link provided by the Owner.</p>}
      {token && (
        <>
          <p>
            Sign in using the verified email address that received this invitation, then return to
            accept it.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/auth"
              search={{ mode: "signin" }}
              target="_blank"
              rel="noopener noreferrer"
              className="workspace-button workspace-button--secondary"
            >
              Sign in
            </Link>
            <button
              type="button"
              disabled={busy}
              className="workspace-button workspace-button--primary"
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const result = await accept({ data: { token } });
                  if (!result.accepted) {
                    setError(
                      "This invitation could not be accepted. Check the signed-in email or request a new link.",
                    );
                    return;
                  }
                  window.history.replaceState(null, "", "/join-manager");
                  await cache.invalidateQueries({ queryKey: ["auth", "roles"] });
                  await navigate({ to: "/manager", replace: true });
                } catch {
                  setError(
                    "Sign in with the invited email address before accepting the invitation.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Accepting…" : "Accept invitation"}
            </button>
          </div>
        </>
      )}
      {!!error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </main>
  );
}
