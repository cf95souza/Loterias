import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { LOTTERIES, type LotteryConfig, type LotteryType } from '../domain/lotteries';

interface LotteryContextValue {
  lottery: LotteryType;
  config: LotteryConfig;
  setLottery: (lottery: LotteryType) => void;
}

const LotteryContext = createContext<LotteryContextValue | null>(null);

export function LotteryProvider({ children }: { children: ReactNode }) {
  const [lottery, setLottery] = useState<LotteryType>('megasena');

  const value = useMemo<LotteryContextValue>(
    () => ({
      lottery,
      config: LOTTERIES[lottery],
      setLottery,
    }),
    [lottery]
  );

  return <LotteryContext.Provider value={value}>{children}</LotteryContext.Provider>;
}

export function useLottery(): LotteryContextValue {
  const ctx = useContext(LotteryContext);
  if (!ctx) throw new Error('useLottery deve ser usado dentro de LotteryProvider.');
  return ctx;
}
