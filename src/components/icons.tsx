/**
 * Product SVG icon adapter.
 *
 * The prior adapter rendered MingCute font glyphs, which coupled core controls
 * to a global stylesheet and made failed font requests look like missing UI.
 * These exports preserve the existing import surface while rendering inline,
 * tree-shakeable SVGs through the already-installed Lucide React package.
 *
 * A future approved icon-family migration can change this one module after its
 * commercial license, SSR behavior, and bundle characteristics are verified.
 */
export {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  CreditCard,
  Database,
  Github,
  Globe,
  HelpCircle,
  Layers,
  Linkedin,
  List,
  Lock,
  Mail,
  Menu,
  MessageSquare,
  Minus,
  Network,
  Plus,
  Quote,
  Save,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Twitter,
  User,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
