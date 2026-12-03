# Documentação Técnica e de Produto — Loterias Analytics

## 1. Escopo do Projeto

Aplicação web privada construída em **React + TypeScript + Supabase** voltada para análise histórica, geração filtrada de combinações, simulação de estratégias (*backtesting*) e conferência automática de jogos das duas principais loterias da Caixa Econômica Federal:

- **Mega-Sena:** universo de `01` a `60` (sorteio oficial de `6` dezenas; apostas de `6` a `20` dezenas; premiação a partir de `4` acertos — Quadra, Quina e Sena).
- **Lotofácil:** universo de `01` a `25` (sorteio oficial de `15` dezenas; apostas de `15` a `20` dezenas; premiação a partir de `11` acertos — 11, 12, 13, 14 e 15 pontos).

### Premissa de Transparência Estatística
Sorteios físicos de loteria são eventos independentes e uniformemente aleatórios. O sistema **não promete previsão garantida** de resultados futuros; seu propósito é fornecer ferramentas rigorosas para:
1. Explorar dados históricos reais com precisão.
2. Gerar combinações sob critérios definidos pelo usuário (incluindo exclusão de combinações clichês e fechamentos combinatórios).
3. Validar qualquer hipótese de padrão via **backtesting histórico**, comparando custo real, retorno simulado e desempenho contra jogos aleatórios.
4. Gerenciar e conferir jogos salvos automaticamente com privacidade total.

---

## 2. Regras de Negócio

### 2.1 Modalidades e Validação de Dezenas
- Toda lista de dezenas (sorteio ou aposta) deve ser armazenada em ordem crescente, sem duplicatas e sem valores nulos.
- **Mega-Sena:** valores inteiros entre `1` e `60`. Sorteio oficial exige exatamente `6` dezenas; aposta permite de `6` a `20` dezenas.
- **Lotofácil:** valores inteiros entre `1` e `25`. Sorteio oficial exige exatamente `15` dezenas; aposta permite de `15` a `20` dezenas.
- Validação obrigatória no **server-side (PostgreSQL)** via triggers/funções antes de qualquer `INSERT` ou `UPDATE`.

### 2.2 Ingestão e Atualização de Dados Históricos (3 Camadas)
1. **Carga inicial (Excel oficial `.xlsx` da Caixa):**
   - Upload feito pelo administrador autenticado no próprio painel.
   - Leitura das planilhas oficiais da Mega-Sena e Lotofácil e gravação em lote via `UPSERT` (`ON CONFLICT (lottery, contest_number) DO UPDATE`), garantindo idempotência (sem duplicidade).
2. **Atualização diária automática (Supabase Edge Function + `pg_cron`):**
   - Executada diariamente às 22h30 BRT (01h30 UTC).
   - Consulta exclusivamente o endpoint oficial da Caixa (`servicebus2.caixa.gov.br/portaldeloterias/api/megasena` e `/lotofacil`).
   - Insere apenas concursos novos e dispara a conferência automática dos jogos elegíveis.
3. **Contingência (Plano B / C):**
   - Caso a Caixa bloqueie IPs de nuvem (`403`) ou altere temporariamente o endpoint, o sistema permite reimportar o Excel atualizado (incremental via `UPSERT`) ou cadastrar o último concurso manualmente em poucos segundos.

### 2.3 Privacidade e Isolamento
- O frontend **nunca** envia jogos gerados, estratégias ou dados do usuário para serviços externos.
- Toda a lógica analítica, simulação e armazenamento de jogos ocorre exclusivamente entre o navegador do usuário e o seu projeto privado no Supabase.

### 2.4 Papéis de Usuário
- **`admin`:** pode importar planilhas, cadastrar/atualizar concursos oficiais, disparar sincronização manual e visualizar logs globais de sincronização, além de gerenciar seus próprios jogos/estratégias. O **primeiro usuário** cadastrado no sistema é promovido automaticamente a `admin`.
- **`user`:** pode consultar resultados oficiais, rodar estatísticas/backtests e gerenciar exclusivamente seus próprios jogos, estratégias e conferências.

---

## 3. Decisões Técnicas e Arquitetura

| Camada | Tecnologia | Justificativa |
| :--- | :--- | :--- |
| **Frontend** | React + Vite + TypeScript (`strict`) | Stack leve, rápida, tipada e ideal para dashboards analíticos. |
| **Estilização** | Tailwind CSS | Consistência com os tokens de `skills/ui-design-system` e responsividade ágil. |
| **Gráficos** | Recharts | Gráficos responsivos e limpos para frequências, atrasos e ROI de backtests. |
| **Leitura de Excel** | SheetJS (`xlsx`) / parser seguro | Importação direta das planilhas oficiais `.xlsx` da Caixa no navegador, sem precisar de backend extra. |
| **Backend & Banco** | Supabase (PostgreSQL 15+, Auth, RLS, Edge Functions, `pg_cron`) | Stack unificada com banco relacional robusto, segurança nativa por linha e agendamento sem servidor adicional. |
| **Região Recomendada** | `sa-east-1` (São Paulo) | Menor latência no Brasil e maior compatibilidade ao consultar endpoints da Caixa via Edge Function. |
| **Testes** | Vitest | Testes unitários rápidos para toda a camada matemática (`src/domain/`). |

### Estrutura de Pastas Prevista
```text
d:\Repositorios\Loterias\
├── fase.md
├── documentacao.md
├── database.md
├── skills/
│   ├── README.md
│   ├── ui-design-system/SKILL.md
│   ├── dashboard-layout/SKILL.md
│   ├── responsive-design/SKILL.md
│   ├── security-gate/SKILL.md
│   └── code-maturity-assessor/SKILL.md
├── supabase/
│   └── functions/
│       └── sync-caixa/index.ts      # (Fase 5)
└── src/                             # (A partir da Fase 1)
    ├── domain/                      # Regras puras e matemática das loterias
    ├── services/                    # Integração Supabase e parser Excel
    ├── hooks/                       # Estado e consultas
    ├── components/                  # Design system e componentes reutilizáveis
    └── pages/                       # Telas do dashboard
```

---

## 4. Segurança

Todas as diretrizes de `skills/security-gate/SKILL.md` são obrigatórias:
- RLS habilitado em **todas** as tabelas do schema `public` (`public.loterias_*`).
- **Isolamento por namespace (`loterias_*`):** todas as tabelas, enums, funções e triggers usam prefixo `loterias_` para conviver sem conflitos em projetos Supabase compartilhados com outros aplicativos.
- `SUPABASE_SERVICE_ROLE_KEY` / `sb_secret_*` nunca utilizada no frontend; apenas nas Edge Functions via Secrets do Supabase.
- Prevenção de escalação de privilégio em `loterias_profiles` via trigger no PostgreSQL.
- Validação de integridade de dezenas executada no banco de dados (server-side).

---

## 5. Histórico de Alterações

| Data | Fase | Descrição |
| :--- | :---: | :--- |
| 02/12/2026 | Fase 0 | Criação da arquitetura documental (`fase.md`, `documentacao.md`, `database.md`) e pipeline de `skills/`. Definição da arquitetura React + Supabase com carga via Excel oficial e atualização diária via Edge Function + `pg_cron`. |
| 03/12/2026 | Fase 1 | Adoção do namespace isolado `loterias_*` no `database.md` (evitando conflito com outros apps no mesmo projeto Supabase) + função `loterias_ensure_profile()`. Inicialização da base React + Vite + TypeScript + Tailwind CSS, cliente Supabase (`.env` protegido), Auth, contexto global Mega-Sena/Lotofácil, Design System base e AppShell responsivo. |
| 03/12/2026 | Fase 2 | Implementação do parser de planilhas oficiais `.xlsx` da Caixa (`caixaExcelParser.ts` + `excelReader.ts`), envio incremental em lotes via `loterias_upsert_draws_batch` com progresso, volante interativo `LotteryGrid`, cadastro manual rápido (Plano C) e painel de auditoria `loterias_sync_logs` (`SyncPage`). |
| 03/12/2026 | Fase 2 (Fix) | Adicionada função `repairSheetRange` em `src/services/excelReader.ts` para recalcular o `!ref` das planilhas oficiais da Caixa (que vêm com metadado `<dimension ref="A1:T1"/>` corrompido mesmo contendo 3.000+ concursos). Validado contra `Mega-Sena.xlsx` (3.093 concursos, `#1` a `#3093`). |
| 03/12/2026 | Fase 3 | Implementação do Painel Estatístico & Padrões (`StatsPage`, `HeatmapBoard`, `statsService.ts`, `stats.ts` + testes unitários): seletor de janela temporal, Mapa de Calor por Frequência/Atraso, Rankings Top 10, gráficos Recharts com linha de referência teórica (10% Mega-Sena / 60% Lotofácil), Pares/Ímpares, Repetidas do anterior e explorador paginado/pesquisável de concursos. |
| 03/12/2026 | Fase 4 | Implementação completa do Gerador de Jogos (`generator.ts` + `GeneratorPage`), Laboratório de Backtesting cronológico sem vazamento de futuro (`backtester.ts` + `BacktestPage` comparando Estratégia vs. Aleatório com curva de saldo) e Meus Jogos & Conferência Automática (`gamesService.ts` + `GamesPage` via RPC `loterias_check_my_games_against_draw`). Remoção de `ComingSoonPage.tsx`. |
| 03/12/2026 | Fase 5 | Criação da Edge Function `supabase/functions/sync-caixa/index.ts` (autorização `x-cron-secret` ou JWT `admin`, backfill automático e conferência global via RPC `loterias_check_all_games_for_draw`), botão de sync na `SyncPage`, lazy-load de `xlsx`, `manualChunks` no Vite e auditoria final de segurança e maturidade. |
| 03/12/2026 | Fase 6 | Redesign completo estilo Apple / iOS 18 (Human Interface Guidelines) focado em iPhone: `ThemeContext` (Claro / Escuro OLED / Automático), variáveis CSS semânticas iOS, glassmorphism, Bottom Tab Bar nativa com safe-areas, Segmented Control iOS, iOS Bottom Sheet de conta, adaptação de todas as telas e gráficos Recharts para Light/Dark e meta tags PWA para Tela de Início do iPhone. |
| 03/12/2026 | Fase 6 (PWA & Dynamic Island) | Adicionado respiro extra no topo (`.safe-pt-header`, `.safe-pt-page`, `.safe-top-floating` com mínimo de `64px` em `display-mode: standalone`) para iPhones com câmera na tela (Dynamic Island / Notch). Implementação completa de PWA: `public/manifest.webmanifest`, ícones PNG (`apple-touch-icon.png` 180×180, `192×192`, `512×512`), `favicon.svg` e Service Worker `public/sw.js` (mantendo chamadas ao Supabase sempre `network-only`). |
