import {
  Activity,
  Building2,
  CreditCard,
  DatabaseBackup,
  Gauge,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  MessageSquareQuote,
  Percent,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Users,
} from "@/components/icons";

/**
 * QUE Platform Control Plane — the one nav/tab registry for /root.
 *
 * Final Wave 4 registry, grouped exactly as the owner brief:
 * Control / Commercial / Governance / Operations. Every entry is a
 * real, reachable destination the console renders; sub-views (plan
 * matrix inside Plans & Entitlements, Support AI inside Support,
 * commission/payouts inside Finance, observability config inside
 * Observability & Incidents) live within their module tab.
 * Testimonials remains a real Commercial surface.
 */
export type RootNavGroup = "Control" | "Commercial" | "Governance" | "Operations";

export const ROOT_NAV_GROUPS: readonly RootNavGroup[] = [
  "Control",
  "Commercial",
  "Governance",
  "Operations",
];

export const ROOT_TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, group: "Control" },
  { id: "tenants", label: "Tenants", icon: Building2, group: "Control" },
  { id: "users", label: "Users & Teams", icon: Users, group: "Control" },
  { id: "plans", label: "Plans & Entitlements", icon: CreditCard, group: "Commercial" },
  { id: "subscriptions", label: "Subscriptions & Billing", icon: ScrollText, group: "Commercial" },
  { id: "promotions", label: "Promotions & Coupons", icon: Percent, group: "Commercial" },
  { id: "finance", label: "Finance & Reconciliation", icon: Landmark, group: "Commercial" },
  { id: "testimonials", label: "Testimonials", icon: MessageSquareQuote, group: "Commercial" },
  { id: "activity", label: "Activity & Audit", icon: Activity, group: "Governance" },
  { id: "security", label: "Security & Access", icon: ShieldCheck, group: "Governance" },
  { id: "support", label: "Support & Customers", icon: LifeBuoy, group: "Governance" },
  { id: "observability", label: "Observability & Incidents", icon: Gauge, group: "Operations" },
  { id: "infrastructure", label: "Infrastructure & Health", icon: Server, group: "Operations" },
  { id: "backups", label: "Backups & DR", icon: DatabaseBackup, group: "Operations" },
  { id: "settings", label: "Platform Settings", icon: Settings, group: "Operations" },
] as const;

export type RootTabId = (typeof ROOT_TABS)[number]["id"];

/** Legacy tab ids → final registry ids (old links keep working). */
export const LEGACY_TAB_ALIASES: Record<string, RootTabId> = {
  matrix: "plans",
  commission: "finance",
  payouts: "finance",
  audit: "activity",
};
