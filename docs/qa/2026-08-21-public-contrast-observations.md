# Public Contrast Inspection — 2026-08-21

The source-server inspection confirmed the root CTA defect: the general `.que-public a { color: inherit; }` reset carried higher specificity than the global navigation CTA declaration. As a result, **Start with QUE** inherited white text over its lime action surface. The repair adds higher-specificity dark-ink CTA rules and guarantees SVG icon inheritance.

The shared navigation surface was also strengthened from a translucent mineral layer to `rgba(7, 17, 31, 0.94)`. This preserves a stable dark background and readable white navigation text on light platform, security, contact, legal, and refund routes.

The browser inspection of `/docs` showed the repaired global CTA rendering with dark text on lime. The documentation cards use light paper surfaces; their inherited white card text was additionally corrected to dark ink, with dark green labels/actions and darker support copy. Remaining visual validation must run after a production-candidate build, with motion settled, because browser captures during entrance transitions can make in-flow content appear temporarily muted.
