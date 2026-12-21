"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
}

export function SurfaceCard({ children, className = "" }: SurfaceCardProps) {
  return (
    <div
      className={`rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] ${className}`}
    >
      {children}
    </div>
  );
}

export type StatusTone = "neutral" | "brand" | "success" | "warn" | "danger";

const TONE_CLASS_MAP: Record<StatusTone, string> = {
  neutral:
    "bg-[var(--hp-surface-2)] text-[var(--hp-text-2)] border-[var(--hp-border)]",
  brand:
    "bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] border-[var(--hp-brand-border)]",
  success:
    "bg-[var(--hp-success-soft)] text-[var(--hp-success)] border-transparent",
  warn: "bg-[var(--hp-warn-soft)] text-[var(--hp-warn)] border-transparent",
  danger:
    "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)] border-transparent",
};

interface StatusPillProps {
  children: ReactNode;
  tone?: StatusTone;
  className?: string;
}

export function StatusPill({
  children,
  tone = "neutral",
  className = "",
}: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium hp-tabular whitespace-nowrap ${TONE_CLASS_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "brand" | "solid" | "outline";
  children: ReactNode;
}

export function PrimaryButton({
  variant = "brand",
  className = "",
  children,
  ...props
}: PrimaryButtonProps) {
  const variantClass =
    variant === "brand"
      ? "hp-cta-brand"
      : variant === "solid"
        ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] hover:opacity-90"
        : "bg-[var(--hp-surface)] border border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]";

  return (
    <button
      {...props}
      className={`h-11 px-4 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-2 transition disabled:opacity-45 disabled:pointer-events-none ${variantClass} ${className}`}
    >
      {children}
    </button>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold tracking-tight text-[var(--hp-text)]">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[12px] text-[var(--hp-text-3)] mt-0.5">{subtitle}</p>
        )}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

interface MetricTileProps {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "brand" | "warn" | "danger" | "success";
}

const METRIC_VALUE_TONE: Record<NonNullable<MetricTileProps["tone"]>, string> = {
  default: "text-[var(--hp-text)]",
  brand: "text-[var(--hp-brand)]",
  warn: "text-[var(--hp-warn)]",
  danger: "text-[var(--hp-danger)]",
  success: "text-[var(--hp-success)]",
};

export function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: MetricTileProps) {
  return (
    <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-3 flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-medium text-[var(--hp-text-3)] truncate">
          {label}
        </span>
        {Icon && (
          <Icon className="w-3.5 h-3.5 stroke-[1.75] text-[var(--hp-text-3)] shrink-0" />
        )}
      </div>
      <div
        className={`text-[18px] font-bold tracking-tight hp-tabular leading-tight ${METRIC_VALUE_TONE[tone]}`}
      >
        {value}
      </div>
      {hint && (
        <span className="text-[10.5px] text-[var(--hp-text-3)] truncate hp-tabular">
          {hint}
        </span>
      )}
    </div>
  );
}
