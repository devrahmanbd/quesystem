import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <section className="max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-sm">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Retired settings
        </p>
        <h1 className="mt-2 font-display text-3xl">Notification configuration is unavailable</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Provider credentials, channel toggles, templates, recipient logs, reminders, and delivery
          controls are intentionally disabled while governed communication authority and independent
          delivery safeguards are built.
        </p>
      </header>
      <Button asChild className="mt-5">
        <a href="/dashboard/communications">View governed communication state</a>
      </Button>
    </section>
  );
}
