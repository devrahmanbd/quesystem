export type QuotaKey =
  | "staff"
  | "services"
  | "branches"
  | "locations"
  | "pages"
  | "blog_posts"
  | "forms"
  | "customers"
  | "newsletter_subscribers"
  | "bookings_per_month"
  | "submissions_per_month"
  | "custom_domains";

export const COUNT_QUERY: Record<QuotaKey, { table: string; scope: "company" | "monthly" }> = {
  staff: { table: "staff_members", scope: "company" },
  services: { table: "services", scope: "company" },
  branches: { table: "locations", scope: "company" },
  locations: { table: "locations", scope: "company" },
  pages: { table: "pages", scope: "company" },
  blog_posts: { table: "cms_posts", scope: "company" },
  forms: { table: "forms", scope: "company" },
  customers: { table: "marketing_leads", scope: "company" },
  newsletter_subscribers: { table: "newsletter_subscribers", scope: "company" },
  bookings_per_month: { table: "bookings", scope: "monthly" },
  submissions_per_month: { table: "form_submissions", scope: "monthly" },
  custom_domains: { table: "tenant_domains", scope: "company" },
};

export const LIMIT_COLUMN: Record<QuotaKey, string> = {
  staff: "max_staff",
  services: "max_services",
  branches: "max_branches",
  locations: "max_locations",
  pages: "max_pages",
  blog_posts: "max_blog_posts",
  forms: "max_forms",
  customers: "max_customers",
  newsletter_subscribers: "max_newsletter_subscribers",
  bookings_per_month: "max_bookings_per_month",
  submissions_per_month: "max_submissions_per_month",
  custom_domains: "max_custom_domains",
};
