import * as React from "react";

/**
 * Drop-in replacements for the lucide-react icons we use across routes.
 * Renders MingCute icon-font glyphs via `<i className="mgc_..." />`.
 *
 * API compat with lucide:
 *   - accepts `className` (extracts `h-N` to set font-size)
 *   - accepts `style`, event handlers, etc.
 */
type IconProps = Omit<React.HTMLAttributes<HTMLElement>, "children"> & {
  className?: string;
};

function fontSizeFromClass(cls: string): string | undefined {
  const m = cls.match(/(?:^|\s)h-(\d+(?:\.\d+)?)/);
  if (!m) return undefined;
  return `${parseFloat(m[1]) * 0.25}rem`;
}

function makeIcon(mgc: string) {
  const Comp = React.forwardRef<HTMLElement, IconProps>(function Icon(
    { className = "", style, ...rest },
    ref,
  ) {
    const fontSize = fontSizeFromClass(className);
    return (
      <i
        ref={ref}
        aria-hidden="true"
        {...rest}
        className={`${mgc} inline-flex items-center justify-center leading-none ${className}`}
        style={fontSize ? { fontSize, ...style } : style}
      />
    );
  });
  return Comp;
}

export const Calendar = makeIcon("mgc_calendar_line");
export const ArrowRight = makeIcon("mgc_arrow_right_line");
export const Check = makeIcon("mgc_check_line");
export const Bell = makeIcon("mgc_notification_line");
export const BarChart3 = makeIcon("mgc_chart_bar_line");
export const Shield = makeIcon("mgc_shield_line");
export const Smartphone = makeIcon("mgc_cellphone_line");
export const Zap = makeIcon("mgc_lightning_line");
export const Cpu = makeIcon("mgc_chip_line");
export const Send = makeIcon("mgc_send_line");
export const Database = makeIcon("mgc_storage_line");
export const Server = makeIcon("mgc_server_line");
export const Network = makeIcon("mgc_wifi_line");
export const HelpCircle = makeIcon("mgc_question_line");
export const Quote = makeIcon("mgc_quote_left_line");
export const ShieldCheck = makeIcon("mgc_safety_certificate_line");
export const Clock = makeIcon("mgc_time_line");
export const Lock = makeIcon("mgc_lock_line");
export const XCircle = makeIcon("mgc_close_circle_line");
export const AlertCircle = makeIcon("mgc_alert_line");
export const CheckCircle2 = makeIcon("mgc_check_circle_line");
export const Trash2 = makeIcon("mgc_delete_2_line");
export const Plus = makeIcon("mgc_add_line");
export const Save = makeIcon("mgc_save_line");
export const List = makeIcon("mgc_list_check_line");
export const User = makeIcon("mgc_user_3_line");
export const Users = makeIcon("mgc_group_line");
export const Sparkles = makeIcon("mgc_sparkles_line");
export const Layers = makeIcon("mgc_layers_line");
export const CreditCard = makeIcon("mgc_bank_card_line");
export const Globe = makeIcon("mgc_earth_line");
export const Star = makeIcon("mgc_star_fill");
export const Minus = makeIcon("mgc_minus_line");
export const ChevronLeft = makeIcon("mgc_left_line");
export const ChevronRight = makeIcon("mgc_right_line");
export const Mail = makeIcon("mgc_mail_line");
export const Twitter = makeIcon("mgc_twitter_line");
export const Linkedin = makeIcon("mgc_linkedin_line");
export const Github = makeIcon("mgc_github_line");
export const Menu = makeIcon("mgc_menu_line");
export const X = makeIcon("mgc_close_line");
