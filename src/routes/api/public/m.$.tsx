import { createFileRoute } from "@tanstack/react-router";

// -----------------------------------------------------------------------------
// Public media proxy. Streams bytes from the private 'media' bucket via
// supabaseAdmin and sets long Cache-Control so the edge absorbs traffic.
// URL: /api/public/m/{companyId}/{...path}
//
// Why a proxy instead of public bucket / signed URLs:
//   * workspace policy blocks public buckets here.
//   * signed URLs expire, which would corrupt persisted block JSON.
//   * an immutable, content-addressed-style URL is trivially CDN-cacheable —
//     origin sees ~1 req per asset per cache window regardless of viewers.
//
// Audit fix 2026-12-19 (anon media-bucket proxy): previously ANY object in
// the private bucket was readable by anyone who knew/guessed its path —
// including unregistered objects and other tenants' uploads. Access is now
// scoped to exactly the two public-by-design shapes:
//   1. {companyId}/{uuid}-{name} where a media_assets row registers that
//      exact storage_path for that company AND the company is published and
//      not suspended. Unregistered objects, suspended/unpublished tenants'
//      media, and cross-tenant path/row mismatches are 404.
//   2. companies/{companyId}/{...} profile/staff/gallery uploads, only when
//      a public row actually references that exact path (company logo/hero,
//      staff avatar, gallery item) for a published, non-suspended tenant.
//   3. cms/{uuid}.{ext} platform CMS uploads (adminUploadCmsMedia), whose
//      unguessable uuid filename is the capability, as before.
// Registered tenant assets remain public-by-URL by design: their URLs are
// persisted in published page/post JSON. What anon can no longer do is
// enumerate or read arbitrary bucket objects. Responses also carry
// nosniff + a sandbox CSP so an uploaded SVG/HTML asset cannot execute
// same-origin, and non-image types are served as downloads.
// -----------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CMS_PATH_RE =
  /^cms\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,10}$/i;

// Content types safe to render inline from our own origin. Anything else
// (html, svg handled below, pdf, archives, unknown) downloads instead.
const INLINE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
]);

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" },
  });
}

/** Reject traversal, encoding tricks, and anything outside the two shapes. */
export function parsePublicMediaPath(
  splat: string,
): { kind: "cms" } | { kind: "tenant" | "company-ref"; companyId: string } | null {
  if (!splat || splat.length > 512) return null;
  if (splat.includes("..") || splat.includes("\\") || splat.includes("\0")) return null;
  // The router already URL-decodes the splat; a remaining % means a
  // double-encoded probe — refuse rather than decode again.
  if (splat.includes("%")) return null;
  if (CMS_PATH_RE.test(splat)) return { kind: "cms" };
  const companyRef = splat.match(
    /^companies\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(staff-[0-9a-f-]{36}|gallery-\d+|logo_url-\d+|hero_image_url-\d+)\.[a-z0-9]{1,10}$/i,
  );
  if (companyRef) return { kind: "company-ref", companyId: companyRef[1] };
  const slash = splat.indexOf("/");
  if (slash <= 0) return null;
  const companyId = splat.slice(0, slash);
  const rest = splat.slice(slash + 1);
  if (!UUID_RE.test(companyId)) return null;
  // Uploads are {companyId}/{uuid}-{safeName} (media-upload-modal); require
  // the uuid segment so paths stay unguessable and folder walks 404.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-|\/|\.)/i.test(rest)) {
    return null;
  }
  return { kind: "tenant", companyId };
}

export const Route = createFileRoute("/api/public/m/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const splat = (params as { _splat?: string })._splat ?? "";
        const parsed = parsePublicMediaPath(splat);
        if (!parsed) return notFound();
        try {
          return await servePublicMedia(splat, parsed);
        } catch {
          // Fail closed: an unavailable backend must not become an oracle
          // distinguishing registered from unregistered paths.
          return notFound();
        }
      },
    },
  },
});

async function servePublicMedia(
  splat: string,
  parsed: NonNullable<ReturnType<typeof parsePublicMediaPath>>,
): Promise<Response> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let registeredMime: string | null = null;
  if (parsed.kind === "company-ref") {
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("id, is_published, is_suspended, logo_url, hero_image_url")
      .eq("id", parsed.companyId)
      .maybeSingle();
    if (!company?.is_published || company.is_suspended) return notFound();
    if (company.logo_url !== splat && company.hero_image_url !== splat) {
      const [{ data: staff }, { data: gallery }] = await Promise.all([
        supabaseAdmin
          .from("staff_members")
          .select("id")
          .eq("company_id", parsed.companyId)
          .eq("avatar_url", splat)
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from("gallery_items")
          .select("id")
          .eq("company_id", parsed.companyId)
          .eq("image_url", splat)
          .limit(1)
          .maybeSingle(),
      ]);
      if (!staff && !gallery) return notFound();
    }
  }
  if (parsed.kind === "tenant") {
    // Scope check: exact registered asset for this tenant, and the
    // tenant is publicly visible. Service role is used only after
    // this projection authorizes the exact object.
    const [{ data: asset }, { data: company }] = await Promise.all([
      supabaseAdmin
        .from("media_assets")
        .select("id, mime_type")
        .eq("company_id", parsed.companyId)
        .eq("storage_path", splat)
        .maybeSingle(),
      supabaseAdmin
        .from("companies")
        .select("id, is_published, is_suspended")
        .eq("id", parsed.companyId)
        .maybeSingle(),
    ]);
    if (!asset || !company?.is_published || company.is_suspended) return notFound();
    registeredMime = asset.mime_type;
  }

  const { data, error } = await supabaseAdmin.storage.from("media").download(splat);
  if (error || !data) return notFound();

  const contentType = (registeredMime || data.type || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const inline = INLINE_TYPES.has(contentType);
  const buf = await data.arrayBuffer();
  return new Response(buf, {
    status: 200,
    headers: {
      "Content-Type": inline ? contentType : "application/octet-stream",
      "Content-Disposition": inline ? "inline" : "attachment",
      "X-Content-Type-Options": "nosniff",
      // Uploaded SVG/HTML must never run script in our origin even
      // when navigated to directly.
      "Content-Security-Policy": "default-src 'none'; sandbox",
      // 1 day at edge, SWR a week — the path is permanent, so this is safe.
      "Cache-Control":
        "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800, immutable",
    },
  });
}

export function mediaUrl(storagePath: string) {
  return `/api/public/m/${storagePath}`;
}
