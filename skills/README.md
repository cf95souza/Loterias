# Pipeline de Skills — Loterias Analytics (Mega-Sena & Lotofácil)

Este diretório define o pipeline sequencial obrigatório de engenharia do projeto.

## Ordem Sequencial de Execução

1. **Design & UI System**
   - `skills/ui-design-system/SKILL.md` — Tokens visuais, tipografia, paleta, contraste e componentes base.
   - `skills/dashboard-layout/SKILL.md` — Estrutura do shell, navegação lateral, hierarquia de métricas e telas.
   - `skills/responsive-design/SKILL.md` — Breakpoints, adaptação mobile/tablet/desktop e tabelas/volantes responsivos.
2. **Segurança & Arquitetura**
   - `skills/security-gate/SKILL.md` — Checklist obrigatório de Auth, RLS, validação server-side e proteção de dados.
3. **Maturidade & Qualidade**
   - `skills/code-maturity-assessor/SKILL.md` — Revisão estrutural, tipagem, desacoplamento, testes e validação pré-release.

## Regras de Gate

- Nenhuma tela de UI pode ser implementada fora das diretrizes de `ui-design-system`, `dashboard-layout` e `responsive-design`.
- Nenhuma tabela ou RPC no Supabase pode ir para uso sem aprovação do `security-gate` (RLS ativo, validação server-side e zero segredos no frontend).
- Nenhuma entrega de fase é considerada concluída sem atualização sincronizada de `fase.md`, `documentacao.md` e `database.md` (quando houver mudança estrutural) e revisão pelo `code-maturity-assessor`.
