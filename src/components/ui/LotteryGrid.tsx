import { LOTTERIES, type LotteryType } from '../../domain/lotteries';
import { NumberBall, type NumberBallVariant } from './NumberBall';

interface LotteryGridProps {
  lottery: LotteryType;
  selectedNumbers: number[];
  onToggleNumber?: (n: number) => void;
  getVariant?: (n: number) => NumberBallVariant;
  disabled?: boolean;
}

export function LotteryGrid({
  lottery,
  selectedNumbers,
  onToggleNumber,
  getVariant,
  disabled = false,
}: LotteryGridProps) {
  const cfg = LOTTERIES[lottery];
  const selectedSet = new Set(selectedNumbers);
  const allNumbers = Array.from({ length: cfg.maxNumber }, (_, idx) => idx + 1);

  const gridClass =
    lottery === 'megasena'
      ? 'grid-cols-6 sm:grid-cols-10'
      : 'grid-cols-5';

  return (
    <div className={`grid gap-2 ${gridClass}`}>
      {allNumbers.map((num) => {
        const variant: NumberBallVariant = getVariant
          ? getVariant(num)
          : selectedSet.has(num)
            ? 'selected'
            : 'default';

        return (
          <div key={num} className="flex items-center justify-center">
            <NumberBall
              value={num}
              lottery={lottery}
              variant={variant}
              size="md"
              onClick={
                !disabled && onToggleNumber ? () => onToggleNumber(num) : undefined
              }
            />
          </div>
        );
      })}
    </div>
  );
}
