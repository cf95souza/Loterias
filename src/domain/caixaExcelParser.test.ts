import { describe, expect, it } from 'vitest';
import {
  parseBrazilianCurrency,
  parseCaixaRows,
  parseDrawDate,
  parseManualNumbersText,
} from './caixaExcelParser';

describe('domain/caixaExcelParser', () => {
  it('converte datas em formato brasileiro, ISO e serial do Excel', () => {
    expect(parseDrawDate('12/08/2023')).toBe('2023-08-12');
    expect(parseDrawDate('2026-12-03')).toBe('2026-12-03');
    // 45150 em serial Excel corresponde a 2023-08-12
    expect(parseDrawDate(45150)).toBe('2023-08-12');
    expect(parseDrawDate('data-invalida')).toBeNull();
  });

  it('converte moeda em formato brasileiro', () => {
    expect(parseBrazilianCurrency('R$ 29.058.128,28')).toBe(29058128.28);
    expect(parseBrazilianCurrency('R$ 0,00')).toBe(0);
    expect(parseBrazilianCurrency(3500000)).toBe(3500000);
  });

  it('interpreta planilha oficial da Mega-Sena com faixas e acumulado', () => {
    const rows = [
      [
        'Concurso',
        'Data do Sorteio',
        'Bola1',
        'Bola2',
        'Bola3',
        'Bola4',
        'Bola5',
        'Bola6',
        'Ganhadores 6 acertos',
        'Rateio 6 acertos',
        'Ganhadores 5 acertos',
        'Rateio 5 acertos',
        'Ganhadores 4 acertos',
        'Rateio 4 acertos',
        'Estimativa prêmio',
      ],
      [
        2620,
        '12/08/2023',
        26,
        21,
        13,
        4,
        6,
        28,
        4,
        'R$ 29.058.128,28',
        404,
        'R$ 23.042,04',
        21667,
        'R$ 613,76',
        'R$ 3.500.000,00',
      ],
      [
        2621,
        '16/08/2023',
        55,
        10,
        42,
        1,
        33,
        19,
        0,
        'R$ 0,00',
        25,
        'R$ 40.000,00',
        1800,
        'R$ 950,00',
        'R$ 8.000.000,00',
      ],
    ];

    const report = parseCaixaRows(rows, 'megasena');
    expect(report.error).toBeUndefined();
    expect(report.draws).toHaveLength(2);
    expect(report.firstContest).toBe(2620);
    expect(report.lastContest).toBe(2621);

    expect(report.draws[0]?.numbers).toEqual([4, 6, 13, 21, 26, 28]);
    expect(report.draws[0]?.numbers_draw_order).toEqual([26, 21, 13, 4, 6, 28]);
    expect(report.draws[0]?.accumulated).toBe(false);
    expect(report.draws[0]?.prizes[0]?.valorPremio).toBe(29058128.28);

    expect(report.draws[1]?.accumulated).toBe(true);
    expect(report.draws[1]?.estimated_next_prize).toBe(8000000);
  });

  it('interpreta planilha oficial da Lotofácil (15 bolas) e bloqueia troca acidental com Mega-Sena', () => {
    const header = [
      'Concurso',
      'Data Sorteio',
      ...Array.from({ length: 15 }, (_, i) => `Bola${i + 1}`),
      'Ganhadores 15 acertos',
      'Rateio 15 acertos',
    ];
    const row = [
      3000,
      '10/01/2024',
      25, 2, 19, 1, 14, 7, 22, 11, 5, 18, 9, 3, 24, 15, 6,
      2,
      'R$ 850.000,50',
    ];

    const lotoReport = parseCaixaRows([header, row], 'lotofacil');
    expect(lotoReport.error).toBeUndefined();
    expect(lotoReport.draws).toHaveLength(1);
    expect(lotoReport.draws[0]?.numbers).toEqual([
      1, 2, 3, 5, 6, 7, 9, 11, 14, 15, 18, 19, 22, 24, 25,
    ]);

    // Tentar subir a planilha da Lotofácil com Mega-Sena selecionada deve falhar
    const wrongLotteryReport = parseCaixaRows([header, row], 'megasena');
    expect(wrongLotteryReport.error).toBeDefined();
    expect(wrongLotteryReport.draws).toHaveLength(0);
  });

  it('extrai dezenas de texto colado no cadastro manual', () => {
    expect(parseManualNumbersText('04 - 06 - 13 - 21 - 26 - 28')).toEqual([4, 6, 13, 21, 26, 28]);
    expect(parseManualNumbersText('01,02,03,05,08,13')).toEqual([1, 2, 3, 5, 8, 13]);
  });
});
