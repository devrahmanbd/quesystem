/**
 * Compatibility icon shim.
 *
 * The prior adapter rendered MingCute font glyphs, which coupled core
 * controls to a global stylesheet and made failed font requests look like
 * missing UI. This module preserves that existing import surface while
 * rendering inline, tree-shakeable reference/Lucide SVGs through the typed
 * product adapter (`./icon.tsx`, Phase 2.4).
 *
 * Each name below is a component — not a raw glyph — so call sites keep
 * working (`<ChevronRight className="h-4 w-4" />`) while every render
 * passes through the single sanctioned stroke width (constant 1.8)
 * and the decorative-by-default accessibility contract
 * (aria-hidden unless a `label` is given).
 *
 * New icon roles belong in `./icon.tsx` (the closed `QUE_ICON_NAMES` set).
 * This file only maps legacy names onto approved roles; it may never
 * import from lucide-react or any icon font again.
 */

import type { CSSProperties } from "react";
import { QueIcon, type QueIconName, type QueIconProps } from "./icon";

type ShimProps = Omit<QueIconProps, "name" | "label"> & {
  label?: string;
  className?: string;
  strokeWidth?: number;
};

/** Size inference from Tailwind size classes, matching the product scale. */
function sizeFromClassName(className?: string): number {
  if (!className) return 24;
  const arbitrary = className.match(/h-\[(\d+(?:\.\d+)?)px\]/);
  if (arbitrary) return Math.max(8, Number(arbitrary[1]));
  const match = className.match(/h-(\d+)(?:\s|$|")/);
  if (!match) return 24;
  const px = Number(match[1]) * 4;
  if (!Number.isFinite(px)) return 24;
  return Math.max(8, px);
}

function shim(name: QueIconName) {
  const Component = ({ className, label, strokeWidth, ...rest }: ShimProps) => {
    const size = sizeFromClassName(className);
    // The product stroke is a constant 1.8 (adapter 2.6.0); a
    // per-call-site strokeWidth is ignored rather than honoured, so no
    // call site can paint thicker than the reference.
    void strokeWidth;
    return <QueIcon name={name} size={size} className={className} label={label} {...rest} />;
  };
  Component.displayName = name;
  return Component;
}

// ---- product icon surface (lucide-named shims → approved QueIcon roles) ----

export const Activity = shim("activity");
export const CalendarCheck2 = shim("calendar-check");
export const CircleAlert = shim("alert-circle");
export const ClipboardList = shim("clipboard-list");
export const FileText = shim("file-text");
export const LayoutGrid = shim("layout-grid");
export const LayoutPanelTop = shim("layout-panel-top");
export const ListChecks = shim("list-checks");
export const Megaphone = shim("megaphone");
export const MessageSquareText = shim("message-square-text");
export const PanelLeftClose = shim("panel-left-close");
export const Settings = shim("settings");
export const PanelLeftOpen = shim("panel-left-open");
export const Percent = shim("percent");
export const Wallet = shim("wallet");
export const MessageSquareQuote = shim("message-quote");
export const AlertCircle = shim("alert-circle");
export const AlertTriangle = shim("alert");
export const TriangleAlert = shim("alert");
export const Archive = shim("archive");
export const ArrowDown = shim("arrow-down");
export const ArrowDownRight = shim("arrow-right");
export const ArrowLeft = shim("arrow-left");
export const ArrowRight = shim("arrow-right");
export const ArrowUp = shim("arrow-up");
export const ArrowUpRight = shim("arrow-right");
export const BarChart3 = shim("chart");
export const Building2 = shim("building");
export const DatabaseBackup = shim("database-backup");
export const Bell = shim("bell");
export const BellRing = shim("bell");
export const Blocks = shim("layers");
export const BookOpen = shim("file-text");
export const BellOff = shim("bell-off");
export const Calendar = shim("calendar");
export const CalendarCheck = shim("calendar-check");
export const CalendarClock = shim("calendar-clock");
export const CalendarDays = shim("calendar-days");
export const CalendarPlus = shim("calendar-plus");
export const CalendarRange = shim("calendar-range");
export const Check = shim("check");
export const CheckCheck = shim("check");
export const CheckCircle2 = shim("check-circle");
export const CheckCircle = shim("check-circle");
export const CheckSquare = shim("check-circle");
export const ChevronDown = shim("chevron-down");
export const ChevronLeft = shim("chevron-left");
export const ChevronRight = shim("chevron-right");
export const ChevronUp = shim("chevron-up");
export const Circle = shim("circle");
export const CircleCheck = shim("check-circle");
export const CircleDollarSign = shim("dollar");
export const CircleDot = shim("circle-dot");
export const CircleHelp = shim("help");
export const CircleX = shim("x-circle");
export const Clock = shim("clock");
export const Clock3 = shim("clock");
export const CirclePlay = shim("arrow-right");
export const Command = shim("zap");
export const Compass = shim("globe");
export const CornerDownRight = shim("corner-down-right");
export const Copy = shim("file-text");
export const CopyCheck = shim("file-text");
export const CreditCard = shim("credit-card");
export const Cpu = shim("cpu");
export const Database = shim("database");
export const DollarSign = shim("dollar");
export const DoorOpen = shim("external-link");
export const Download = shim("arrow-down");
export const Dumbbell = shim("activity");
export const Eye = shim("search");
export const ExternalLink = shim("external-link");
export const FileSpreadsheet = shim("file-text");
export const Github = shim("github");
export const Files = shim("file-text");
export const Footprints = shim("activity");
export const GitBranch = shim("network");
export const Globe = shim("globe");
export const GripVertical = shim("grip-vertical");
export const HelpCircle = shim("help");
export const Heart = shim("message");
export const Home = shim("home");
export const Inbox = shim("inbox");
export const Info = shim("help");
export const Key = shim("lock");
export const Layers = shim("layers");
export const Languages = shim("globe");
export const Linkedin = shim("linkedin");
export const Link2 = shim("external-link");
export const List = shim("list");
export const ListTodo = shim("list-todo");
export const Settings2 = shim("settings");
export const RefreshCcw = shim("refresh");
export const Lock = shim("lock");
export const LifeBuoy = shim("help");
export const Mail = shim("mail");
export const LocationPin = shim("location");
export const SwitchView = shim("switch-view");
export const MapPin = shim("globe");
export const Menu = shim("menu");
export const MessageSquare = shim("message");
export const MessageSquareHeart = shim("message");
export const Minus = shim("minus");
export const MoreHorizontal = shim("more");
export const Moon = shim("circle");
export const Music = shim("sparkles");
export const Network = shim("network");
export const PanelLeft = shim("panel-left");
export const Palette = shim("sparkles");
export const Pause = shim("circle");
export const Phone = shim("smartphone");
export const Play = shim("arrow-right");
export const Plus = shim("plus");
export const ReceiptText = shim("receipt-text");
export const Repeat = shim("refresh");
export const ScanFace = shim("user");
export const Scissors = shim("minus");
export const ServerCrash = shim("server");
export const SlidersHorizontal = shim("settings");
export const Stethoscope = shim("activity");
export const Sun = shim("circle");
export const UsersRound = shim("users-round");
export const BadgeDollarSign = shim("badge-dollar-sign");
export const CalendarHeart = shim("calendar-heart");
export const ScrollText = shim("scroll-text");
export const Quote = shim("quotes");
export const Gauge = shim("gauge");
export const Landmark = shim("landmark");
export const LayoutDashboard = shim("dashboard");
export const RefreshCw = shim("refresh");
export const Save = shim("save");
export const Search = shim("search");
export const Send = shim("send");
export const Server = shim("server");
export const Shield = shim("shield");
export const ShieldCheck = shim("shield-check");
export const Smartphone = shim("smartphone");
export const Sparkles = shim("sparkles");
export const Star = shim("star");
export const ThumbsUp = shim("check");
export const ThumbsDown = shim("close");
export const Trash2 = shim("trash");
export const Twitter = shim("twitter");
export const User = shim("user");
export const UserPlus = shim("user-add");
export const UserCheck = shim("user-check");
export const UserX = shim("x-circle");
export const Users = shim("users");
export const Webhook = shim("network");
export const X = shim("close");
export const Zap = shim("zap");
/** Exact Stitch reference QUE mark (sidebar brand block, 18px). */
export const QueMark = shim("que-mark");
