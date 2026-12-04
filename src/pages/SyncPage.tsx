import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  FileSpreadsheet,
  History,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLottery } from '../contexts/LotteryContext';
import {
  formatBallNumber,
  formatCurrencyBRL,
  formatDateBR,
  validateNumbers,
} from '../domain/lotteries';
import {
  parseBrazilianCurrency,
  parseManualNumbersText,
  type ExcelParseReport,
} from '../domain/caixaExcelParser';
import { readCaixaSpreadsheet } from '../services/excelReader';
import {
  fetchRecentDraws,
  fetchSyncLogs,
  importDrawsInBatches,
  triggerCaixaApiSync,
  type BatchImportProgress,
  type BatchImportResult,
} from '../services/syncService';
import type { LoteriasDraw, LoteriasSyncLog } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { NumberBall } from '../components/ui/NumberBall';
import { LotteryGrid } from '../components/ui/LotteryGrid';

export function SyncPage() {
  const { isAdmin } = useAuth();
  const { lottery, config } = useLottery();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseReport, setParseReport] = useState<ExcelParseReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<BatchImportProgress | null>(null);
  const [importResult, setImportResult] = useState<BatchImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [manualContest, setManualContest] = useState('');
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualAccumulated, setManualAccumulated] = useState(false);
  const [manualEstimate, setManualEstimate] = useState('');
  const [manualNumbers, setManualNumbers] = useState<number[]>([]);
  const [manualQuickText, setManualQuickText] = useState('');
  const [savingManual, setSavingManual] = useState(false);
  const [manualMessage, setManualMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [syncingApi, setSyncingApi] = useState(false);
  const [apiSyncFeedback, setApiSyncFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const [syncLogs, setSyncLogs] = useState<LoteriasSyncLog[]>([]);
  const [recentDraws, setRecentDraws] = useState<LoteriasDraw[]>([]);
  const [loadingTables, setLoadingTables] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoadingTables(true);
    try {
      const [logs, draws] = await Promise.all([
        fetchSyncLogs(lottery, 10),
        fetchRecentDraws(lottery, 8),
      ]);
      setSyncLogs(logs);
      setRecentDraws(draws);
      if (draws[0] && !manualContest) {
        setManualContest(String(draws[0].contest_number + 1));
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingTables(false);
    }
  }, [lottery]);

  useEffect(() => {
    setSelectedFileName(null);
    setParseReport(null);
    setImportResult(null);
    setImportError(null);
    setImportProgress(null);
    setManualNumbers([]);
    setManualQuickText('');
    setManualContest('');
    setManualMessage(null);
    setApiSyncFeedback(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    void loadHistory();
  }, [lottery, loadHistory]);

  const handleTriggerApiSync = async () => {
    setSyncingApi(true);
    setApiSyncFeedback(null);
    try {
      const res = await triggerCaixaApiSync(lottery);
      if (res.status === 'error') {
        setApiSyncFeedback({
          type: 'error',
          text: `API Caixa retornou erro: ${res.error ?? 'bloqueio temporário'}. Use o Upload de Excel ou Cadastro Rápido.`,
        });
      } else if (res.status === 'source_outdated') {
        setApiSyncFeedback({
          type: 'error',
          text: `A Caixa bloqueou a nuvem do Supabase e o espelho alternativo está atrasado no concurso #${res.remote_latest ?? '?'} (seu banco já tem #${res.latest_contest ?? '?'}). Rode "npm run sync" no PC ou use o Cadastro Rápido abaixo.`,
        });
      } else if (res.status === 'up_to_date') {
        setApiSyncFeedback({
          type: 'info',
          text: `Base já está atualizada até o concurso #${res.latest_contest ?? ''} da ${config.name}.`,
        });
      } else {
        setApiSyncFeedback({
          type: 'success',
          text: `Sincronizado! +${res.inserted ?? 0} novo(s) concurso(s) até #${res.latest_contest ?? ''}${
            res.games_checked ? ` • ${res.games_checked} jogo(s) conferido(s).` : '.'
          }`,
        });
      }
      await loadHistory();
    } catch (err) {
      setApiSyncFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao chamar Edge Function sync-caixa.',
      });
    } finally {
      setSyncingApi(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFileName(file.name);
    setParsing(true);
    setParseReport(null);
    setImportResult(null);
    setImportError(null);

    try {
      const report = await readCaixaSpreadsheet(file, lottery);
      setParseReport(report);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Falha ao ler a planilha.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!parseReport || parseReport.draws.length === 0) return;

    setImporting(true);
    setImportError(null);
    setImportResult(null);

    try {
      const res = await importDrawsInBatches(
        lottery,
        'excel',
        parseReport.draws,
        (progress) => setImportProgress(progress)
      );
      setImportResult(res);
      await loadHistory();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erro durante a importação.');
    } finally {
      setImporting(false);
    }
  };

  const handleToggleManualNumber = (num: number) => {
    setManualMessage(null);
    setManualNumbers((prev) => {
      if (prev.includes(num)) {
        const next = prev.filter((n) => n !== num);
        setManualQuickText(next.map(formatBallNumber).join(' '));
        return next;
      }
      if (prev.length >= config.drawSize) return prev;
      const next = [...prev, num].sort((a, b) => a - b);
      setManualQuickText(next.map(formatBallNumber).join(' '));
      return next;
    });
  };

  const handleQuickTextChange = (text: string) => {
    setManualQuickText(text);
    setManualMessage(null);
    const parsed = parseManualNumbersText(text);
    const uniqueValid = Array.from(
      new Set(parsed.filter((n) => n >= config.minNumber && n <= config.maxNumber))
    )
      .slice(0, config.drawSize)
      .sort((a, b) => a - b);
    setManualNumbers(uniqueValid);
  };

  const handleSaveManual = async (e: FormEvent) => {
    e.preventDefault();
    setManualMessage(null);

    const contestNum = Number.parseInt(manualContest, 10);
    if (!Number.isInteger(contestNum) || contestNum <= 0) {
      setManualMessage({ type: 'error', text: 'Informe um número de concurso válido.' });
      return;
    }

    const validation = validateNumbers(lottery, manualNumbers, true);
    if (!validation.valid) {
      setManualMessage({ type: 'error', text: validation.error ?? 'Dezenas inválidas.' });
      return;
    }

    setSavingManual(true);
    try {
      const res = await importDrawsInBatches(lottery, 'manual', [
        {
          contest_number: contestNum,
          draw_date: manualDate,
          numbers: validation.normalized,
          accumulated: manualAccumulated,
          prizes: [],
          estimated_next_prize: parseBrazilianCurrency(manualEstimate),
        },
      ]);

      setManualMessage({
        type: 'success',
        text: `Concurso #${contestNum} salvo (${res.inserted > 0 ? 'inserido' : 'atualizado'}).`,
      });
      setManualContest(String(contestNum + 1));
      setManualNumbers([]);
      setManualQuickText('');
      setManualEstimate('');
      await loadHistory();
    } catch (err) {
      setManualMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar concurso manual.',
      });
    } finally {
      setSavingManual(false);
    }
  };

  const progressPct =
    importProgress && importProgress.totalDraws > 0
      ? Math.round((importProgress.processedDraws / importProgress.totalDraws) * 100)
      : 0;

  return (
    <div>
      <PageHeader
        title="Importação & Sync"
        subtitle={`Importe o histórico da ${config.name} via Excel oficial, API da Caixa ou cadastro manual.`}
        badgeText={
          recentDraws[0]
            ? `Último: #${recentDraws[0].contest_number} • ${formatDateBR(recentDraws[0].draw_date)}`
            : 'Nenhum concurso na base'
        }
        action={
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <button
                type="button"
                disabled={syncingApi}
                onClick={() => void handleTriggerApiSync()}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#34C759] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all active:scale-95 disabled:opacity-50"
              >
                <CloudDownload className={`h-4 w-4 ${syncingApi ? 'animate-bounce' : ''}`} />
                {syncingApi ? 'Sincronizando...' : 'Sync API Caixa'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="ios-card inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-ios-label active:scale-95"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingTables ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        }
      />

      {apiSyncFeedback && (
        <div
          className={`mb-5 rounded-2xl border px-4 py-3 text-xs ${
            apiSyncFeedback.type === 'success'
              ? 'border-[#34C759]/35 bg-[#34C759]/10 text-[#1E8E3E] dark:text-[#30D158]'
              : apiSyncFeedback.type === 'info'
                ? 'border-[#007AFF]/35 bg-[#007AFF]/10 text-[#0062CC] dark:text-[#64D2FF]'
                : 'border-[#FF3B30]/35 bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF6961]'
          }`}
        >
          {apiSyncFeedback.text}
        </div>
      )}

      {!isAdmin && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[#FF9500]/35 bg-[#FF9500]/10 p-4 text-xs text-[#9A5200] dark:text-[#FF9F0A]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <strong>Modo Somente Leitura:</strong> apenas contas <code>admin</code> podem importar
            ou editar concursos oficiais.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Upload Excel */}
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#30D158]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Planilha Oficial da Caixa (.xlsx)
              </h2>
              <p className="text-xs text-ios-secondary">
                Carga incremental via UPSERT — nunca duplica concursos.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={!isAdmin || importing}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              id="caixa-excel-input"
            />
            <label
              htmlFor="caixa-excel-input"
              className={`ios-subcard flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                !isAdmin || importing
                  ? 'cursor-not-allowed opacity-60'
                  : 'cursor-pointer hover:border-[#007AFF] active:scale-[0.99]'
              }`}
            >
              <Upload className="h-7 w-7 text-[#007AFF] dark:text-[#0A84FF]" />
              <span className="mt-2 text-sm font-semibold text-ios-label">
                {selectedFileName ?? `Toque para escolher a planilha da ${config.name}`}
              </span>
              <span className="mt-1 text-xs text-ios-tertiary">
                .xlsx, .xls ou .csv (até 20 MB) • Leitura 100% local
              </span>
            </label>
          </div>

          {parsing && (
            <div className="ios-subcard mt-4 rounded-xl p-4 text-xs text-ios-secondary">
              Lendo e validando colunas oficiais da {config.name}...
            </div>
          )}

          {parseReport?.error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 text-xs text-[#D70015] dark:text-[#FF6961]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{parseReport.error}</span>
            </div>
          )}

          {parseReport && !parseReport.error && (
            <div className="ios-subcard mt-5 space-y-4 rounded-2xl p-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-ios-tertiary">Válidos</div>
                  <div className="font-mono-num text-lg font-bold text-[#1E8E3E] dark:text-[#30D158]">
                    {parseReport.draws.length.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ios-tertiary">Faixa</div>
                  <div className="font-mono-num text-sm font-semibold text-ios-label">
                    #{parseReport.firstContest}→#{parseReport.lastContest}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ios-tertiary">Bolas</div>
                  <div className="font-mono-num text-sm font-semibold text-ios-label">
                    {parseReport.detectedColumns}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ios-tertiary">Ignoradas</div>
                  <div className="font-mono-num text-sm font-semibold text-[#C96B00] dark:text-[#FF9F0A]">
                    {parseReport.skippedRows.length}
                  </div>
                </div>
              </div>

              {parseReport.draws.length > 0 && (
                <div className="ios-divider border-t pt-3">
                  <div className="mb-2 text-[11px] font-medium text-ios-secondary">
                    Mais recente na planilha (#{parseReport.lastContest}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {parseReport.draws[parseReport.draws.length - 1]?.numbers.map((n) => (
                      <NumberBall
                        key={n}
                        value={n}
                        lottery={lottery}
                        variant="selected"
                        size="sm"
                      />
                    ))}
                  </div>
                </div>
              )}

              {importing && importProgress && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-ios-secondary">
                    <span>
                      Lote {importProgress.currentBatch}/{importProgress.totalBatches}
                    </span>
                    <span className="font-mono-num">
                      {importProgress.processedDraws.toLocaleString('pt-BR')} /{' '}
                      {importProgress.totalDraws.toLocaleString('pt-BR')} ({progressPct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#34C759] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!isAdmin || importing || parseReport.draws.length === 0}
                onClick={() => void handleConfirmImport()}
                className="min-h-[46px] w-full cursor-pointer rounded-2xl bg-[#34C759] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {importing
                  ? 'Importando para o Supabase...'
                  : `Importar ${parseReport.draws.length.toLocaleString('pt-BR')} concursos`}
              </button>
            </div>
          )}

          {importError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 text-xs text-[#D70015] dark:text-[#FF6961]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          {importResult && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#34C759]/35 bg-[#34C759]/10 p-4 text-xs text-[#1E8E3E] dark:text-[#30D158]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>Concluído!</strong>{' '}
                <span className="font-mono-num">
                  +{importResult.inserted.toLocaleString('pt-BR')} novos •{' '}
                  {importResult.updated.toLocaleString('pt-BR')} atualizados
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Cadastro Manual */}
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/15 text-[#007AFF] dark:text-[#0A84FF]">
              <PlusCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Cadastro Rápido (Plano C)
              </h2>
              <p className="text-xs text-ios-secondary">
                Adicione ou corrija 1 concurso em segundos.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveManual(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-ios-secondary">
                  Concurso #
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  disabled={!isAdmin || savingManual}
                  value={manualContest}
                  onChange={(e) => setManualContest(e.target.value)}
                  placeholder="Ex: 3094"
                  className="ios-input min-h-[42px] w-full rounded-xl px-3 py-2 font-mono-num text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ios-secondary">Data</label>
                <input
                  type="date"
                  required
                  disabled={!isAdmin || savingManual}
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="ios-input min-h-[42px] w-full rounded-xl px-3 py-2 font-mono-num text-base sm:text-sm"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-ios-secondary">
                  Colar ou digitar dezenas
                </label>
                <span className="font-mono-num text-xs text-ios-tertiary">
                  {manualNumbers.length}/{config.drawSize}
                </span>
              </div>
              <input
                type="text"
                disabled={!isAdmin || savingManual}
                value={manualQuickText}
                onChange={(e) => handleQuickTextChange(e.target.value)}
                placeholder="Ex: 04 06 13 21 26 28"
                className="ios-input min-h-[42px] w-full rounded-xl px-3 py-2 font-mono-num text-base sm:text-xs"
              />
            </div>

            <div className="ios-subcard rounded-2xl p-3">
              <LotteryGrid
                lottery={lottery}
                selectedNumbers={manualNumbers}
                onToggleNumber={handleToggleManualNumber}
                disabled={!isAdmin || savingManual}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="ios-subcard flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs text-ios-label">
                <input
                  type="checkbox"
                  disabled={!isAdmin || savingManual}
                  checked={manualAccumulated}
                  onChange={(e) => setManualAccumulated(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#34C759]"
                />
                <span>Acumulou?</span>
              </label>

              <input
                type="text"
                disabled={!isAdmin || savingManual}
                value={manualEstimate}
                onChange={(e) => setManualEstimate(e.target.value)}
                placeholder="Estimativa próx. (opcional)"
                className="ios-input min-h-[42px] w-full rounded-xl px-3 py-2 font-mono-num text-base sm:text-xs"
              />
            </div>

            {manualMessage && (
              <div
                className={`rounded-xl border px-3 py-2.5 text-xs ${
                  manualMessage.type === 'success'
                    ? 'border-[#34C759]/35 bg-[#34C759]/10 text-[#1E8E3E] dark:text-[#30D158]'
                    : 'border-[#FF3B30]/35 bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF6961]'
                }`}
              >
                {manualMessage.text}
              </div>
            )}

            <button
              type="submit"
              disabled={!isAdmin || savingManual || manualNumbers.length !== config.drawSize}
              className="min-h-[46px] w-full cursor-pointer rounded-2xl bg-[#007AFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 dark:bg-[#0A84FF]"
            >
              {savingManual ? 'Salvando...' : 'Salvar Concurso Manual'}
            </button>
          </form>
        </section>
      </div>

      {/* Últimos Concursos & Auditoria */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-base font-bold tracking-tight text-ios-label">
            Últimos Concursos Salvos
          </h2>
          <div className="ios-scroll mt-4 overflow-x-auto">
            {recentDraws.length === 0 ? (
              <div className="ios-subcard rounded-2xl p-6 text-center text-xs text-ios-secondary">
                Nenhum concurso encontrado para {config.name}.
              </div>
            ) : (
              <table className="w-full min-w-[480px] text-left text-xs">
                <thead>
                  <tr className="ios-divider border-b text-[11px] font-semibold uppercase tracking-wide text-ios-tertiary">
                    <th className="py-2.5 pr-3">Concurso</th>
                    <th className="py-2.5 pr-3">Data</th>
                    <th className="py-2.5 pr-3">Dezenas</th>
                    <th className="py-2.5 text-right">Estimativa</th>
                  </tr>
                </thead>
                <tbody className="ios-divider divide-y">
                  {recentDraws.map((draw) => (
                    <tr key={draw.id}>
                      <td className="py-3 pr-3 font-mono-num font-bold text-ios-label">
                        #{draw.contest_number}
                      </td>
                      <td className="py-3 pr-3 font-mono-num text-ios-secondary">
                        {formatDateBR(draw.draw_date)}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {draw.numbers.map((n) => (
                            <span
                              key={n}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.06] font-mono-num text-[11px] font-semibold text-ios-label dark:bg-white/[0.1]"
                            >
                              {formatBallNumber(n)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 text-right font-mono-num font-semibold text-[#1E8E3E] dark:text-[#30D158]">
                        {formatCurrencyBRL(draw.estimated_next_prize)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-ios-secondary" />
            <h2 className="text-base font-bold tracking-tight text-ios-label">
              Auditoria de Sync
            </h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {syncLogs.length === 0 ? (
              <div className="ios-subcard rounded-2xl p-6 text-center text-xs text-ios-secondary">
                Nenhuma sincronização registrada.
              </div>
            ) : (
              syncLogs.map((log) => (
                <div key={log.id} className="ios-subcard rounded-2xl p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ios-label">
                      {log.source === 'excel'
                        ? 'Excel Caixa'
                        : log.source === 'caixa_api'
                          ? 'API Caixa'
                          : 'Manual'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        log.status === 'success'
                          ? 'bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#30D158]'
                          : 'bg-[#FF3B30]/15 text-[#D70015] dark:text-[#FF6961]'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px] text-ios-secondary">
                    <span>
                      +{log.inserted_count} novos • {log.updated_count} atualiz.
                    </span>
                    <span>
                      {log.latest_contest ? `#${log.latest_contest}` : ''} •{' '}
                      {new Date(log.created_at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
