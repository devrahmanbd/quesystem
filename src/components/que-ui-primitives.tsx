import * as React from "react";
import { Link } from "@tanstack/react-router";

// =============================================================================
// QUE UI PRIMITIVES — DESIGN.md Specification
// Minimal Black & White + Facebook Blue Action + Favicon Calm Pink Smoothness
// =============================================================================

export interface QueButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "calm" | "ghost";
  size?: "md" | "lg";
  fullWidthMobile?: boolean;
  to?: string;
  href?: string;
  children: React.ReactNode;
}

export const QueButton = React.forwardRef<HTMLButtonElement, QueButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      fullWidthMobile = true,
      to,
      href,
      children,
      className = "",
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-display font-semibold transition-all duration-150 rounded-lg select-none active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer";

    const sizeStyles = size === "lg" ? "h-[54px] px-7 text-[16px]" : "h-[48px] px-5 text-[15px]";

    const variantStyles = {
      primary:
        "bg-[#1877F2] hover:bg-[#0866FF] active:bg-[#0055D4] text-white shadow-sm hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1877F2]",
      secondary:
        "bg-white hover:bg-[#F9FAFB] text-[#0A0A0A] border border-[#E5E7EB] hover:border-[#D1D5DB] shadow-xs",
      calm: "bg-[#FFF5F6] hover:bg-[#FFE4E8] text-[#E11D48] border border-[#FFE4E8] hover:border-[#FECDD3]",
      ghost: "bg-transparent hover:bg-[#F3F4F6] text-[#0A0A0A]",
    }[variant];

    const mobileStyles = fullWidthMobile ? "w-full sm:w-auto" : "";
    const combinedClassName = `${baseStyles} ${sizeStyles} ${variantStyles} ${mobileStyles} ${className}`.trim();

    if (to) {
      return (
        <Link to={to} className={combinedClassName}>
          {children}
        </Link>
      );
    }

    if (href) {
      return (
        <a href={href} className={combinedClassName}>
          {children}
        </a>
      );
    }

    return (
      <button ref={ref} className={combinedClassName} {...props}>
        {children}
      </button>
    );
  },
);
QueButton.displayName = "QueButton";

export interface QuePillBadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "calm" | "blue" | "neutral";
  hasPulseDot?: boolean;
  children: React.ReactNode;
}

export function QuePillBadge({
  variant = "calm",
  hasPulseDot = false,
  children,
  className = "",
  ...props
}: QuePillBadgeProps) {
  const base =
    "inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[13px] sm:text-[14px] font-semibold tracking-wide uppercase leading-none select-none";

  const variants = {
    calm: "bg-[#FFF1F3] border border-[#FFE4E8] text-[#E11D48]",
    blue: "bg-[#EBF5FF] border border-[#C2E0FF] text-[#0866FF]",
    neutral: "bg-[#F3F4F6] border border-[#E5E7EB] text-[#374151]",
  }[variant];

  return (
    <div className={`${base} ${variants} ${className}`} {...props}>
      {hasPulseDot && (
        <span
          className={`w-2 h-2 rounded-full animate-pulse ${
            variant === "blue" ? "bg-[#1877F2]" : "bg-[#F43F5E]"
          }`}
        />
      )}
      {children}
    </div>
  );
}

export interface QueCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "calm" | "dark";
  padding?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

export function QueCard({
  variant = "default",
  padding = "md",
  children,
  className = "",
  ...props
}: QueCardProps) {
  const base = "rounded-xl transition-all duration-200";

  const paddingStyles = {
    sm: "p-4 sm:p-5",
    md: "p-6 sm:p-8",
    lg: "p-8 sm:p-10",
  }[padding];

  const variants = {
    default: "bg-white border border-[#E5E7EB] shadow-xs hover:border-[#D1D5DB]",
    calm: "bg-[#FFF8F9] border border-[#FFE4E8] shadow-xs hover:border-[#FECDD3]",
    dark: "bg-[#0A0A0A] text-white border border-[#262626] shadow-md",
  }[variant];

  return (
    <div className={`${base} ${paddingStyles} ${variants} ${className}`} {...props}>
      {children}
    </div>
  );
}

export interface QueScrollTrackProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function QueScrollTrack({ children, className = "", ...props }: QueScrollTrackProps) {
  return (
    <div
      className={`w-full overflow-x-auto scroll-smooth pb-2 pt-1 no-scrollbar [-webkit-overflow-scrolling:touch] [scroll-snap-type:x_proximity] ${className}`}
      {...props}
    >
      <div className="flex items-center gap-3 min-w-max px-1">{children}</div>
    </div>
  );
}

export interface QueSectionProps extends React.HTMLAttributes<HTMLElement> {
  variant?: "canvas" | "calm" | "dark";
  containerSize?: "normal" | "wide" | "narrow";
  children: React.ReactNode;
}

export function QueSection({
  variant = "canvas",
  containerSize = "normal",
  children,
  className = "",
  ...props
}: QueSectionProps) {
  const backgrounds = {
    canvas: "bg-white text-[#0A0A0A]",
    calm: "bg-[#FFF5F6] text-[#0A0A0A]",
    dark: "bg-[#0A0A0A] text-white",
  }[variant];

  const containerWidths = {
    normal: "max-w-6xl",
    wide: "max-w-7xl",
    narrow: "max-w-4xl",
  }[containerSize];

  return (
    <section
      className={`relative w-full overflow-hidden py-16 sm:py-24 ${backgrounds} ${className}`}
      {...props}
    >
      <div className={`mx-auto px-4 sm:px-6 lg:px-8 ${containerWidths}`}>{children}</div>
    </section>
  );
}
