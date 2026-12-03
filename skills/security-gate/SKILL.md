---
name: security-gate
description: Regras obrigatórias de segurança, autenticação, RLS no Supabase e validação server-side antes de liberar qualquer funcionalidade.
---

# Security Gate — Loterias Analytics

## 1. Princípios Inegociáveis
- **Nenhuma credencial sensível no frontend:** a chave `SUPABASE_SERVICE_ROLE_KEY` jamais pode aparecer no código React, em variáveis `VITE_*` ou em commits Git. O frontend utiliza exclusivamente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- **Arquivo `.env` protegido:** `.env` e `.env.local` devem estar listados no `.gitignore`; fornecer apenas `.env.example` com placeholders.
- **Autenticação obrigatória:** o acesso ao painel exige sessão válida via Supabase Auth (e-mail e senha).

## 2. Controle de Acesso no Banco (RLS)
- **Row Level Security (RLS)** habilitado em **100% das tabelas** no schema `public`.
- **Isolamento por usuário (`auth.uid() = user_id`):** `strategies`, `generated_games`, `game_checks` e `backtest_runs` só podem ser lidos, criados, editados e excluídos pelo próprio dono.
- **Proteção de dados oficiais (`draws` e `sync_logs`):**
  - Usuários autenticados podem **ler** resultados oficiais.
  - Apenas usuários com papel `admin` (validado via função `SECURITY DEFINER public.is_admin()`) ou `service_role` (Edge Function) podem **inserir/atualizar** concursos.
- **Anti-escalação de privilégio:** políticas e triggers impedem que um usuário comum altere sua própria coluna `role` na tabela `profiles`.

## 3. Validação Server-Side Obrigatória
- Integridade das dezenas (quantidade correta, faixa 1..60 ou 1..25, ausência de duplicatas e ordenação) deve ser garantida por **triggers e constraints no PostgreSQL**, nunca apenas por validação no React.
- A Edge Function de sincronização deve validar autorização (JWT de admin ou segredo interno do cron) antes de executar consultas externas e gravações.
- Upload de planilha Excel deve validar tipo/extensão, limite de linhas e sanitizar cada registro antes de enviar ao lote `UPSERT`.

## 4. Privacidade
- O frontend **nunca** envia jogos gerados, estratégias ou dados do usuário para qualquer API externa de loterias.
- Toda comunicação externa limita-se exclusivamente à leitura dos resultados públicos oficiais da Caixa (via Edge Function ou importação de planilha).
