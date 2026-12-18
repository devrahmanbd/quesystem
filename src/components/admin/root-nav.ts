import {
  Activity,
  Building2,
  CreditCard,
  DatabaseBackup,
  LayoutDashboard,
  LayoutGrid,
  MessageSquare,
  MessageSquareQuote,
  Percent,
  ScrollText,
  Settings,
  Users,
  Wallet,
} from "@/components/icons";

/**
 * QUE Platform Control Plane — the one nav/tab registry for /root.
 *
 * Every entry is a real, reachable destination (a tab the console
 * renders). No duplicate labels pointing at the same tab, no entries
 * for modules that do not exist yet: Wave 3/4 add an item here in the
 * same change that lands its panel, and both the shell sidebar
 * (grouped) and the console tab bar pick it up from this list.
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
  { id: "support", label: "Support AI", icon: MessageSquare, group: "Control" },
  { id: "plans", label: "Plans", icon: CreditCard, group: "Commercial" },
  { id: "matrix", label: "Plan matrix", icon: LayoutGrid, group: "Commercial" },
  { id: "commission", label: "Commission", icon: Percent, group: "Commercial" },
  { id: "payouts", label: "Payouts", icon: Wallet, group: "Commercial" },
  { id: "testimonials", label: "Testimonials", icon: MessageSquareQuote, group: "Commercial" },
  { id: "audit", label: "Audit log", icon: ScrollText, group: "Governance" },
  { id: "settings", label: "Platform settings", icon: Settings, group: "Governance" },
  { id: "observability", label: "Observability", icon: Activity, group: "Operations" },
  { id: "backups", label: "Backups", icon: DatabaseBackup, group: "Operations" },
] as const;

export type RootTabId = (typeof ROOT_TABS)[number]["id"];
