import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import { checkSlugAvailable, createMyCompany, getMyCompany } from "@/lib/companies.functions";
import { QuotaPanel } from "@/components/quota-panel";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  component: Dashboard,
});

function Dashboard() {
  const getMine = useServerFn(getMyCompany);
  const {
    data: company,
    isLoading,
    refetch,
  } = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!company) return <Onboarding onCreated={() => refetch()} />;
  return <Overview company={company} />;
}

function Overview({
  company,
}: {
  company: { id: string; slug: string; name: string; tagline: string | null };
}) {
  const publicPath = `/u/${company.slug}`;
  const publicUrl =
    typeof window !== "undefined" ? `${window.location.origin}${publicPath}` : publicPath;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="lg:col-span-2 rounded-xl border border-border bg-card p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Your editorial profile
        </p>
        <h1 className="mt-3 font-display text-4xl">{company.name}</h1>
        {company.tagline && <p className="mt-2 text-muted-foreground">{company.tagline}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/u/$slug"
            params={{ slug: company.slug }}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            View public page
          </Link>
          <a
            href={publicPath}
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium hover:bg-accent"
          >
            Copy link
          </a>
        </div>
      </section>
      <aside className="rounded-xl border border-border bg-card p-8 flex flex-col items-center text-center">
        <h3 className="font-display text-xl">Business card</h3>
        <p className="mt-1 text-xs text-muted-foreground">Scan to open your public page</p>
        <div className="mt-4 rounded-lg bg-white p-3">
          <QRCodeSVG value={publicUrl} size={160} />
        </div>
        <a
          href={publicUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 text-xs text-signature-coral hover:underline break-all"
        >
          {publicUrl}
        </a>
      </aside>
      <div className="lg:col-span-3">
        <QuotaPanel companyId={company.id} />
      </div>
    </div>
  );
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

function Onboarding({ onCreated }: { onCreated: () => void }) {
  const checkSlug = useServerFn(checkSlugAvailable);
  const createCompany = useServerFn(createMyCompany);
  const router = useRouter();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [touchedSlug, setTouchedSlug] = useState(false);
  const [avail, setAvail] = useState<null | boolean>(null);

  useEffect(() => {
    if (!touchedSlug) setSlug(slugify(name));
  }, [name, touchedSlug]);

  useEffect(() => {
    if (slug.length < 3) {
      setAvail(null);
      return;
    }
    let cancel = false;
    const t = setTimeout(async () => {
      try {
        const r = await checkSlug({ data: { slug } });
        if (!cancel) setAvail(r.available);
      } catch {
        if (!cancel) setAvail(null);
      }
    }, 350);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [slug, checkSlug]);

  const mutation = useMutation({
    mutationFn: () => createCompany({ data: { slug, name, tagline: tagline || null } }),
    onSuccess: () => {
      toast.success("Profile created");
      onCreated();
      router.invalidate();
      navigate({ to: "/dashboard" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-xl rounded-xl border border-border bg-card p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
        Welcome to Que
      </p>
      <h1 className="mt-3 font-display text-3xl">Claim your profile</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Pick a name and a slug. You can edit everything else later.
      </p>

      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">
            Business name
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">
            Public slug
          </label>
          <div className="mt-1 flex items-center rounded-md border border-input bg-background focus-within:border-primary">
            <span className="px-3 text-sm text-muted-foreground">/u/</span>
            <input
              required
              value={slug}
              onChange={(e) => {
                setTouchedSlug(true);
                setSlug(slugify(e.target.value));
              }}
              minLength={3}
              maxLength={32}
              className="w-full bg-transparent px-1 py-2.5 text-sm focus:outline-none"
            />
          </div>
          {slug.length >= 3 && avail !== null && (
            <p className={`mt-1 text-xs ${avail ? "text-green-700" : "text-destructive"}`}>
              {avail ? "Available" : "Taken — try another"}
            </p>
          )}
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">
            Tagline (optional)
          </label>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={200}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={mutation.isPending || avail === false || slug.length < 3}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {mutation.isPending ? "Creating…" : "Create profile"}
        </button>
      </form>
    </div>
  );
}
