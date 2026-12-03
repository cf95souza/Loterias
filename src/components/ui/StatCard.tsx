import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  accent?: 'default' | 'success' | 'warning' | 'danger';
}

const ACCENT_CLASSES = {
  default: 'text-ios-label',
  success: 'text-[#1E8E3E] dark:text-[#30D158]',
  warning: 'text-[#C96B00] dark:text-[#FF9F0A]',
  danger: 'text-[#D70015] dark:text-[#FF453A]',
};

export function StatCard({
  label,
  value,
  subtitle,
  icon,
  accent = 'default',
}: StatCardProps) {
  return (
    <div className="ios-card rounded-2xl p-4 sm:p-5 transition-transform duration-150">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ios-secondary">
          {label}
        </span>
        {icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-ios-secondary dark:bg-white/[0.08]">
            {icon}
          </span>
        )}
      </div>
      <div
        className={`mt-2 text-xl font-bold tracking-tight font-mono-num sm:text-2xl ${ACCENT_CLASSES[accent]}`}
      >
        {value}
      </div>
      {subtitle && (
        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-ios-tertiary">
          {subtitle}
        </p>
      )}
    </div>
  );
}
