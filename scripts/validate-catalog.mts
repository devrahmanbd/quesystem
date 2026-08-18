import { readFileSync } from "node:fs";

const slugToWords = (slug: string) => {
  const text = readFileSync(`docs/marketing-content/blog/${slug}.md`, "utf8");
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`|[\]()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return cleaned.length;
};

const slugs = [
  "appointment-management-productivity",
  "manual-scheduling-productivity-cost",
  "appointment-management-salons-studios",
  "appointment-management-clinics-medspas",
  "multi-location-appointment-control",
  "ten-minute-weekly-review",
];
const requiredRoutes = ["/features", "/why-que", "/solutions", "/pricing", "/docs", "/security", "/contact", "/resources", "/blog"];
const prohibited = [
  /\b(?:this|que|the system|it)\s+guarantee(?:s|d)?\s+(?:revenue|attendance|savings|utilization|results)/i,
  /100%\s+(?:secure|uptime|reliable)/i,
  /certified\s+compliance/i,
  /customer(?:s)?\s+(?:increased|reduced|saved)\s+\d+%/i,
  /no\s+configuration\s+required/i,
];

let ok = true;
for (const slug of slugs) {
  const md = readFileSync(`docs/marketing-content/blog/${slug}.md`, "utf8");
  const words = slugToWords(slug);
  const missingRoutes = requiredRoutes.filter((r) => !md.includes(`\`${r}\``));
  const violations = prohibited.map((p) => (p.test(md) ? p.source : null)).filter(Boolean);
  const hasEvidence = /scenario|evidence|provenance|conceptual/i.test(md);
  const hasAuthors = /QUE Product Editorial/i.test(md) && /reviewed by|reviewer/i.test(md);
  console.log(
    slug,
    `words=${words}`,
    `missingRoutes=${missingRoutes.length ? missingRoutes.join(",") : "none"}`,
    `violations=${violations.length}`,
    `evidence=${hasEvidence}`,
    `authors=${hasAuthors}`,
  );
  if (words < 4000 || missingRoutes.length || violations.length || !hasEvidence || !hasAuthors) ok = false;
}
console.log("catalog ok:", ok);
process.exit(ok ? 0 : 1);
