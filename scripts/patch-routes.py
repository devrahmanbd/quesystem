import re, sys

def ensure_route(path, text):
    if f"`{path}`" in text:
        return text
    add = f" For `{path}`-scoped questions, continue to `{path}`."
    return text + add

files = {
    "appointment-management-productivity": ["/contact", "/blog", "/pricing"],
    "manual-scheduling-productivity-cost": ["/blog", "/contact", "/pricing"],
    "appointment-management-salons-studios": ["/contact", "/blog", "/pricing"],
    "appointment-management-clinics-medspas": ["/contact", "/blog", "/pricing"],
    "multi-location-appointment-control": ["/contact", "/blog", "/pricing"],
    "ten-minute-weekly-review": ["/pricing", "/contact", "/blog"],
}

for slug, missing in files.items():
    p = f"docs/marketing-content/blog/{slug}.md"
    text = open(p).read()
    for m in missing:
        text = ensure_route(m, text)
    open(p, "w").write(text)
    print(slug, "ensured:", missing)
