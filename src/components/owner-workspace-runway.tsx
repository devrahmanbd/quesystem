/**
 * Signal Atlas onboarding: Workspace Ladder.
 * A personal owner starts with one decisive workspace-creation action; team
 * and enterprise capability is introduced as progressive expansion, never as
 * a blocker or a faux billing choice during first run.
 */
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { ArrowRight, Building2, Check, Globe, Sparkles, UsersRound } from "@/components/icons";
import { checkSlugAvailable, createMyCompany } from "@/lib/companies.functions";

type StartMode = "individual" | "team" | "enterprise";

const startModes: Array<{
  id: StartMode;
  eyebrow: string;
  title: string;
  description: string;
  icon: typeof Sparkles;
}> = [
  {
    id: "individual",
    eyebrow: "Start simple",
    title: "Just me",
    description: "Run your availability, services, and booking page from one focused workspace.",
    icon: Sparkles,
  },
  {
    id: "team",
    eyebrow: "Grow together",
    title: "A small team",
    description:
      "Invite colleagues after launch and coordinate their schedules from the same place.",
    icon: UsersRound,
  },
  {
    id: "enterprise",
    eyebrow: "Scale deliberately",
    title: "Multiple locations",
    description: "Begin with one operational home, then add locations and governance when needed.",
    icon: Building2,
  },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function OwnerWorkspaceRunway({ onCreated }: { onCreated: () => void }) {
  const checkSlug = useServerFn(checkSlugAvailable);
  const createCompany = useServerFn(createMyCompany);
  const queryClient = useQueryClient();
  const radioName = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [mode, setMode] = useState<StartMode>("individual");
  const [touchedSlug, setTouchedSlug] = useState(false);
  const [availability, setAvailability] = useState<null | boolean>(null);

  useEffect(() => {
    if (!touchedSlug) setSlug(slugify(name));
  }, [name, touchedSlug]);

  useEffect(() => {
    if (slug.length < 3) {
      setAvailability(null);
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      try {
        const result = await checkSlug({ data: { slug } });
        if (!cancelled) setAvailability(result.available);
      } catch {
        if (!cancelled) setAvailability(null);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [checkSlug, slug]);

  const creation = useMutation({
    mutationFn: () =>
      createCompany({
        data: {
          name,
          slug,
          tagline: tagline || null,
          // The business day must follow the owner's timezone, not the
          // database UTC default (dashboard showed yesterday for Dhaka).
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
        },
      }),
    onSuccess: async () => {
      toast.success("Your workspace is ready", {
        description:
          mode === "individual"
            ? "Your booking workspace is ready for its first service."
            : "Your workspace is ready. You can invite people when your setup is complete.",
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth", "roles"] }),
        queryClient.invalidateQueries({ queryKey: ["decision-deck"] }),
      ]);
      onCreated();
    },
    onError: (error: Error) =>
      toast.error("We could not create that workspace", { description: error.message }),
  });

  const selectedMode = startModes.find((option) => option.id === mode) ?? startModes[0];
  const SelectedModeIcon = selectedMode.icon;

  return (
    <section className="workspace-runway" aria-labelledby="workspace-runway-title">
      <div className="workspace-runway__lead">
        <div className="workspace-runway__lead-copy">
          <p className="workspace-eyebrow">Your booking operation, in one place</p>
          <h1 id="workspace-runway-title" className="workspace-display workspace-runway__title">
            Build the workspace that runs your day.
          </h1>
          <p className="workspace-runway__lede">
            Start with one polished booking home. Add teammates, locations, and deeper controls only
            when the work calls for them.
          </p>
        </div>

        <aside className="workspace-runway__proof" aria-label="What your new workspace includes">
          <span className="workspace-runway__proof-kicker">Included from day one</span>
          <ul className="workspace-runway__proof-list">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>A shareable booking page</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              Services and availability controls
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              One clear place for daily work
            </li>
          </ul>
        </aside>
      </div>

      <div className="workspace-runway__grid">
        <form
          className="workspace-runway__form workspace-form"
          data-prism-aura="true"
          onSubmit={(event) => {
            event.preventDefault();
            creation.mutate();
          }}
        >
          <div className="workspace-runway__form-heading">
            <span className="workspace-runway__step">01</span>
            <div>
              <h2>Set your foundation</h2>
              <p>
                These are the few details visitors will recognize first. You can refine everything
                later.
              </p>
            </div>
          </div>

          <div className="workspace-runway__fields" data-prism-zone="content">
            <label className="workspace-runway__field" htmlFor="workspace-business-name">
              <span>Workspace name</span>
              <input
                id="workspace-business-name"
                required
                autoComplete="organization"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Northstar Studio"
              />
            </label>

            <label className="workspace-runway__field" htmlFor="workspace-tagline">
              <span>What do you help people book?</span>
              <input
                id="workspace-tagline"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                maxLength={200}
                placeholder="A short description, optional"
              />
            </label>

            <label className="workspace-runway__field" htmlFor="workspace-public-slug">
              <span>Your booking address</span>
              <span className="workspace-runway__slug-input">
                <Globe size={17} strokeWidth={1.9} aria-hidden="true" />
                <span aria-hidden="true">que.qubickle.com/</span>
                <input
                  id="workspace-public-slug"
                  required
                  value={slug}
                  onChange={(event) => {
                    setTouchedSlug(true);
                    setSlug(slugify(event.target.value));
                  }}
                  minLength={3}
                  maxLength={32}
                  aria-describedby="workspace-slug-status"
                />
              </span>
              <span
                id="workspace-slug-status"
                className={`workspace-runway__slug-status ${
                  availability === true ? "is-available" : availability === false ? "is-taken" : ""
                }`}
                aria-live="polite"
              >
                {availability === true
                  ? "That address is available"
                  : availability === false
                    ? "That address is already in use"
                    : "Use 3–32 lowercase letters, numbers, or hyphens."}
              </span>
            </label>
          </div>

          <div className="workspace-runway__form-footer">
            <p>Creating a workspace never assigns a plan or sends an invitation.</p>
            <button
              type="submit"
              className="workspace-button workspace-button--primary workspace-runway__submit"
              disabled={
                creation.isPending || availability === false || slug.length < 3 || !name.trim()
              }
            >
              {creation.isPending ? "Creating workspace…" : "Create my workspace"}
              {!creation.isPending && <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
        </form>

        <aside className="workspace-runway__path" aria-label="Choose how you want to start">
          <div className="workspace-runway__path-heading">
            <span className="workspace-runway__step">02</span>
            <div>
              <h2>Choose your starting point</h2>
              <p>This does not lock your workspace. It simply tailors the next useful step.</p>
            </div>
          </div>

          <fieldset className="workspace-runway__mode-list" data-prism-zone="action-stack">
            <legend className="sr-only">How will you use QUE?</legend>
            {startModes.map((option) => {
              const Icon = option.icon;
              const selected = option.id === mode;
              return (
                <label
                  className={`workspace-runway__mode ${selected ? "is-selected" : ""}`}
                  key={option.id}
                >
                  <input
                    type="radio"
                    name={radioName}
                    value={option.id}
                    checked={selected}
                    onChange={() => setMode(option.id)}
                  />
                  <span className="workspace-runway__mode-icon">
                    <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span className="workspace-runway__mode-copy">
                    <span>{option.eyebrow}</span>
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                  </span>
                  <span className="workspace-runway__mode-dot" aria-hidden="true" />
                </label>
              );
            })}
          </fieldset>

          <div className="workspace-runway__path-note">
            <SelectedModeIcon size={17} strokeWidth={1.9} aria-hidden="true" />
            <p>
              <strong>{selectedMode.title} first.</strong> {selectedMode.description}
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
