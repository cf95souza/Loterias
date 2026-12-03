# Controle de Fases — Loterias Analytics (Mega-Sena & Lotofácil)

> **Status Atual do Projeto:** Fase 6 implementada e validada (Redesign Apple / iOS 18, 100% responsivo para iPhone com Bottom Tab Bar nativa e alternância completa Modo Claro / Escuro / Auto). Aguardando validação visual no celular pelo usuário.
> **Última Atualização:** 03/12/2026

---

## Visão Geral das Fases

| Fase | Nome | Status | Gate / Critério de Saída |
| :--- | :--- | :---: | :--- |
| **Fase 0** | Inicialização, Governança e Modelagem do Banco | `CONCLUÍDA` | Skills criadas, `fase.md`, `documentacao.md` e `database.md` prontos e homologados. |
| **Fase 1** | Provisionamento Supabase & Base do App React | `CONCLUÍDA` | SQL aplicado no Supabase, `.env` configurado, Auth (login/cadastro) e AppShell responsivos homologados. |
| **Fase 2** | Ingestão de Dados Históricos (Excel + Cadastro Manual) | `CONCLUÍDA` | Upload das planilhas `.xlsx` oficiais da Mega-Sena e Lotofácil populando `loterias_draws` via `UPSERT` com log em `loterias_sync_logs`. |
| **Fase 3** | Painel Estatístico & Análise de Padrões | `CONCLUÍDA` | Dashboard com frequência, atrasos, mapa de calor do volante, pares/ímpares, soma, primos, Fibonacci e repetidas do concurso anterior. |
| **Fase 4** | Gerador de Jogos, Backtesting & Conferidor Automático | `CONCLUÍDA` | Gerador com filtros, simulador de backtesting (estratégia vs. aleatório com ROI real), salvamento de jogos e conferência automática. |
| **Fase 5** | Automação Diária (Edge Function + `pg_cron`) & Release | `CONCLUÍDA` | Edge Function `sync-caixa` pronta, RPC global adicionada, code-splitting aplicado, auditoria de segurança e maturidade concluídas. |
| **Fase 6** | Redesign Apple / iOS (iPhone-First + Claro/Escuro) | `EM HOMOLOGAÇÃO` | Visual Apple/iOS 18 com Bottom Tab Bar nativa, safe-areas iPhone, glassmorphism e alternância completa Modo Claro / Modo Escuro em todas as telas e gráficos. |

---

## Detalhamento por Fase

### Fase 0 — Inicialização, Governança e Modelagem do Banco (`CONCLUÍDA`)
- [x] Criação do pipeline de skills obrigatórias em `skills/` (`ui-design-system`, `dashboard-layout`, `responsive-design`, `security-gate`, `code-maturity-assessor`).
- [x] Definição do escopo, arquitetura e decisões técnicas em `documentacao.md`.
- [x] Modelagem completa do banco de dados PostgreSQL/Supabase com namespace isolado `loterias_*`, RLS, triggers de integridade e RPCs analíticas em `database.md`.
- [x] Definição do roadmap e gates em `fase.md`.

### Fase 1 — Provisionamento Supabase & Base do App React (`CONCLUÍDA`)
- [x] Isolamento do schema em `database.md` com prefixo `loterias_*` (compatível com projetos Supabase compartilhados) e função `loterias_ensure_profile()`.
- [x] Inicialização do projeto React + Vite + TypeScript (`strict`) + Tailwind CSS v4 + Vitest.
- [x] Configuração segura de `.env` (somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`), `.env.example` e `.gitignore`.
- [x] Implementação da camada de domínio (`src/domain/lotteries.ts`) com 6 testes unitários passando (`npm test`).
- [x] Implementação de autenticação (`LoginPage`, `AuthContext`), seletor global Mega-Sena/Lotofácil (`LotteryContext`), Design System (`NumberBall`, `StatCard`, `PageHeader`), `AppShell` responsivo e `OverviewPage`.
- [x] Validação `tsc -b && vite build` concluída sem erros.
- [x] Homologado pelo usuário (SQL executado com sucesso e login validado).

### Fase 2 — Ingestão de Dados Históricos (`CONCLUÍDA`)
- [x] Parser puro de planilhas oficiais da Caixa (`src/domain/caixaExcelParser.ts`) com 5 testes unitários cobrindo Mega-Sena, Lotofácil, datas BR/ISO/serial Excel, moeda BRL e bloqueio de modalidade trocada.
- [x] Leitor seguro de planilhas `.xlsx`/`.xls`/`.csv` no navegador (`src/services/excelReader.ts`) com validação de extensão, limite de 20 MB e correção `repairSheetRange` para o `!ref` truncado das planilhas da Caixa.
- [x] Envio incremental em lotes de 400 concursos (`src/services/syncService.ts`) para `loterias_upsert_draws_batch` com barra de progresso.
- [x] Volante interativo reutilizável (`src/components/ui/LotteryGrid.tsx`) e formulário rápido de cadastro manual de 1 concurso (Plano C).
- [x] Tela `SyncPage` exibindo prévia antes da importação, últimos concursos gravados e auditoria `loterias_sync_logs`.
- [x] Homologado pelo usuário (importação da planilha oficial concluída com sucesso).

### Fase 3 — Painel Estatístico & Análise de Padrões (`CONCLUÍDA`)
- [x] Integração das RPCs `loterias_get_number_stats` e `loterias_get_draw_patterns` (`src/services/statsService.ts`) com seletor de janela (`Todos`, `500`, `300`, `100`, `50`).
- [x] Camada de domínio estatístico (`src/domain/stats.ts`) com 4 testes unitários cobrindo probabilidade teórica, normalização de mapa de calor, rankings e séries de distribuição.
- [x] Mapa de Calor Interativo do Volante (`src/components/stats/HeatmapBoard.tsx`) nos modos Frequência e Atraso Atual.
- [x] Rankings Top 10 (Quentes, Atrasadas, Frias) + 3 gráficos Recharts (Frequência vs. Linha Teórica, Pares/Ímpares, Repetidas do Anterior).
- [x] Explorador pesquisável e paginado de concursos históricos (busca por concurso # e filtro por dezena clicada).
- [x] Homologado pelo usuário.

### Fase 4 — Gerador de Jogos, Laboratório (Backtesting) & Conferidor (`CONCLUÍDA`)
- [x] Motor puro de geração (`src/domain/generator.ts`) e simulador cronológico de backtesting sem vazamento de futuro (`src/domain/backtester.ts`) com 4 novos testes unitários (total: 19/19 passando).
- [x] Serviço Supabase (`src/services/gamesService.ts`) para estratégias (`loterias_strategies`), jogos (`loterias_generated_games`), conferência via RPC `loterias_check_my_games_against_draw` e runs de backtesting (`loterias_backtest_runs`).
- [x] Tela **Gerador de Jogos** (`src/pages/GeneratorPage.tsx`) com ponderação configurável, filtros (pares/ímpares, soma, repetidas, anti-sorteadas, anti-clichês), volante 3-estados Fixas/Excluídas, custo combinatório e salvamento.
- [x] Tela **Laboratório (Backtesting)** (`src/pages/BacktestPage.tsx`) comparando Estratégia vs. Aleatório com curva de saldo acumulado (Recharts), distribuição de acertos e histórico salvo.
- [x] Tela **Meus Jogos & Conferência** (`src/pages/GamesPage.tsx`) com conferência automática no PostgreSQL, destaque visual dos acertos, controle de jogos apostados e KPIs.
- [x] Homologado pelo usuário.

### Fase 5 — Automação Diária & Validação Final (`CONCLUÍDA`)
- [x] Supabase Edge Function `supabase/functions/sync-caixa/index.ts` (TypeScript/Deno) com autorização dupla (`x-cron-secret` em tempo constante ou JWT de `admin`), backfill automático de até 10 concursos faltantes e log de erros em `loterias_sync_logs`.
- [x] RPC server-side `public.loterias_check_all_games_for_draw` adicionada em `database.md` para conferência automática global após a rotina diária.
- [x] Botão **Sincronizar via API Caixa** integrado na aba `Importação & Sync` (`src/pages/SyncPage.tsx` + `src/services/syncService.ts`).
- [x] Otimização de maturidade/performance: lazy-load dinâmico de `xlsx` em `excelReader.ts` + `manualChunks` em `vite.config.ts`.
- [x] Auditoria de `skills/security-gate/SKILL.md` e `skills/code-maturity-assessor/SKILL.md`: zero segredos no frontend, RLS em 100% das tabelas, 19/19 testes passando e build limpo.

### Fase 6 — Redesign Apple / iOS (iPhone-First + Claro/Escuro) (`EM HOMOLOGAÇÃO`)
- [x] Atualização das skills `ui-design-system`, `dashboard-layout` e `responsive-design` para o padrão Apple / iOS 18 (Human Interface Guidelines).
- [x] Criação de `ThemeContext` (`Claro`, `Escuro`, `Automático`) com persistência, sincronização com `prefers-color-scheme`, zero flash inicial e atualização dinâmica do `theme-color` no Safari iOS.
- [x] Meta tags nativas de iPhone (`viewport-fit=cover`, `apple-mobile-web-app-capable`), respiro extra no topo para **Dynamic Island / Notch** (`.safe-pt-header`, `.safe-pt-page` com mínimo `64px` em standalone) e inputs `16px` no mobile evitando zoom automático no Safari.
- [x] PWA completo pronto para instalação no iPhone: `public/manifest.webmanifest`, ícones PNG (`apple-touch-icon.png` 180×180, `icon-192.png`, `icon-512.png`), `favicon.svg` e Service Worker `public/sw.js` (com Supabase sempre `network-only`) registrado em produção (`src/main.tsx`).
- [x] Novo `AppShell` com **Bottom Tab Bar nativa translúcida** no iPhone, **Top Glass Bar** com **Segmented Control iOS** (`Mega-Sena | Lotofácil`), alternador Claro/Escuro, botão Sync e **iOS Bottom Sheet** de conta.
- [x] Adaptação completa de todas as 7 telas, volante `LotteryGrid`, `HeatmapBoard` e todos os gráficos `Recharts` para Modo Claro (`#F2F2F7`/`#FFFFFF`) e Modo Escuro OLED (`#000000`/`#1C1C1E`).
- [ ] **Pendente (Usuário):** Testar no iPhone (Claro e Escuro) e homologar a Fase 6.
