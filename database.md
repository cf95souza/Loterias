# Estrutura do Banco de Dados — Loterias Analytics (Supabase / PostgreSQL)

Este documento é a **fonte única de verdade** para criação e recriação integral do banco de dados no Supabase.

> **Proteção para Projetos Compartilhados (`loterias_*`):**
> Todas as tabelas, enums, funções e triggers deste projeto usam o prefixo **`loterias_`** no schema `public`. Isso garante **zero conflito** caso este projeto Supabase seja compartilhado com outros aplicativos (ex.: `gymapp`), sem sobrescrever tabelas `profiles` ou triggers `on_auth_user_created` existentes.

> **Como aplicar no Supabase:**
> 1. Acesse o projeto **`tgqbhgdvhprgifeskaev`** no Supabase → **SQL Editor → New Query**.
> 2. Cole e execute o script completo da **Seção 3**.
> 3. Ao entrar no app (mesmo usando uma conta já existente no Supabase Auth), o sistema chama automaticamente `loterias_ensure_profile()` e promove o **primeiro usuário** do Loterias Analytics para `admin`.

---

## 1. Diagrama Entidade-Relacionamento

```mermaid
erDiagram
    AUTH_USERS ||--|| LOTERIAS_PROFILES : "1:1 perfil"
    AUTH_USERS ||--o{ LOTERIAS_STRATEGIES : "cria"
    AUTH_USERS ||--o{ LOTERIAS_GENERATED_GAMES : "salva"
    AUTH_USERS ||--o{ LOTERIAS_BACKTEST_RUNS : "executa"
    AUTH_USERS ||--o{ LOTERIAS_GAME_CHECKS : "possui"
    AUTH_USERS ||--o{ LOTERIAS_SYNC_LOGS : "dispara"
    LOTERIAS_STRATEGIES ||--o{ LOTERIAS_GENERATED_GAMES : "gera"
    LOTERIAS_STRATEGIES ||--o{ LOTERIAS_BACKTEST_RUNS : "testa"
    LOTERIAS_GENERATED_GAMES ||--o{ LOTERIAS_GAME_CHECKS : "conferido_em"
    LOTERIAS_DRAWS ||--o{ LOTERIAS_GAME_CHECKS : "compara_com"
```

---

## 2. Resumo das Tabelas e Políticas de Segurança (RLS)

| Tabela | Finalidade | Leitura (`SELECT`) | Escrita (`INSERT/UPDATE/DELETE`) |
| :--- | :--- | :--- | :--- |
| `public.loterias_profiles` | Perfil e papel (`admin` / `user`) exclusivo do Loterias | Próprio usuário ou `admin` | Próprio usuário (sem poder alterar `role`) |
| `public.loterias_draws` | Histórico oficial de concursos da Mega-Sena e Lotofácil | Qualquer autenticado | Apenas `admin` ou `service_role` |
| `public.loterias_strategies` | Filtros e configurações de geração salvos | Apenas dono (`auth.uid() = user_id`) | Apenas dono |
| `public.loterias_generated_games` | Jogos gerados/apostados pelo usuário | Apenas dono | Apenas dono |
| `public.loterias_game_checks` | Conferência automática de jogos contra concursos | Apenas dono | Apenas dono ou `service_role` |
| `public.loterias_backtest_runs` | Histórico de simulações (estratégia vs. aleatório) | Apenas dono | Apenas dono |
| `public.loterias_sync_logs` | Auditoria de importações Excel, API Caixa e cadastro manual | Qualquer autenticado | Apenas `admin` ou `service_role` |

---

## 3. Script SQL Completo (Executar no SQL Editor do Supabase)

```sql
-- ============================================================================
-- LOTERIAS ANALYTICS — SCHEMA ISOLADO (SUPABASE / POSTGRESQL 15+)
-- Namespace: public.loterias_* (seguro para projetos compartilhados)
-- Modalidades: Mega-Sena & Lotofácil
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TIPOS ENUM
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'loterias_lottery_type') THEN
    CREATE TYPE public.loterias_lottery_type AS ENUM ('megasena', 'lotofacil');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'loterias_draw_source') THEN
    CREATE TYPE public.loterias_draw_source AS ENUM ('excel', 'caixa_api', 'manual');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'loterias_user_role') THEN
    CREATE TYPE public.loterias_user_role AS ENUM ('user', 'admin');
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. TABELA DE PERFIS E CONTROLE DE ACESSO (ISOLADA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text,
  role public.loterias_user_role NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Função auxiliar segura para checar se o usuário logado é admin (evita recursão RLS)
CREATE OR REPLACE FUNCTION public.loterias_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.loterias_profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Trigger de updated_at dedicada
CREATE OR REPLACE FUNCTION public.loterias_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Garante criação do perfil no Loterias Analytics ao logar (funciona inclusive para contas já existentes no Auth).
-- O primeiro usuário do Loterias Analytics recebe automaticamente o papel 'admin'.
CREATE OR REPLACE FUNCTION public.loterias_ensure_profile()
RETURNS public.loterias_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_has_any boolean;
  v_profile public.loterias_profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  SELECT * INTO v_profile FROM public.loterias_profiles WHERE id = v_uid;
  IF FOUND THEN
    RETURN v_profile;
  END IF;

  SELECT
    u.email,
    COALESCE(u.raw_user_meta_data ->> 'display_name', split_part(u.email, '@', 1))
  INTO v_email, v_name
  FROM auth.users u
  WHERE u.id = v_uid;

  SELECT EXISTS (SELECT 1 FROM public.loterias_profiles) INTO v_has_any;

  INSERT INTO public.loterias_profiles (id, email, display_name, role)
  VALUES (
    v_uid,
    v_email,
    v_name,
    CASE WHEN NOT v_has_any THEN 'admin'::public.loterias_user_role ELSE 'user'::public.loterias_user_role END
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_profile FROM public.loterias_profiles WHERE id = v_uid;
  RETURN v_profile;
END;
$$;

-- Impede escalação de privilégio: usuário comum não pode alterar sua própria role
CREATE OR REPLACE FUNCTION public.loterias_prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.role() <> 'service_role' AND NOT public.loterias_is_admin() THEN
      RAISE EXCEPTION 'Permissão negada: apenas administradores podem alterar o papel do usuário.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loterias_profiles_prevent_role_escalation ON public.loterias_profiles;
CREATE TRIGGER trg_loterias_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.loterias_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.loterias_prevent_role_escalation();

DROP TRIGGER IF EXISTS trg_loterias_profiles_updated_at ON public.loterias_profiles;
CREATE TRIGGER trg_loterias_profiles_updated_at
  BEFORE UPDATE ON public.loterias_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.loterias_set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. FUNÇÕES DE VALIDAÇÃO E MÉTRICAS DE DEZENAS (SERVER-SIDE)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.loterias_normalize_and_validate_numbers(
  p_lottery public.loterias_lottery_type,
  p_numbers smallint[],
  p_is_official_draw boolean
)
RETURNS smallint[]
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean smallint[];
  v_count integer;
  v_min_count integer;
  v_max_count integer;
  v_max_number smallint;
  v_min_val smallint;
  v_max_val smallint;
BEGIN
  IF p_numbers IS NULL OR cardinality(p_numbers) = 0 THEN
    RAISE EXCEPTION 'Lista de dezenas não pode ser vazia.';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT n
    FROM unnest(p_numbers) AS n
    WHERE n IS NOT NULL
    ORDER BY n
  )
  INTO v_clean;

  v_count := COALESCE(cardinality(v_clean), 0);

  IF v_count <> cardinality(p_numbers) THEN
    RAISE EXCEPTION 'As dezenas não podem conter valores nulos ou repetidos.';
  END IF;

  IF p_lottery = 'megasena' THEN
    v_max_number := 60;
    v_min_count := 6;
    v_max_count := CASE WHEN p_is_official_draw THEN 6 ELSE 20 END;
  ELSIF p_lottery = 'lotofacil' THEN
    v_max_number := 25;
    v_min_count := 15;
    v_max_count := CASE WHEN p_is_official_draw THEN 15 ELSE 20 END;
  ELSE
    RAISE EXCEPTION 'Modalidade inválida: %', p_lottery;
  END IF;

  IF v_count < v_min_count OR v_count > v_max_count THEN
    RAISE EXCEPTION 'Quantidade de dezenas inválida para % (recebido %, esperado entre % e %).',
      p_lottery, v_count, v_min_count, v_max_count;
  END IF;

  v_min_val := v_clean[1];
  v_max_val := v_clean[v_count];

  IF v_min_val < 1 OR v_max_val > v_max_number THEN
    RAISE EXCEPTION 'Dezena fora do intervalo permitido para % (1 a %).', p_lottery, v_max_number;
  END IF;

  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.loterias_compute_numbers_metrics(
  p_numbers smallint[],
  OUT even_count smallint,
  OUT odd_count smallint,
  OUT sum_numbers integer,
  OUT prime_count smallint,
  OUT fibonacci_count smallint
)
LANGUAGE sql
IMMUTABLE
AS $$
  WITH nums AS (
    SELECT unnest(p_numbers) AS n
  )
  SELECT
    COUNT(*) FILTER (WHERE n % 2 = 0)::smallint AS even_count,
    COUNT(*) FILTER (WHERE n % 2 <> 0)::smallint AS odd_count,
    COALESCE(SUM(n), 0)::integer AS sum_numbers,
    COUNT(*) FILTER (WHERE n = ANY (ARRAY[2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59]::smallint[]))::smallint AS prime_count,
    COUNT(*) FILTER (WHERE n = ANY (ARRAY[1,2,3,5,8,13,21,34,55]::smallint[]))::smallint AS fibonacci_count
  FROM nums;
$$;

-- ----------------------------------------------------------------------------
-- 4. TABELA DE CONCURSOS OFICIAIS (LOTERIAS_DRAWS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_draws (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lottery public.loterias_lottery_type NOT NULL,
  contest_number integer NOT NULL CHECK (contest_number > 0),
  draw_date date NOT NULL,
  numbers smallint[] NOT NULL,
  numbers_draw_order smallint[],
  even_count smallint NOT NULL DEFAULT 0,
  odd_count smallint NOT NULL DEFAULT 0,
  sum_numbers integer NOT NULL DEFAULT 0,
  prime_count smallint NOT NULL DEFAULT 0,
  fibonacci_count smallint NOT NULL DEFAULT 0,
  accumulated boolean NOT NULL DEFAULT false,
  prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  next_contest_number integer CHECK (next_contest_number IS NULL OR next_contest_number > 0),
  next_contest_date date,
  estimated_next_prize numeric(15,2),
  source public.loterias_draw_source NOT NULL DEFAULT 'excel',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_loterias_draws_lottery_contest UNIQUE (lottery, contest_number)
);

CREATE INDEX IF NOT EXISTS idx_loterias_draws_lottery_contest_desc
  ON public.loterias_draws (lottery, contest_number DESC);

CREATE INDEX IF NOT EXISTS idx_loterias_draws_lottery_date_desc
  ON public.loterias_draws (lottery, draw_date DESC);

CREATE INDEX IF NOT EXISTS idx_loterias_draws_numbers_gin
  ON public.loterias_draws USING GIN (numbers);

CREATE OR REPLACE FUNCTION public.loterias_prepare_draw_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_metrics record;
BEGIN
  NEW.numbers := public.loterias_normalize_and_validate_numbers(NEW.lottery, NEW.numbers, true);

  IF NEW.numbers_draw_order IS NOT NULL THEN
    IF public.loterias_normalize_and_validate_numbers(NEW.lottery, NEW.numbers_draw_order, true) <> NEW.numbers THEN
      RAISE EXCEPTION 'numbers_draw_order diverge das dezenas oficiais do sorteio.';
    END IF;
  END IF;

  SELECT * INTO v_metrics FROM public.loterias_compute_numbers_metrics(NEW.numbers);
  NEW.even_count := v_metrics.even_count;
  NEW.odd_count := v_metrics.odd_count;
  NEW.sum_numbers := v_metrics.sum_numbers;
  NEW.prime_count := v_metrics.prime_count;
  NEW.fibonacci_count := v_metrics.fibonacci_count;
  NEW.updated_at := now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loterias_draws_prepare ON public.loterias_draws;
CREATE TRIGGER trg_loterias_draws_prepare
  BEFORE INSERT OR UPDATE ON public.loterias_draws
  FOR EACH ROW
  EXECUTE FUNCTION public.loterias_prepare_draw_row();

-- ----------------------------------------------------------------------------
-- 5. TABELA DE ESTRATÉGIAS DE GERAÇÃO (LOTERIAS_STRATEGIES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  lottery public.loterias_lottery_type NOT NULL,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  description text,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loterias_strategies_user_lottery
  ON public.loterias_strategies (user_id, lottery, created_at DESC);

DROP TRIGGER IF EXISTS trg_loterias_strategies_updated_at ON public.loterias_strategies;
CREATE TRIGGER trg_loterias_strategies_updated_at
  BEFORE UPDATE ON public.loterias_strategies
  FOR EACH ROW
  EXECUTE FUNCTION public.loterias_set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. TABELA DE JOGOS GERADOS / APOSTADOS (LOTERIAS_GENERATED_GAMES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_generated_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  lottery public.loterias_lottery_type NOT NULL,
  strategy_id uuid REFERENCES public.loterias_strategies(id) ON DELETE SET NULL,
  target_contest integer CHECK (target_contest IS NULL OR target_contest > 0),
  numbers smallint[] NOT NULL,
  even_count smallint NOT NULL DEFAULT 0,
  odd_count smallint NOT NULL DEFAULT 0,
  sum_numbers integer NOT NULL DEFAULT 0,
  is_played boolean NOT NULL DEFAULT false,
  bet_cost numeric(10,2) NOT NULL DEFAULT 0 CHECK (bet_cost >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loterias_generated_games_user_lottery
  ON public.loterias_generated_games (user_id, lottery, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_loterias_generated_games_target_contest
  ON public.loterias_generated_games (lottery, target_contest);

CREATE OR REPLACE FUNCTION public.loterias_prepare_generated_game_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_metrics record;
BEGIN
  NEW.numbers := public.loterias_normalize_and_validate_numbers(NEW.lottery, NEW.numbers, false);
  SELECT * INTO v_metrics FROM public.loterias_compute_numbers_metrics(NEW.numbers);
  NEW.even_count := v_metrics.even_count;
  NEW.odd_count := v_metrics.odd_count;
  NEW.sum_numbers := v_metrics.sum_numbers;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loterias_generated_games_prepare ON public.loterias_generated_games;
CREATE TRIGGER trg_loterias_generated_games_prepare
  BEFORE INSERT OR UPDATE ON public.loterias_generated_games
  FOR EACH ROW
  EXECUTE FUNCTION public.loterias_prepare_generated_game_row();

-- ----------------------------------------------------------------------------
-- 7. TABELA DE CONFERÊNCIAS (LOTERIAS_GAME_CHECKS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_game_checks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES public.loterias_generated_games(id) ON DELETE CASCADE,
  draw_id bigint NOT NULL REFERENCES public.loterias_draws(id) ON DELETE CASCADE,
  hits smallint NOT NULL CHECK (hits >= 0 AND hits <= 15),
  matched_numbers smallint[] NOT NULL DEFAULT '{}',
  is_winner boolean NOT NULL DEFAULT false,
  prize_tier text,
  prize_value numeric(15,2) NOT NULL DEFAULT 0,
  checked_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_loterias_game_checks_game_draw UNIQUE (game_id, draw_id)
);

CREATE INDEX IF NOT EXISTS idx_loterias_game_checks_user_checked
  ON public.loterias_game_checks (user_id, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_loterias_game_checks_draw
  ON public.loterias_game_checks (draw_id);

-- ----------------------------------------------------------------------------
-- 8. TABELA DE SIMULAÇÕES / BACKTESTING (LOTERIAS_BACKTEST_RUNS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_backtest_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  lottery public.loterias_lottery_type NOT NULL,
  strategy_id uuid REFERENCES public.loterias_strategies(id) ON DELETE SET NULL,
  strategy_name text NOT NULL,
  strategy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  from_contest integer NOT NULL CHECK (from_contest > 0),
  to_contest integer NOT NULL CHECK (to_contest >= from_contest),
  games_per_contest integer NOT NULL CHECK (games_per_contest > 0),
  total_bets integer NOT NULL CHECK (total_bets > 0),
  total_cost numeric(15,2) NOT NULL DEFAULT 0,
  total_return numeric(15,2) NOT NULL DEFAULT 0,
  roi_percent numeric(10,2) NOT NULL DEFAULT 0,
  hits_distribution jsonb NOT NULL DEFAULT '{}'::jsonb,
  random_benchmark jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loterias_backtest_runs_user_lottery
  ON public.loterias_backtest_runs (user_id, lottery, created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. TABELA DE AUDITORIA DE SINCRONIZAÇÃO (LOTERIAS_SYNC_LOGS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loterias_sync_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lottery public.loterias_lottery_type NOT NULL,
  source public.loterias_draw_source NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'partial', 'error')),
  inserted_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  latest_contest integer,
  error_message text,
  executed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loterias_sync_logs_lottery_created
  ON public.loterias_sync_logs (lottery, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) EM TODAS AS TABELAS
-- ----------------------------------------------------------------------------
ALTER TABLE public.loterias_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_draws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_generated_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_game_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_backtest_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loterias_sync_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "loterias_profiles_select_own_or_admin" ON public.loterias_profiles;
CREATE POLICY "loterias_profiles_select_own_or_admin"
  ON public.loterias_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.loterias_is_admin());

DROP POLICY IF EXISTS "loterias_profiles_update_own" ON public.loterias_profiles;
CREATE POLICY "loterias_profiles_update_own"
  ON public.loterias_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- DRAWS
DROP POLICY IF EXISTS "loterias_draws_select_authenticated" ON public.loterias_draws;
CREATE POLICY "loterias_draws_select_authenticated"
  ON public.loterias_draws FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "loterias_draws_insert_admin" ON public.loterias_draws;
CREATE POLICY "loterias_draws_insert_admin"
  ON public.loterias_draws FOR INSERT
  TO authenticated
  WITH CHECK (public.loterias_is_admin());

DROP POLICY IF EXISTS "loterias_draws_update_admin" ON public.loterias_draws;
CREATE POLICY "loterias_draws_update_admin"
  ON public.loterias_draws FOR UPDATE
  TO authenticated
  USING (public.loterias_is_admin())
  WITH CHECK (public.loterias_is_admin());

DROP POLICY IF EXISTS "loterias_draws_delete_admin" ON public.loterias_draws;
CREATE POLICY "loterias_draws_delete_admin"
  ON public.loterias_draws FOR DELETE
  TO authenticated
  USING (public.loterias_is_admin());

-- STRATEGIES
DROP POLICY IF EXISTS "loterias_strategies_all_own" ON public.loterias_strategies;
CREATE POLICY "loterias_strategies_all_own"
  ON public.loterias_strategies FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- GENERATED_GAMES
DROP POLICY IF EXISTS "loterias_generated_games_all_own" ON public.loterias_generated_games;
CREATE POLICY "loterias_generated_games_all_own"
  ON public.loterias_generated_games FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- GAME_CHECKS
DROP POLICY IF EXISTS "loterias_game_checks_all_own" ON public.loterias_game_checks;
CREATE POLICY "loterias_game_checks_all_own"
  ON public.loterias_game_checks FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- BACKTEST_RUNS
DROP POLICY IF EXISTS "loterias_backtest_runs_all_own" ON public.loterias_backtest_runs;
CREATE POLICY "loterias_backtest_runs_all_own"
  ON public.loterias_backtest_runs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- SYNC_LOGS
DROP POLICY IF EXISTS "loterias_sync_logs_select_authenticated" ON public.loterias_sync_logs;
CREATE POLICY "loterias_sync_logs_select_authenticated"
  ON public.loterias_sync_logs FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "loterias_sync_logs_insert_admin" ON public.loterias_sync_logs;
CREATE POLICY "loterias_sync_logs_insert_admin"
  ON public.loterias_sync_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.loterias_is_admin());

-- ----------------------------------------------------------------------------
-- 11. FUNÇÕES RPC (ESTATÍSTICAS, IMPORTAÇÃO EM LOTE E CONFERÊNCIA)
-- ----------------------------------------------------------------------------

-- 11.1 Estatísticas de frequência e atraso por dezena
CREATE OR REPLACE FUNCTION public.loterias_get_number_stats(
  p_lottery public.loterias_lottery_type,
  p_last_n integer DEFAULT NULL
)
RETURNS TABLE (
  number_val smallint,
  frequency bigint,
  frequency_pct numeric(6,2),
  last_contest integer,
  current_delay integer,
  total_draws integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH universe AS (
    SELECT generate_series(
      1,
      CASE WHEN p_lottery = 'megasena' THEN 60 ELSE 25 END
    )::smallint AS num
  ),
  scoped_draws AS (
    SELECT
      contest_number,
      numbers,
      ROW_NUMBER() OVER (ORDER BY contest_number DESC) AS rn
    FROM public.loterias_draws
    WHERE lottery = p_lottery
    ORDER BY contest_number DESC
    LIMIT COALESCE(NULLIF(p_last_n, 0), 1000000)
  ),
  meta AS (
    SELECT
      COUNT(*)::integer AS total_cnt
    FROM scoped_draws
  ),
  occurrences AS (
    SELECT
      n AS num,
      COUNT(*)::bigint AS freq,
      MAX(sd.contest_number)::integer AS last_seen_contest,
      MIN(sd.rn - 1)::integer AS delay_draws
    FROM scoped_draws sd
    CROSS JOIN LATERAL unnest(sd.numbers) AS n
    GROUP BY n
  )
  SELECT
    u.num AS number_val,
    COALESCE(o.freq, 0)::bigint AS frequency,
    CASE
      WHEN m.total_cnt > 0 THEN ROUND((COALESCE(o.freq, 0)::numeric / m.total_cnt) * 100, 2)
      ELSE 0::numeric(6,2)
    END AS frequency_pct,
    o.last_seen_contest AS last_contest,
    COALESCE(o.delay_draws, m.total_cnt)::integer AS current_delay,
    m.total_cnt AS total_draws
  FROM universe u
  CROSS JOIN meta m
  LEFT JOIN occurrences o ON o.num = u.num
  ORDER BY u.num;
$$;

-- 11.2 Padrões agregados (pares/ímpares, soma, primos, Fibonacci e repetidas do concurso anterior)
CREATE OR REPLACE FUNCTION public.loterias_get_draw_patterns(
  p_lottery public.loterias_lottery_type,
  p_last_n integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH ordered_draws AS (
    SELECT
      contest_number,
      numbers,
      even_count,
      odd_count,
      sum_numbers,
      prime_count,
      fibonacci_count,
      LAG(numbers) OVER (ORDER BY contest_number ASC) AS prev_numbers
    FROM public.loterias_draws
    WHERE lottery = p_lottery
  ),
  scoped AS (
    SELECT *
    FROM ordered_draws
    ORDER BY contest_number DESC
    LIMIT COALESCE(NULLIF(p_last_n, 0), 1000000)
  ),
  with_repeats AS (
    SELECT
      s.*,
      CASE
        WHEN s.prev_numbers IS NULL THEN NULL
        ELSE (
          SELECT COUNT(*)::integer
          FROM unnest(s.numbers) n
          WHERE n = ANY (s.prev_numbers)
        )
      END AS repeated_from_prev
    FROM scoped s
  ),
  even_dist AS (
    SELECT jsonb_object_agg(even_count::text, cnt) AS data
    FROM (
      SELECT even_count, COUNT(*) AS cnt
      FROM with_repeats
      GROUP BY even_count
      ORDER BY even_count
    ) t
  ),
  repeat_dist AS (
    SELECT jsonb_object_agg(repeated_from_prev::text, cnt) AS data
    FROM (
      SELECT repeated_from_prev, COUNT(*) AS cnt
      FROM with_repeats
      WHERE repeated_from_prev IS NOT NULL
      GROUP BY repeated_from_prev
      ORDER BY repeated_from_prev
    ) t
  )
  SELECT jsonb_build_object(
    'total_draws', (SELECT COUNT(*) FROM with_repeats),
    'latest_contest', (SELECT MAX(contest_number) FROM with_repeats),
    'avg_sum', (SELECT ROUND(AVG(sum_numbers)::numeric, 2) FROM with_repeats),
    'min_sum', (SELECT MIN(sum_numbers) FROM with_repeats),
    'max_sum', (SELECT MAX(sum_numbers) FROM with_repeats),
    'avg_even', (SELECT ROUND(AVG(even_count)::numeric, 2) FROM with_repeats),
    'avg_primes', (SELECT ROUND(AVG(prime_count)::numeric, 2) FROM with_repeats),
    'avg_fibonacci', (SELECT ROUND(AVG(fibonacci_count)::numeric, 2) FROM with_repeats),
    'avg_repeated_from_prev', (SELECT ROUND(AVG(repeated_from_prev)::numeric, 2) FROM with_repeats WHERE repeated_from_prev IS NOT NULL),
    'even_distribution', COALESCE((SELECT data FROM even_dist), '{}'::jsonb),
    'repeat_distribution', COALESCE((SELECT data FROM repeat_dist), '{}'::jsonb)
  );
$$;

-- 11.3 Importação em lote segura (Excel ou API Caixa) com UPSERT + Sync Log
CREATE OR REPLACE FUNCTION public.loterias_upsert_draws_batch(
  p_lottery public.loterias_lottery_type,
  p_source public.loterias_draw_source,
  p_draws jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_numbers smallint[];
  v_order smallint[];
  v_contest integer;
  v_existed boolean;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_latest integer := 0;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.loterias_is_admin() THEN
    RAISE EXCEPTION 'Permissão negada: apenas administradores podem importar resultados oficiais.';
  END IF;

  IF p_draws IS NULL OR jsonb_typeof(p_draws) <> 'array' THEN
    RAISE EXCEPTION 'p_draws deve ser um array JSON de concursos.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_draws)
  LOOP
    v_contest := (v_item ->> 'contest_number')::integer;

    SELECT ARRAY(
      SELECT (val)::smallint
      FROM jsonb_array_elements_text(v_item -> 'numbers') AS val
    )
    INTO v_numbers;

    IF v_item ? 'numbers_draw_order' AND jsonb_typeof(v_item -> 'numbers_draw_order') = 'array' THEN
      SELECT ARRAY(
        SELECT (val)::smallint
        FROM jsonb_array_elements_text(v_item -> 'numbers_draw_order') AS val
      )
      INTO v_order;
    ELSE
      v_order := NULL;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.loterias_draws
      WHERE lottery = p_lottery AND contest_number = v_contest
    ) INTO v_existed;

    INSERT INTO public.loterias_draws (
      lottery,
      contest_number,
      draw_date,
      numbers,
      numbers_draw_order,
      accumulated,
      prizes,
      next_contest_number,
      next_contest_date,
      estimated_next_prize,
      source
    )
    VALUES (
      p_lottery,
      v_contest,
      (v_item ->> 'draw_date')::date,
      v_numbers,
      v_order,
      COALESCE((v_item ->> 'accumulated')::boolean, false),
      COALESCE(v_item -> 'prizes', '[]'::jsonb),
      NULLIF(v_item ->> 'next_contest_number', '')::integer,
      NULLIF(v_item ->> 'next_contest_date', '')::date,
      NULLIF(v_item ->> 'estimated_next_prize', '')::numeric(15,2),
      p_source
    )
    ON CONFLICT (lottery, contest_number)
    DO UPDATE SET
      draw_date = EXCLUDED.draw_date,
      numbers = EXCLUDED.numbers,
      numbers_draw_order = COALESCE(EXCLUDED.numbers_draw_order, public.loterias_draws.numbers_draw_order),
      accumulated = EXCLUDED.accumulated,
      prizes = CASE WHEN jsonb_array_length(EXCLUDED.prizes) > 0 THEN EXCLUDED.prizes ELSE public.loterias_draws.prizes END,
      next_contest_number = COALESCE(EXCLUDED.next_contest_number, public.loterias_draws.next_contest_number),
      next_contest_date = COALESCE(EXCLUDED.next_contest_date, public.loterias_draws.next_contest_date),
      estimated_next_prize = COALESCE(EXCLUDED.estimated_next_prize, public.loterias_draws.estimated_next_prize),
      source = EXCLUDED.source,
      updated_at = now();

    IF v_existed THEN
      v_updated := v_updated + 1;
    ELSE
      v_inserted := v_inserted + 1;
    END IF;

    IF v_contest > v_latest THEN
      v_latest := v_contest;
    END IF;
  END LOOP;

  INSERT INTO public.loterias_sync_logs (
    lottery, source, status, inserted_count, updated_count, latest_contest, executed_by
  )
  VALUES (
    p_lottery, p_source, 'success', v_inserted, v_updated, NULLIF(v_latest, 0), auth.uid()
  );

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'updated', v_updated,
    'latest_contest', NULLIF(v_latest, 0)
  );
END;
$$;

-- 11.4 Conferência automática dos jogos do usuário autenticado contra um concurso
CREATE OR REPLACE FUNCTION public.loterias_check_my_games_against_draw(
  p_draw_id bigint
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_draw public.loterias_draws%ROWTYPE;
  v_game RECORD;
  v_matched smallint[];
  v_hits smallint;
  v_is_winner boolean;
  v_tier text;
  v_checked integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  SELECT * INTO v_draw FROM public.loterias_draws WHERE id = p_draw_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Concurso não encontrado (id=%).', p_draw_id;
  END IF;

  FOR v_game IN
    SELECT *
    FROM public.loterias_generated_games
    WHERE user_id = auth.uid()
      AND lottery = v_draw.lottery
      AND (target_contest IS NULL OR target_contest = v_draw.contest_number)
  LOOP
    SELECT ARRAY(
      SELECT n
      FROM unnest(v_game.numbers) n
      WHERE n = ANY (v_draw.numbers)
      ORDER BY n
    )
    INTO v_matched;

    v_hits := COALESCE(cardinality(v_matched), 0)::smallint;

    IF v_draw.lottery = 'megasena' THEN
      v_is_winner := v_hits >= 4;
      v_tier := CASE v_hits
        WHEN 6 THEN 'Sena (6 acertos)'
        WHEN 5 THEN 'Quina (5 acertos)'
        WHEN 4 THEN 'Quadra (4 acertos)'
        ELSE NULL
      END;
    ELSE
      v_is_winner := v_hits >= 11;
      v_tier := CASE
        WHEN v_hits >= 11 THEN v_hits || ' Pontos'
        ELSE NULL
      END;
    END IF;

    INSERT INTO public.loterias_game_checks (
      user_id, game_id, draw_id, hits, matched_numbers, is_winner, prize_tier, prize_value, checked_at
    )
    VALUES (
      auth.uid(), v_game.id, v_draw.id, v_hits, COALESCE(v_matched, '{}'), v_is_winner, v_tier, 0, now()
    )
    ON CONFLICT (game_id, draw_id)
    DO UPDATE SET
      hits = EXCLUDED.hits,
      matched_numbers = EXCLUDED.matched_numbers,
      is_winner = EXCLUDED.is_winner,
      prize_tier = EXCLUDED.prize_tier,
      checked_at = now();

    v_checked := v_checked + 1;
  END LOOP;

  RETURN v_checked;
END;
$$;

-- 11.5 Conferência automática global após sincronização diária (restrita a service_role ou admin)
CREATE OR REPLACE FUNCTION public.loterias_check_all_games_for_draw(
  p_draw_id bigint
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draw public.loterias_draws%ROWTYPE;
  v_game RECORD;
  v_matched smallint[];
  v_hits smallint;
  v_is_winner boolean;
  v_tier text;
  v_checked integer := 0;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.loterias_is_admin() THEN
    RAISE EXCEPTION 'Permissão negada: apenas administradores ou rotina do servidor.';
  END IF;

  SELECT * INTO v_draw FROM public.loterias_draws WHERE id = p_draw_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Concurso não encontrado (id=%).', p_draw_id;
  END IF;

  FOR v_game IN
    SELECT *
    FROM public.loterias_generated_games
    WHERE lottery = v_draw.lottery
      AND (target_contest IS NULL OR target_contest = v_draw.contest_number)
  LOOP
    SELECT ARRAY(
      SELECT n
      FROM unnest(v_game.numbers) n
      WHERE n = ANY (v_draw.numbers)
      ORDER BY n
    )
    INTO v_matched;

    v_hits := COALESCE(cardinality(v_matched), 0)::smallint;

    IF v_draw.lottery = 'megasena' THEN
      v_is_winner := v_hits >= 4;
      v_tier := CASE v_hits
        WHEN 6 THEN 'Sena (6 acertos)'
        WHEN 5 THEN 'Quina (5 acertos)'
        WHEN 4 THEN 'Quadra (4 acertos)'
        ELSE NULL
      END;
    ELSE
      v_is_winner := v_hits >= 11;
      v_tier := CASE
        WHEN v_hits >= 11 THEN v_hits || ' Pontos'
        ELSE NULL
      END;
    END IF;

    INSERT INTO public.loterias_game_checks (
      user_id, game_id, draw_id, hits, matched_numbers, is_winner, prize_tier, prize_value, checked_at
    )
    VALUES (
      v_game.user_id, v_game.id, v_draw.id, v_hits, COALESCE(v_matched, '{}'), v_is_winner, v_tier, 0, now()
    )
    ON CONFLICT (game_id, draw_id)
    DO UPDATE SET
      hits = EXCLUDED.hits,
      matched_numbers = EXCLUDED.matched_numbers,
      is_winner = EXCLUDED.is_winner,
      prize_tier = EXCLUDED.prize_tier,
      checked_at = now();

    v_checked := v_checked + 1;
  END LOOP;

  RETURN v_checked;
END;
$$;
```

---

## 4. Comandos Úteis de Manutenção e Automação Diária (Fase 5)

### Promover um e-mail específico para `admin` (se necessário)
```sql
UPDATE public.loterias_profiles
SET role = 'admin'
WHERE email = 'seu-email@exemplo.com';
```

### Deploy da Edge Function `sync-caixa` (via Supabase CLI)
```powershell
# 1. Login e vínculo com seu projeto Supabase
npx supabase login
npx supabase link --project-ref tgqbhgdvhprgifeskaev

# 2. Definir segredo forte para o agendamento pg_cron
npx supabase secrets set CRON_SECRET="troque-por-um-segredo-forte-aleatorio"

# 3. Publicar a Edge Function
npx supabase functions deploy sync-caixa --no-verify-jwt
```
*(Nota: usamos `--no-verify-jwt` apenas para permitir chamadas do `pg_cron` com `x-cron-secret`, pois a própria Edge Function valida rigorosamente `x-cron-secret` ou JWT de usuário `admin` antes de executar qualquer operação.)*

### Agendamento Diário via `pg_cron` + `pg_net` (Executar no SQL Editor após o deploy)
```sql
-- 1. Habilite as extensões no Dashboard do Supabase (Database -> Extensions): pg_cron e pg_net
-- 2. Execute abaixo para rodar todo dia às 22h30 BRT (01h30 UTC):
SELECT cron.schedule(
  'loterias-sync-caixa-diario',
  '30 1 * * *',
  $$
  SELECT net.http_post(
    url := 'https://tgqbhgdvhprgifeskaev.supabase.co/functions/v1/sync-caixa',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'troque-por-um-segredo-forte-aleatorio'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Para conferir jobs agendados:
-- SELECT * FROM cron.job;

-- Para remover o agendamento, se desejar:
-- SELECT cron.unschedule('loterias-sync-caixa-diario');
```
