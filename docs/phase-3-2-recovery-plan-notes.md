# Phase 3.2 Recovery Plan Notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`, section 4 Subscriber Operating System.

## 4.1 Prism Control shell

- Preserve the dedicated `TeamShell`; do not share `RootShell` components, root tokens, or root navigation.
- Build around a compact SVG-icon rail that expands on explicit preference, keyboard focus, or mobile-sheet interaction. Navigation must not depend on hover-only behavior.
- Keep company identity, active role, account/profile control, and contextual live signal in a purposeful header cluster.
- Use a material-like rail/top bar only to separate navigation from content; content should remain legible mineral panels rather than glass containers.
- Keep role-filtered navigation and `preload="intent"`; order links around daily work: Today, Calendar, Bookings, Inbox, Meetings, then business/growth/system groups.
- Keep mobile navigation focus-trapped, return focus to its trigger, announce route change, and prevent body scroll without layout shift.
- Standardize spacing with an explicit desktop grid and mobile-collapse behavior; pages must not introduce arbitrary width, padding, or shadow values.

## 4.2 Workline signature

- Keep a compact Workline directly under the shell header, driven only by authorized real data.
- Render exactly Now, Next, and At risk. Omit unknown data rather than inventing a metric or leaving empty decorative chrome.
- Use text, time, icon, and color together: coral = human review, aqua = current/live, amber = time risk, blue = deliberate navigation/context.
- Allow a selected Workline item to reveal a compact detail/action panel with interruptible, keyboard-safe transition.
- Refresh on a bounded interval with stale-data indicators; do not animate full tables or reorder large lists on refresh.
- Instrument performance safely: measure load/refresh latency and failure categories without sending personal booking content.

## 4.3 Dual-persona context without authority confusion

- Use a named context switcher: `Manage [company]` and `My appointments`; do not label it generic `Account` or `Switch mode`.
- Show the switcher only after the deferred, authorized customer-context check completes.
- Preserve isolated query caches, authorization checks, private metadata, and independent shells after switching.
- Sign-out remains separate and failure-safe; it is never hidden inside the persona switcher.

## Acceptance dependency

The PDF states that at 1440px, 768px, and 375px the user can answer now/next/at-risk and reach the relevant route with one deliberate action; the shell should feel energetic and technical, but no feature should compete with the actual work.
