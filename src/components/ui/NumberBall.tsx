import { formatBallNumber, LOTTERIES, type LotteryType } from '../../domain/lotteries';

export type NumberBallVariant =
  | 'default'
  | 'selected'
  | 'hit'
  | 'hot'
  | 'cold'
  | 'fixed'
  | 'excluded';

interface NumberBallProps {
  value: number;
  lottery: LotteryType;
  variant?: NumberBallVariant;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-11 w-11 text-[15px]',
};

export function NumberBall({
  value,
  lottery,
  variant = 'default',
  size = 'md',
  onClick,
}: NumberBallProps) {
  const cfg = LOTTERIES[lottery];

  const variantClasses: Record<NumberBallVariant, string> = {
    default:
      'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white border-black/10 dark:border-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.05)]',
    selected: cfg.ballSelectedClasses,
    hit: 'bg-gradient-to-b from-[#34C759] to-[#248A3D] text-white border-[#34C759]/60 shadow-[0_2px_10px_rgba(52,199,89,0.45)] ring-2 ring-[#34C759]/30',
    hot: 'bg-[#FF9500]/15 text-[#C96B00] dark:text-[#FF9F0A] border-[#FF9500]/40',
    cold: 'bg-[#007AFF]/12 text-[#0062CC] dark:text-[#64D2FF] border-[#007AFF]/35',
    fixed:
      'bg-gradient-to-b from-[#0A84FF] to-[#0066D6] text-white border-[#0A84FF]/60 shadow-[0_2px_8px_rgba(0,122,255,0.35)]',
    excluded:
      'bg-[#FF3B30]/12 text-[#D70015] dark:text-[#FF6961] border-[#FF3B30]/35 line-through opacity-75',
  };

  const base = `inline-flex items-center justify-center rounded-full border font-mono-num font-semibold transition-all duration-150 select-none ${SIZE_CLASSES[size]} ${variantClasses[variant]}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${base} cursor-pointer active:scale-90 hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]`}
      >
        {formatBallNumber(value)}
      </button>
    );
  }

  return <span className={base}>{formatBallNumber(value)}</span>;
}
