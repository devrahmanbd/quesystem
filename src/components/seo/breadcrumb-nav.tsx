import React from "react";
import { Link } from "@tanstack/react-router";
import { QueIcon } from "@/components/icon";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbNavProps {
  items: BreadcrumbItem[];
  className?: string;
}

/**
 * §U6 Visible Breadcrumb Navigation Component (TODO.md step 182).
 *
 * Renders an accessible breadcrumb trail matching schema.org BreadcrumbList.
 * Features:
 * - Semantic `<nav aria-label="Breadcrumbs">` with `<ol>` and `<li>` items
 * - Clean chevron separators
 * - Current item aria-current="page"
 */
export function BreadcrumbNav({ items, className = "" }: BreadcrumbNavProps) {
  if (!items || items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumbs"
      className={`flex items-center text-xs text-muted-foreground ${className}`}
    >
      <ol className="flex flex-wrap items-center gap-1.5 list-none m-0 p-0">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          // Breadcrumb hrefs are concrete paths (/u/<slug>[/blog][?category=<slug>]);
          // split them into the route literal + params (+ search) the Link type requires.
          const [pathPart, queryPart] = (item.href ?? "").split("?");
          const segments = pathPart.split("/");
          const slug = segments[2] ?? "";
          const isBlog = segments[3] === "blog";
          const category = queryPart ? new URLSearchParams(queryPart).get("category") : null;

          return (
            <li key={index} className="inline-flex items-center gap-1.5">
              {index > 0 && (
                <QueIcon
                  name="chevron-right"
                  size={10}
                  className="text-muted-foreground/60 shrink-0"
                />
              )}
              {isLast || !item.href ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={`truncate max-w-[200px] sm:max-w-xs ${
                    isLast ? "font-medium text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {item.label}
                </span>
              ) : isBlog ? (
                <Link
                  to="/u/$slug/blog"
                  params={{ slug }}
                  search={category ? { category } : undefined}
                  className="truncate max-w-[150px] sm:max-w-xs transition-colors hover:text-foreground hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <Link
                  to="/u/$slug"
                  params={{ slug }}
                  className="truncate max-w-[150px] sm:max-w-xs transition-colors hover:text-foreground hover:underline"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
