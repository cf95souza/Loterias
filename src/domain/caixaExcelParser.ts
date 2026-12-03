import { LOTTERIES, validateNumbers, type LotteryType } from './lotteries';
import type { DrawPrizeTier } from '../types/database';

export interface ParsedDrawInput {
  contest_number: number;
  draw_date: string; // YYYY-MM-DD
  numbers: number[];
  numbers_draw_order?: number[];
  accumulated: boolean;
  prizes: DrawPrizeTier[];
  estimated_next_prize?: number | null;
}

export interface SkippedRowInfo {
  rowNumber: number;
  reason: string;
}

export interface ExcelParseReport {
  lottery: LotteryType;
  draws: ParsedDrawInput[];
  skippedRows: SkippedRowInfo[];
  firstContest: number | null;
  lastContest: number | null;
  detectedColumns: number;
  error?: string;
}

export function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseBrazilianCurrency(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw * 100) / 100;
  }
  const str = String(raw)
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!str) return null;

  // Formato brasileiro: 1.234.567,89 -> 1234567.89
  if (str.includes(',')) {
    const cleaned = str.replace(/\./g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
  }

  const num = Number(str);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

export function parseInteger(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.trunc(raw);
  }
  const cleaned = String(raw).replace(/\./g, '').replace(/\s+/g, '').trim();
  if (!/^-?\d+$/.test(cleaned)) return null;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseDrawDate(raw: unknown): string | null {
  if (raw == null || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0');
    const d = String(raw.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Número serial de data do Excel (epoch 1899-12-30)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const utcMillis = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMillis);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  const text = String(raw).trim();
  // DD/MM/YYYY ou DD-MM-YYYY
  const brMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return null;
}

interface ColumnMapping {
  headerRowIndex: number;
  contestCol: number;
  dateCol: number;
  ballCols: number[];
  estimatedCol: number;
  prizeCols: {
    tier: number;
    label: string;
    winnersCol: number;
    valueCol: number;
  }[];
}

function findBallColumnIndex(headers: string[], ballNumber: number): number {
  const exactTargets = [
    `bola${ballNumber}`,
    `bola ${ballNumber}`,
    `dezena${ballNumber}`,
    `dezena ${ballNumber}`,
    `${ballNumber}a dezena`,
    `${ballNumber} dezena`,
  ];

  for (let i = 0; i < headers.length; i += 1) {
    const h = headers[i] ?? '';
    if (exactTargets.includes(h)) return i;
  }

  // Fallback para "bola 01" etc.
  const padded = String(ballNumber).padStart(2, '0');
  for (let i = 0; i < headers.length; i += 1) {
    const h = headers[i] ?? '';
    if (h === `bola ${padded}` || h === `bola${padded}` || h === `dezena ${padded}`) {
      return i;
    }
  }

  return -1;
}

function detectColumns(rows: unknown[][], lottery: LotteryType): ColumnMapping | null {
  const cfg = LOTTERIES[lottery];
  const scanLimit = Math.min(rows.length, 15);

  for (let r = 0; r < scanLimit; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length < cfg.drawSize + 2) continue;

    const normalized = row.map(normalizeHeader);
    const contestCol = normalized.findIndex((h) => h === 'concurso' || h.startsWith('concurso'));
    const dateCol = normalized.findIndex(
      (h) =>
        h.includes('data do sorteio') ||
        h.includes('data sorteio') ||
        h === 'data'
    );

    if (contestCol === -1 || dateCol === -1) continue;

    const ballCols: number[] = [];
    for (let b = 1; b <= cfg.drawSize; b += 1) {
      const idx = findBallColumnIndex(normalized, b);
      if (idx !== -1) ballCols.push(idx);
    }

    if (ballCols.length !== cfg.drawSize) continue;

    // Proteção contra subir planilha da Lotofácil (15 bolas) quando Mega-Sena (6 bolas) está selecionada
    if (lottery === 'megasena') {
      const hasBall7 = findBallColumnIndex(normalized, 7) !== -1;
      if (hasBall7) {
        return null;
      }
    }

    const estimatedCol = normalized.findIndex(
      (h) => h.includes('estimativa') && (h.includes('premio') || h.includes('proximo'))
    );

    const tiersToScan =
      lottery === 'megasena'
        ? [
            { tier: 1, hits: 6, label: '6 acertos' },
            { tier: 2, hits: 5, label: '5 acertos' },
            { tier: 3, hits: 4, label: '4 acertos' },
          ]
        : [
            { tier: 1, hits: 15, label: '15 acertos' },
            { tier: 2, hits: 14, label: '14 acertos' },
            { tier: 3, hits: 13, label: '13 acertos' },
            { tier: 4, hits: 12, label: '12 acertos' },
            { tier: 5, hits: 11, label: '11 acertos' },
          ];

    const prizeCols = tiersToScan
      .map((t) => {
        const winnersCol = normalized.findIndex(
          (h) => h.includes('ganhadores') && h.includes(`${t.hits} acertos`)
        );
        const valueCol = normalized.findIndex(
          (h) => h.includes('rateio') && h.includes(`${t.hits} acertos`)
        );
        return { tier: t.tier, label: t.label, winnersCol, valueCol };
      })
      .filter((p) => p.winnersCol !== -1 || p.valueCol !== -1);

    return {
      headerRowIndex: r,
      contestCol,
      dateCol,
      ballCols,
      estimatedCol,
      prizeCols,
    };
  }

  return null;
}

export function parseCaixaRows(rows: unknown[][], lottery: LotteryType): ExcelParseReport {
  const cfg = LOTTERIES[lottery];

  if (!Array.isArray(rows) || rows.length < 2) {
    return {
      lottery,
      draws: [],
      skippedRows: [],
      firstContest: null,
      lastContest: null,
      detectedColumns: 0,
      error: 'A planilha está vazia ou não possui linhas de dados.',
    };
  }

  const mapping = detectColumns(rows, lottery);
  if (!mapping) {
    return {
      lottery,
      draws: [],
      skippedRows: [],
      firstContest: null,
      lastContest: null,
      detectedColumns: 0,
      error: `Cabeçalho oficial da ${cfg.name} não reconhecido. Verifique se a planilha corresponde à ${cfg.name} (${cfg.drawSize} dezenas: Bola1..Bola${cfg.drawSize}).`,
    };
  }

  const byContest = new Map<number, ParsedDrawInput>();
  const skippedRows: SkippedRowInfo[] = [];

  for (let r = mapping.headerRowIndex + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row) || row.every((cell) => cell == null || String(cell).trim() === '')) {
      continue;
    }

    const contestNumber = parseInteger(row[mapping.contestCol]);
    if (!contestNumber || contestNumber <= 0) {
      skippedRows.push({
        rowNumber: r + 1,
        reason: 'Número do concurso ausente ou inválido.',
      });
      continue;
    }

    const drawDate = parseDrawDate(row[mapping.dateCol]);
    if (!drawDate) {
      skippedRows.push({
        rowNumber: r + 1,
        reason: `Concurso #${contestNumber}: data do sorteio inválida.`,
      });
      continue;
    }

    const rawBalls: number[] = [];
    let ballMissing = false;
    for (const colIdx of mapping.ballCols) {
      const val = parseInteger(row[colIdx]);
      if (val === null) {
        ballMissing = true;
        break;
      }
      rawBalls.push(val);
    }

    if (ballMissing) {
      skippedRows.push({
        rowNumber: r + 1,
        reason: `Concurso #${contestNumber}: uma ou mais dezenas estão vazias.`,
      });
      continue;
    }

    const validation = validateNumbers(lottery, rawBalls, true);
    if (!validation.valid) {
      skippedRows.push({
        rowNumber: r + 1,
        reason: `Concurso #${contestNumber}: ${validation.error}`,
      });
      continue;
    }

    const prizes: DrawPrizeTier[] = mapping.prizeCols.map((p) => ({
      faixa: p.tier,
      descricao: p.label,
      ganhadores: p.winnersCol !== -1 ? (parseInteger(row[p.winnersCol]) ?? 0) : 0,
      valorPremio: p.valueCol !== -1 ? (parseBrazilianCurrency(row[p.valueCol]) ?? 0) : 0,
    }));

    const topTier = prizes.find((p) => p.faixa === 1);
    const accumulated = topTier ? (topTier.ganhadores ?? 0) === 0 : false;
    const estimatedNext =
      mapping.estimatedCol !== -1 ? parseBrazilianCurrency(row[mapping.estimatedCol]) : null;

    byContest.set(contestNumber, {
      contest_number: contestNumber,
      draw_date: drawDate,
      numbers: validation.normalized,
      numbers_draw_order: rawBalls,
      accumulated,
      prizes,
      estimated_next_prize: estimatedNext,
    });
  }

  const draws = Array.from(byContest.values()).sort(
    (a, b) => a.contest_number - b.contest_number
  );

  return {
    lottery,
    draws,
    skippedRows,
    firstContest: draws[0]?.contest_number ?? null,
    lastContest: draws[draws.length - 1]?.contest_number ?? null,
    detectedColumns: mapping.ballCols.length,
  };
}

/**
 * Faz o parse de dezenas digitadas/coladas em texto livre (ex.: "04 06 13 21 26 28" ou "04, 06, 13-21").
 */
export function parseManualNumbersText(text: string): number[] {
  const matches = text.match(/\d+/g);
  if (!matches) return [];
  return matches.map((m) => Number.parseInt(m, 10)).filter((n) => Number.isFinite(n));
}
