# QUE future product scope

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) defines the product sequence beyond Core.

## PHASE 02 — STANDARD

Progress the governed website and content workflows already in source. Validate publishing authority, draft privacy, form submission and media access, site delivery, domains and booking embeds. Keep advanced marketing automation deferred. See [the preserved content program](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

Verify real provider delivery for SMS confirmation and communications. Treat Twilio and Telnyx as selected SMS integrations, with local providers later. Calling selection includes QBX, Twilio and Telnyx. Selection is independent of a working runtime. Verify connected workflows and owner-authorized Agent and MCP execution before promoting features. QBX remains a separate provider product.

See the [product phase crosswalk](docs/product-phase-crosswalk.md) for existing readiness. Platform and engineering obligations remain shared. Historical business assumptions, possible markets and revisit triggers are retained below and do not imply commitments.

## Historical record

> Superseded product scope and sequencing. The retained text records prior decisions, evidence and open obligations. Its phase labels are historical identifiers.

<details>
<summary>Original planning record</summary>

# QUE — Future: beyond the MVP

**Status:** Merged 2026-11-16. Everything in this file is OUT of MVP
scope. Each item carries its trigger — the evidence or decision that
promotes it into the roadmap. Nothing here is scheduled; triggers are
not dates.
**MVP definition:** [`MVP.md`](./MVP.md) ·
**Forward plan:** [`ROADMAP.md`](./ROADMAP.md) ·
**Constitution:** [`SYSTEM.md`](./SYSTEM.md)

---

## 1. Post-MVP phases (sequenced, gated)

These are the phases after the MVP loop is proven. Exit criteria live
in [`ROADMAP.md`](./ROADMAP.md) §5.

### Phase 3 — Channels + inbox

Trigger: Slice 1 proven in pilots ([`MVP.md`](./MVP.md) §4 go rule met).

- QBX call handling: hours routing, missed-call SMS text-back,
  after-hours answering with AI disclosure + human handoff. No
  press-1 IVR confirm as default — evidence found almost no owner
  pull for it.
- WhatsApp via approved templates + 24h window (provider route to be
  decided; claim-ledger row 1 requires a shipped native channel
  before any WhatsApp claim upgrades).
- Telegram opt-in bot. Discord staff alerts first (new booking, gap
  filled, no-show, low balance); customer use only if pilots ask.
- Unified inbox: one thread per customer across channels, channel
  badges, consent, fallback order (preferred → SMS → email),
  per-message metering.
- Number package / pay-as-you-go billing with number inventory and
  usage metering (no code exists today — fresh build).

### Phase 4 — Agent booking + MCP as a product

Trigger: the loop proven AND the existing MCP server verified
([`MVP.md`](./MVP.md) §3.2).

- Agent booking tool through the same admission RPCs, with audit log
  and human handoff. Chat-first, approve-first.
- MCP as a shipped product: adopt the existing 19-tool registry or
  rebuild the planned 5-tool surface (availability, expiring hold,
  book, reschedule/cancel, waitlist fill) — owner decision. Scopes +
  rate limits. Hosted endpoint only with deploy + monitoring proof.
  The claim ledger updates before any shipped claim.

### Phase 5 — Attachments (only where pilots ask)

Trigger: pilots ask for it, with evidence.

- Website as booking page + simple site from the existing page
  builder (not a rival to Wix — a good booking page that happens to
  be a site).
- Marketing only where it touches bookings: rebooking, win-back,
  review requests, missed-call text-back.
- Sales only as client history + follow-up, not a full CRM.

## 2. The all-in-one vision (roadmap, not a build)

Owner vision (2026-11-15): all appointment-based business setup in
one place — website through marketing to sales. Assessment: feasible
as a vision and roadmap, not as one build and not as an MVP.

Sequencing: prove the booking / confirm / deposit / backfill loop
first; then website as a booking page plus a simple site from the
existing builder; then marketing only where it touches bookings
(integrating Google/Meta/messaging rather than rebuilding); sales
last, only as client history and follow-up if pilots ask.

Early test to run (not a build): will owners move their website and
marketing to QUE, or do they want to keep what already works and just
connect it? If it is the second, integrations beat rebuilding. The
original roadmap's Tracks C/D/E (embed, content, SEO expansion) are
the first-class form of this vision; Phase 5 is their gated revival.

## 3. Deferred features (with revisit triggers)

- **Native apps.** Trigger: the web loop proves itself in pilots.
  Responsive web only until then.
- **Quebec / French.** Trigger: ON/BC proven; Quebec needs French
  language support plus distinct rules. The codebase is effectively
  English-only today.
- **EMR/charting, insurance billing, AI scribe.** Trigger: charting
  or billing partnerships exist, or pilots demand them with evidence.
  Never fight Jane head-on as a clinic record system. Insurance
  scope if ever built: TELUS eClaims / HCAI / WSIB / OHIP.
- **Marketplace / directory.** Trigger: a distribution reason that
  outweighs the commission model QUE positions against. The wedge is
  no commission on a business's own clients; a marketplace must not
  reintroduce it by the back door.
- **Memberships / packages depth, multi-location enterprise.**
  Trigger: pilot demand. Enterprise surface exists in code; depth is
  deferred.
- **Full CRM, ad platforms.** Trigger: pilots ask with evidence.
  Out of the booking-led thesis until then.
- **Discord customer channel.** Trigger: pilots ask. Staff alerts
  first (Phase 3).
- **Voice IVR confirm as default.** Rejected as the default on
  evidence (almost no owner pull; SMS confirm is the evidenced
  preference). Revisit only on direct pilot demand.
- **Full AI front-desk replacement.** Trigger: after-hours/overflow
  answering proven with measured hang-ups and wrong bookings below
  the pilot's go threshold. Never clinical or emergency handling.
- **Number porting.** Later phase; shown as "coming" rather than
  faked. Porting without downtime is the bar.
- **Multi-region / data residency.** Claim-ledger row 2: roadmap.
  Trigger: a signed enterprise SLA or supported region selection at
  provisioning.
- **SOC 2 Type II / ISO 27001.** Claim-ledger rows 7/9. Confirm the
  current status with the owner; certification is a company program,
  not a feature, and no claim ships ahead of evidence.

## 4. QBX as a PBX product (separate track, not QUE)

QBX is the owner's own, already-tested telephony system. QUE uses it
as its telephony provider; the QBX-as-PBX-product track is separate
and is not planned in the QUE documents.

Thesis (owner): a PBX market remains for small companies who find
3CX a trap/unusable. Evidence (2026-11-15): 3CX grievances are real
but concentrated among MSPs/partners/self-hosters (pricing
trajectory, forced v18→v20, $75 tickets); end-user sentiment is
4.4/5 on G2; no demand was found from non-technical owners for a DIY
FreeSWITCH PBX; no Canada PBX owner voice was found; 3CX already
ships an AI Receptionist, so AI phone does not differentiate QBX.

If pursued, the tested positioning is MSP-first: managed
small-business PBX for 5–50 users — one predictable flat price,
support included, no forced breaking upgrades, Canadian hosting +
E911 + CAD billing, migration tooling, central management. Trust
proof required before scale: public pricing + changelog + update
policy, published support SLA, data-residency statement, reference
deployments. Unproven without live deployments.

## 5. Parked product questions

- Will owners move website/marketing to QUE or prefer integrations?
  (early test, not a build — see §2).
- Caller tolerance for AI vs missed-call SMS text-back (needs a
  live A/B on real businesses).
- Missed-call volume on 5–10 real businesses (unquantified for
  Canada salons; vendor figures do not hold up).
- Willingness to pay / switch, with migration pain measured.
- QBX live call quality with 2–3 real companies.
- Agent approve-first default beyond pilots.
- QBX full-call start trigger (proposed: pre-seed AND ≥2 pilots
  asking for after-hours answering, OR a missed-call log showing
  material after-hours volume).

## 6. What must never be claimed ahead of proof

- MCP shipped/hosted/verified — until build, test, handler, and
  deploy proof exists and the claim ledger is updated first.
- Canary/blue-green/zero-downtime QUE deploys — until a second
  instance exists.
- Native WhatsApp channel — until shipped and verified (ledger
  row 1).
- Compliance certifications (HIPAA/BAA, SOC 2, ISO 27001, GDPR
  beyond "aligned controls") — until executed evidence exists
  (ledger rows 3, 7, 8, 9).
- Regional data residency — until an SLA or region selection exists
  (ledger row 2).

The governing rule, from the repo's own ledgers: a claim graduates
only when the evidence is satisfied AND the ledger is updated first
— never the page alone.

</details>
