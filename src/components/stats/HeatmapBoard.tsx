import { formatBallNumber, type LotteryType } from '../../domain/lotteries';
import { normalizeHeatMap, type NumberStatRow } from '../../domain/stats';
import { useTheme } from '../../contexts/ThemeContext';

export type HeatmapMetric = 'frequency' | 'delay';

interface HeatmapBoardProps {
  lottery: LotteryType;
  stats: NumberStatRow[];
  metric: HeatmapMetric;
  selectedNumber: number | null;
  onSelectNumber: (n: number | null) => void;
}

function getHeatBackground(
  lottery: LotteryType,
  metric: HeatmapMetric,
  intensity: number,
  isDark: boolean
): string {
  const alpha = isDark ? 0.14 + intensity * 0.66 : 0.12 + intensity * 0.72;
  if (metric === 'delay') {
    return `rgba(255, 149, 0, ${alpha.toFixed(2)})`;
  }
  if (lottery === 'megasena') {
    return `rgba(52, 199, 89, ${alpha.toFixed(2)})`;
  }
  return `rgba(175, 82, 222, ${alpha.toFixed(2)})`;
}

export function HeatmapBoard({
  lottery,
  stats,
  metric,
  selectedNumber,
  onSelectNumber,
}: HeatmapBoardProps) {
  const { isDark } = useTheme();
  const heatMap = normalizeHeatMap(stats, metric);
  const gridClass = lottery === 'megasena' ? 'grid-cols-6 sm:grid-cols-10' : 'grid-cols-5';

  return (
    <div className="space-y-3">
      <div className={`grid gap-1.5 sm:gap-2 ${gridClass}`}>
        {stats.map((row) => {
          const intensity = heatMap.get(row.number_val) ?? 0.5;
          const isSelected = selectedNumber === row.number_val;
          const useLightText = isDark || intensity >= 0.52;

          return (
            <button
              key={row.number_val}
              type="button"
              onClick={() => onSelectNumber(isSelected ? null : row.number_val)}
              style={{ backgroundColor: getHeatBackground(lottery, metric, intensity, isDark) }}
              title={`Dezena ${formatBallNumber(row.number_val)} • ${row.frequency}x (${row.frequency_pct}%) • Atraso: ${row.current_delay}`}
              className={`flex min-h-[50px] cursor-pointer flex-col items-center justify-center rounded-xl border p-1 transition-all duration-150 active:scale-95 sm:min-h-[54px] ${
                isSelected
                  ? 'border-[#007AFF] ring-2 ring-[#007AFF]/50 dark:border-white dark:ring-white/40'
                  : 'border-black/[0.06] dark:border-white/[0.08]'
              }`}
            >
              <span
                className={`font-mono-num text-sm font-bold ${
                  useLightText ? 'text-white' : 'text-[#1C1C1E]'
                }`}
              >
                {formatBallNumber(row.number_val)}
              </span>
              <span
                className={`font-mono-num text-[10px] font-medium ${
                  useLightText ? 'text-white/90' : 'text-[#3A3A3C]'
                }`}
              >
                {metric === 'frequency' ? `${row.frequency}x` : `${row.current_delay}c`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ios-secondary">
        <span>Toque em qualquer dezena para ver detalhes e filtrar o histórico.</span>
        <div className="flex items-center gap-1.5">
          <span>Menor</span>
          {[0.1, 0.35, 0.6, 0.85, 1].map((lvl) => (
            <span
              key={lvl}
              className="h-3 w-4 rounded-xs border border-black/10 dark:border-white/10"
              style={{ backgroundColor: getHeatBackground(lottery, metric, lvl, isDark) }}
            />
          ))}
          <span>Maior</span>
        </div>
      </div>
    </div>
  );
}
