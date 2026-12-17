import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { getTenantPage, type TenantPageData } from "@/lib/pages.public.functions";
import { BlockRenderer } from "@/cms/renderer";
import { formatPublicPrice } from "@/lib/workspace-reliability";
import { publicCompanyHoursLines, publicHoursLines } from "@/lib/public-tenant-locations";

type Fetcher = (args: { data: { slug: string } }) => Promise<TenantPageData | null>;

/**
 * Inline tenant home renderer used by host-based rendering at `/`
 * (clean URL — no redirect to /u/slug). Mirrors the leaf u.$slug.index
 * layout but lighter; full CMS blocks render via BlockRenderer.
 *
 * BrandStyle is injected by the parent `u.$slug` layout when rendered
 * under that path; on host-based `/` the caller is responsible for
 * wrapping with `<BrandStyle …>`.
 */
export function TenantHomeInline({
  slug,
  profilePath = `/u/${slug}`,
}: {
  slug: string;
  profilePath?: string;
}) {
  const fetcher = useServerFn(getTenantPage) as Fetcher;
  const { data } = useSuspenseQuery(
    queryOptions({
      queryKey: ["tenant-page", slug, "home"],
      queryFn: () => fetcher({ data: { slug } }),
      staleTime: 60_000,
    }),
  );
  if (!data) return null;
  const {
    company,
    blocks,
    services,
    staff,
    gallery,
    hasPage,
    locations,
    locationHours,
    companyHours,
  } = data;

  return (
    <div className="que-brand min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <nav className="container-editorial flex h-20 items-center justify-between">
          <a href={profilePath} className="font-display text-2xl font-bold tracking-tight">
            {company.name}
          </a>
          <Link
            to="/u/$slug/book"
            params={{ slug }}
            search={{ embed: undefined, publication: undefined }}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Book Appointment
          </Link>
        </nav>
      </header>

      {hasPage ? (
        <BlockRenderer
          blocks={blocks}
          tenant={{
            company: {
              id: company.id,
              slug: company.slug,
              name: company.name,
              accent_color: company.accent_color,
            },
            services,
            staff,
            gallery,
          }}
        />
      ) : (
        <section className="container-editorial py-24 text-center md:py-32">
          <h1 className="mx-auto max-w-4xl font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
            {company.tagline ?? company.name}
          </h1>
          {company.description && (
            <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
              {company.description}
            </p>
          )}
          <Link
            to="/u/$slug/book"
            params={{ slug }}
            search={{ embed: undefined, publication: undefined }}
            className="mt-10 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Book an Appointment
          </Link>
          {services.length > 0 && (
            <div className="mx-auto mt-16 max-w-3xl text-left">
              <h2 className="font-display text-3xl tracking-tight">Services</h2>
              <ul className="mt-6 divide-y divide-border">
                {services.map((service) => (
                  <li
                    key={service.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-4"
                  >
                    <div>
                      <p className="font-medium">{service.name}</p>
                      {service.description && (
                        <p className="mt-1 text-sm text-muted-foreground">{service.description}</p>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {service.duration_minutes} min
                      {service.price_cents > 0
                        ? ` · ${formatPublicPrice(service.price_cents, company.default_currency)}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(locations.length > 0 || company.address || companyHours.length > 0) && (
            <div className="mx-auto mt-12 max-w-3xl text-left">
              <h2 className="font-display text-3xl tracking-tight">Location &amp; hours</h2>
              {locations.length > 0 ? (
                <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                  {locations.map((location) => {
                    const hours = publicHoursLines(location.id, locationHours, companyHours);
                    return (
                      <li key={location.id} className="rounded-lg border border-border p-4">
                        <p className="font-medium">{location.name}</p>
                        {location.address && (
                          <p className="mt-1 text-sm text-muted-foreground">{location.address}</p>
                        )}
                        {location.phone && (
                          <p className="mt-1 text-sm text-muted-foreground">{location.phone}</p>
                        )}
                        {hours.length > 0 && (
                          <ul className="mt-3 space-y-1 text-sm">
                            {hours.map((line) => (
                              <li key={line.weekday}>{line.label}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-6 rounded-lg border border-border p-4">
                  {company.address && <p className="text-sm">{company.address}</p>}
                  {company.phone && (
                    <p className="mt-1 text-sm text-muted-foreground">{company.phone}</p>
                  )}
                  {companyHours.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm">
                      {publicCompanyHoursLines(companyHours).map((line) => (
                        <li key={line.weekday}>{line.label}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          {staff.length > 0 && (
            <div className="mx-auto mt-12 max-w-3xl text-left">
              <h2 className="font-display text-3xl tracking-tight">Our team</h2>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                {staff.map((member) => (
                  <li key={member.id} className="rounded-lg border border-border p-4">
                    <p className="font-medium">{member.display_name}</p>
                    {member.title && (
                      <p className="mt-1 text-sm text-muted-foreground">{member.title}</p>
                    )}
                    {member.bio && <p className="mt-2 text-sm">{member.bio}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <footer className="container-editorial py-12 text-sm text-muted-foreground">
        © {new Date().getFullYear()} {company.name}
      </footer>
    </div>
  );
}

export function WildcardUnknown({ attempted }: { attempted?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">404</p>
        <h1 className="mt-4 font-display text-4xl">No workspace at this address</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {attempted ? (
            <>
              We couldn't find a tenant called <span className="font-mono">{attempted}</span>.
            </>
          ) : (
            "This subdomain isn't claimed."
          )}
        </p>
        <a
          href="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Go to Que
        </a>
      </div>
    </div>
  );
}
