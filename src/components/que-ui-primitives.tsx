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
      fullWidthMobile,
      to,
      href,
      children,
      className = "",
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-display font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out rounded-lg select-none active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap";

    const sizeStyles = size === "lg" ? "min-h-[52px] px-7 text-[16px]" : "min-h-[44px] px-5 text-[15px]";

    const variantStyles = {
      primary:
        "bg-[#0C63E4] hover:bg-[#0854C7] active:bg-[#06429E] text-white shadow-xs hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C63E4]",
      secondary:
        "bg-white hover:bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1] hover:border-[#94A3B8] shadow-xs",
      calm: "bg-[#FFF1F3] hover:bg-[#FFE4E8] text-[#BE123C] border border-[#FFE4E8] hover:border-[#FECDD3]",
      ghost: "bg-transparent hover:bg-[#F1F5F9] text-[#1E293B]",
    }[variant];

    // DESIGN.md §5.1: only a section's PRIMARY call to action expands on
    // mobile. Secondary/calm/ghost controls keep their intrinsic width.
    const shouldFillMobile = fullWidthMobile ?? variant === "primary";
    const mobileStyles = shouldFillMobile ? "w-full sm:w-auto" : "w-auto";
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
    "inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[13px] sm:text-[14px] font-semibold tracking-wide uppercase leading-none select-none whitespace-nowrap";

  const variants = {
    calm: "bg-[#FFF1F3] border border-[#FFE4E8] text-[#BE123C]",
    blue: "bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8]",
    neutral: "bg-[#F1F5F9] border border-[#E2E8F0] text-[#334155]",
  }[variant];

  return (
    <div className={`${base} ${variants} ${className}`} {...props}>
      {hasPulseDot && (
        <span
          className={`w-2 h-2 rounded-full animate-pulse ${
            variant === "blue" ? "bg-[#0C63E4]" : "bg-[#F43F5E]"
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
  const base = "rounded-xl transition-[transform,border-color,box-shadow] duration-150 ease-out";

  const paddingStyles = {
    sm: "p-4 sm:p-5",
    md: "p-6 sm:p-8",
    lg: "p-8 sm:p-10",
  }[padding];

  const variants = {
    default: "bg-white text-[#0F172A] border border-[#E2E8F0] shadow-xs hover:border-[#CBD5E1]",
    calm: "bg-[#FFF8F9] text-[#0F172A] border border-[#FFE4E8] shadow-xs hover:border-[#FECDD3]",
    dark: "bg-[#0F172A] text-[#F8FAFC] border border-[#334155] shadow-md",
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
    canvas: "bg-[#FAFBFD] text-[#0F172A]",
    calm: "bg-[#FFF5F6] text-[#0F172A]",
    dark: "bg-[#0B0F19] text-[#F8FAFC]",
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
