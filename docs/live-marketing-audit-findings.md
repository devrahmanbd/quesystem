# Live Marketing Audit Findings

Date: 2026-08-17
Deployment: https://que.qubickle.com/

## Features

The deployed `/features` route resolves successfully with title `What Que does for you — QUE`. The rendered page contains one headline, one supporting sentence, and eight short feature cards covering calendar booking, payments, branded booking pages, forms, reminders, calendar sync, branding, and analytics. Browser extraction reported approximately 75 visible words. The screenshot showed a pale blue background and equal-card grid, not the richer long-form Signal Atlas / Prism Control experience described in the planning documents.

## Pricing

The deployed `/pricing` route resolves successfully with title `Pricing — QUE`. The page contains a headline, short supporting paragraph, a placeholder message (`Plans are being finalized.`), and two contact CTAs. Browser extraction reported approximately 46 visible words. No pricing tiers, plan comparison, qualification guidance, FAQ, commercial proof, or meaningful lead-capture flow was visible. The route is therefore materially below the promised substantive pricing page scope.

These are live observations, not claims about the source tree. The browser screenshots are saved under `/home/ubuntu/screenshots/` with the corresponding route names and timestamps.

## Blog

The deployed `/blog` route resolves with title `Blog — QUE`, but the visible page says `No posts yet.` and contains only a short introductory sentence. It does not demonstrate the promised QUE editorial system or SEO content program.

## Documentation

The deployed `/docs` route resolves with title `Documentation — QUE` and includes a search control and a welcome heading, but the navigation and body both say `No docs yet.`. The live page does not provide the promised documentation/resource depth.

The Blog and Docs screenshots are saved under `/home/ubuntu/screenshots/` with the route-specific timestamps returned by the browser.

## Contact

The deployed `/contact` route resolves with title `Contact — QUE` and provides three mailto links for sales, support, and security. It has no visible lead form, qualification fields, consent language, or inline conversion workflow. It is a contact directory, not the promised lead-generation page.

## Legal

The deployed `/legal/privacy` route returns `Not found` with title `Not found`. The passive curl checks also returned 404 for `/legal/terms` and `/legal/refunds`. This is a production route gap for required legal and refund-policy pages.

The Contact and Legal screenshots are saved under `/home/ubuntu/screenshots/` with the route-specific timestamps returned by the browser.


## Post-push verification

After commit `7f0c578` was pushed to `main`, `https://que.qubickle.com/why-que` still returned the deployed 404 page, and `https://que.qubickle.com/features` still rendered the previous compact eight-card page with the title “More time. Less stress. Happier clients.” rather than the newly wired long-form renderer. The live deployment therefore has not consumed the pushed commit, or its deployment pipeline is not connected to this repository/branch. This is now an explicit deployment-blocking finding.
