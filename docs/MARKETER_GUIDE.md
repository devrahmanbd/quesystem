# Marketer Guide

You own pipeline, positioning, and conversion. The platform gives you CMS, SEO, A/B, forms, newsletter, and analytics — use them.

## Week-1 setup checklist

- [ ] **Admin → Settings → Brand**: logo, colors, social links, footer copy.
- [ ] **Admin → Settings → Analytics**: GTM/GA4 container, Meta Pixel, LinkedIn Insight.
- [ ] **Admin → Settings → Cookie Consent**: regions, banner copy, vendor list.
- [ ] **Admin → SEO**: confirm `sitemap.xml`, `news-sitemap.xml`, `robots.txt`, `rss.xml` all return 200.
- [ ] Submit sitemaps to Google Search Console + Bing Webmaster.
- [ ] **Pages → SEO Panel**: title, meta, OG image, schema on every landing page.
- [ ] **Admin → Testimonials**: load 5+ real testimonials (name, role, company, photo).
- [ ] **Admin → Newsletter**: confirm double-opt-in template and welcome email.
- [ ] **Dashboard → Forms**: build a lead-magnet form, wire to newsletter list.

## Content engine (weekly cadence)

- [ ] 1 blog post (`kind=post`) targeting a single keyword cluster.
- [ ] 1 doc update or how-to (`kind=doc`).
- [ ] 1 customer story (`kind=case-study`).
- [ ] Newsletter send (curated round-up + 1 product nugget).
- [ ] Repurpose: blog → 5 social posts → 1 short video.

## SEO checklist (per page/post)

- [ ] Title <60 chars, primary keyword near the front.
- [ ] Meta description <160 chars, includes a benefit + CTA.
- [ ] One H1; H2/H3 use keyword variations.
- [ ] Slug: lowercase, hyphenated, ≤5 words.
- [ ] OG image set (1200×630). Twitter card auto.
- [ ] Internal links: 3+ to related docs/posts.
- [ ] Schema: `Article` / `Product` / `FAQPage` / `Breadcrumb` via SEO Panel.
- [ ] Alt text on every image.
- [ ] Run **SEO Panel → Analyze** — fix all red flags.
- [ ] Add to sitemap (automatic on publish).

## Landing page conversion

- [ ] Above the fold: outcome headline, sub-line proof, primary CTA.
- [ ] Social proof within first scroll (logos + testimonial slider).
- [ ] Pricing visible without sign-up.
- [ ] FAQ section with `FAQPage` schema.
- [ ] Sticky CTA on mobile.
- [ ] Page weight <300KB initial; Lighthouse Performance ≥90.

## A/B testing workflow

1. Hypothesis: "If we change X, [metric] improves by Y because Z."
2. **Admin → Experiments Config**: create experiment key (e.g. `home_hero`), define 2-3 variants with weights.
3. Wire variant in the component (see `getExperimentVariant()` in `src/lib/analytics.ts`).
4. Run until each variant has ≥200 conversions OR 2 weeks, whichever first.
5. **Admin → Experiments**: export CSV, pick winner, set winner weight to 100, archive losers.
6. Document the result.

## Funnel + KPIs to watch

| Stage | Metric | Where |
|---|---|---|
| Awareness | sessions, top pages | GA4 + `/admin/analytics` |
| Acquisition | sign-up rate | Experiments dashboard |
| Activation | first booking created | Dashboard → Analytics |
| Revenue | MRR, ARPU | Admin → Billing |
| Retention | 30-day active tenants | Admin → Analytics |
| Referral | NPS, testimonial submits | Admin → Testimonials |

## Trust & compliance (don't skip)

- [ ] `/legal/terms`, `/legal/privacy`, `/legal/dpa` published and dated.
- [ ] Cookie consent enforced before any third-party script fires.
- [ ] GDPR/CCPA data-export + delete requests routed to Admin → Tickets.
- [ ] Security page (`/security`) lists SOC2/ISO posture + sub-processors.

## Growth playbook (90 days to traction)

- **Day 1–30**: 10 published pages (5 landing, 5 blog), GSC verified, 50 newsletter subs, first 5 testimonials.
- **Day 31–60**: 1 partner integration announced, first webinar, first paid trial cohort.
- **Day 61–90**: ICP locked (1-2 segments), pricing test concluded, public roadmap live, first 3 case studies.
