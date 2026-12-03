import type { WorkSheet } from 'xlsx';
import type { LotteryType } from '../domain/lotteries';
import { parseCaixaRows, type ExcelParseReport } from '../domain/caixaExcelParser';

const ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.csv'];
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export function validateSpreadsheetFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    return `Formato inválido. Envie uma planilha ${ALLOWED_EXTENSIONS.join(', ')}.`;
  }
  if (file.size === 0) {
    return 'O arquivo selecionado está vazio.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Arquivo excede o limite de segurança de 20 MB.';
  }
  return null;
}

/**
 * Planilhas oficiais geradas pela Caixa frequentemente vêm com o metadado
 * `<dimension ref="A1:T1"/>` incorreto (apenas a linha 1), mesmo contendo
 * dezenas de milhares de células reais. Esta função recalcula `!ref` a partir
 * de todas as células efetivamente presentes na aba.
 */
function repairSheetRange(
  sheet: WorkSheet,
  utils: typeof import('xlsx').utils
): void {
  let minR = Number.POSITIVE_INFINITY;
  let minC = Number.POSITIVE_INFINITY;
  let maxR = -1;
  let maxC = -1;

  for (const key of Object.keys(sheet)) {
    if (key.startsWith('!')) continue;
    const cell = utils.decode_cell(key);
    if (cell.r < minR) minR = cell.r;
    if (cell.c < minC) minC = cell.c;
    if (cell.r > maxR) maxR = cell.r;
    if (cell.c > maxC) maxC = cell.c;
  }

  if (maxR >= 0 && maxC >= 0) {
    sheet['!ref'] = utils.encode_range({
      s: { r: minR, c: minC },
      e: { r: maxR, c: maxC },
    });
  }
}

export async function readCaixaSpreadsheet(
  file: File,
  lottery: LotteryType
): Promise<ExcelParseReport> {
  const fileError = validateSpreadsheetFile(file);
  if (fileError) {
    return {
      lottery,
      draws: [],
      skippedRows: [],
      firstContest: null,
      lastContest: null,
      detectedColumns: 0,
      error: fileError,
    };
  }

  // Lazy-load da biblioteca xlsx sob demanda para manter o bundle inicial leve
  const XLSX = await import('xlsx');

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    raw: true,
  });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      lottery,
      draws: [],
      skippedRows: [],
      firstContest: null,
      lastContest: null,
      detectedColumns: 0,
      error: 'A planilha não contém abas válidas.',
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    return {
      lottery,
      draws: [],
      skippedRows: [],
      firstContest: null,
      lastContest: null,
      detectedColumns: 0,
      error: 'Não foi possível ler a primeira aba da planilha.',
    };
  }

  repairSheetRange(sheet, XLSX.utils);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  return parseCaixaRows(rows, lottery);
}
