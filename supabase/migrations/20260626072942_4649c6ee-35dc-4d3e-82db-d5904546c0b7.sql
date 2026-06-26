
insert into public.cms_posts (kind, slug, title, excerpt, body_md, published, published_at)
values
  ('doc', 'getting-started', 'Getting started',
   'Set up your first tenant in under 5 minutes.',
$md$# Getting started

Welcome to **QUE**. This guide walks you through creating your first tenant, inviting staff, and taking your first booking.

## 1. Create your account
Sign up from the home page and verify your email. You will land on the onboarding wizard.

## 2. Configure your company
Pick a slug, upload a logo, and set your timezone and currency.

## 3. Add a service
Define your first bookable service: duration, price, and capacity.

## 4. Share your booking link
Your public page lives at `/u/<your-slug>`. Share it anywhere — or embed it on your site.
$md$, true, now()),
  ('doc', 'embedding', 'Embedding the booker',
   'Drop QUE into any website with a single script tag.',
$md$# Embedding the booker

Paste the snippet from **Dashboard → Embed** into any HTML page:

```html
<script src="https://your-domain.com/api/public/embed/your-slug.js" async></script>
```

Supports inline, popup, and floating-action-button modes.
$md$, true, now()),
  ('doc', 'webhooks', 'Webhooks',
   'Receive real-time events for bookings, payments, and customers.',
$md$# Webhooks

Configure outbound webhooks under **Dashboard → Integrations → Webhooks**.

Events include `booking.created`, `booking.cancelled`, `payment.succeeded`, and `customer.created`. Each delivery is signed with HMAC-SHA256 and retried with exponential backoff.
$md$, true, now()),
  ('doc', 'api', 'API reference',
   'Programmatic access to bookings, services, and customers.',
$md$# API reference

All endpoints live under `/api/public/*` and require a tenant API token (Dashboard → Settings → API).

Rate limited to 60 req/min per token.
$md$, true, now())
on conflict (kind, slug) do nothing;
