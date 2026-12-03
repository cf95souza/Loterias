---
name: code-maturity-assessor
description: Critérios obrigatórios de revisão de maturidade de código, arquitetura, tipagem e testabilidade antes de concluir cada fase.
---

# Code Maturity Assessor — Loterias Analytics

## 1. Separação de Responsabilidades
- **Camada de Domínio (`src/domain/`):** funções puras e determinísticas para regras matemáticas das loterias (validação de dezenas, cálculo de estatísticas, filtros de geração, motor de backtesting, conferência de acertos). Zero dependência de React ou Supabase.
- **Camada de Serviços (`src/services/`):** comunicação isolada com o Supabase (queries, RPCs, auth, parser de Excel).
- **Camada de UI (`src/components/` e `src/pages/`):** componentes focados em apresentação e estado de interface, consumindo hooks e serviços.

## 2. Qualidade e Tipagem
- TypeScript em modo `strict: true`, sem uso de `any` implícito ou silenciamento injustificado de erros.
- Tratamento explícito de erros em todas as chamadas assíncronas (Supabase, upload de arquivos e Edge Functions), exibindo mensagens claras ao usuário sem expor stack traces internos.
- Evitar duplicação de constantes de modalidade (centralizar metadados de Mega-Sena e Lotofácil em `src/domain/lotteries.ts`).

## 3. Performance e Escalabilidade
- Estatísticas agregadas sobre milhares de concursos devem ser executadas preferencialmente via RPC no PostgreSQL (`get_number_stats`, `get_draw_patterns`) ou memoizadas corretamente quando executadas no cliente (ex.: backtesting).
- Importações em lote (Excel com 3.000+ linhas) devem ser enviadas em chunks (ex.: 500 registros por lote) com feedback de progresso.

## 4. Checklist de Aprovação (Gate Pré-Entrega)
- [ ] Build TypeScript (`tsc --noEmit`) e build de produção (`npm run build`) sem erros ou warnings críticos.
- [ ] Testes unitários da camada de domínio (`src/domain/`) passando (validação de dezenas, conferidor, filtros e backtester).
- [ ] Regras de `security-gate` verificadas (RLS, `.gitignore`, sem segredos expostos).
- [ ] Documentos `fase.md`, `documentacao.md` e `database.md` atualizados.
