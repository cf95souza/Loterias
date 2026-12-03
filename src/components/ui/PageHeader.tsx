import type { ReactNode } from 'react';
import { useLottery } from '../../contexts/LotteryContext';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, badgeText, action }: PageHeaderProps) {
  const { config } = useLottery();

  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-ios-label sm:text-3xl">
            {title}
          </h1>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${config.badgeClasses}`}
          >
            {config.name}
          </span>
        </div>
        <p className="mt-1 text-sm text-ios-secondary">{subtitle}</p>
        {badgeText && (
          <div className="mt-2 inline-flex items-center rounded-full bg-black/[0.05] px-2.5 py-0.5 font-mono-num text-[11px] font-medium text-ios-secondary dark:bg-white/[0.09]">
            {badgeText}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
