-- HPLAN-T02 / D-243 — O Plano é da casa.
-- Spec: specs/HOUSEHOLD-PLAN-001-o-plano-e-da-casa.md §4.1; docs/06, docs/37 §17–§19.
-- Aditiva: nenhuma linha existente muda de significado. Idempotente.

-- 1. Tipo da linha do Plano (§3.2).
--    ITEM  = coisa física; "feito" vem do Estoque (cobertura).
--    ACTION = algo a fazer; marcado à mão por qualquer morador; conta só na
--             porcentagem, nunca vira item do Estoque (D-P4).
--    O padrão é ITEM: a classificação das linhas existentes é o HPLAN-T03,
--    por script a seco revisado pelo dono — nunca por esta migração.
ALTER TABLE public.requirements
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'ITEM';

ALTER TABLE public.requirements DROP CONSTRAINT IF EXISTS requirements_kind_check;
ALTER TABLE public.requirements ADD CONSTRAINT requirements_kind_check
  CHECK (kind IN ('ITEM', 'ACTION'));

COMMENT ON COLUMN public.requirements.kind IS
  'ITEM = coisa física, coberta pelo Estoque (holdings). ACTION = algo a fazer, marcado à mão; conta só na porcentagem do Plano da casa, nunca no Estoque (HOUSEHOLD-PLAN-001 §3.2, D-P4).';

-- 2. Retrato da saída de um morador (§3.7).
--    Quando uma conta deixa a casa, os itens dela que estavam na Casa (fora de
--    mochilas pessoais) são retratados aqui para o Admin decidir:
--    stays = passa para a conta do Admin que decidiu (D-P5); goes = vai com ela.
--    label/quantity/unit são RETRATO: o Admin não pode ler as linhas de quem
--    saiu, porque ela já não é da casa.
CREATE TABLE IF NOT EXISTS public.household_departure_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id    uuid NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  departed_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  holding_id   uuid NOT NULL REFERENCES public.holdings(id) ON DELETE CASCADE,
  label        text NOT NULL,
  quantity     numeric NOT NULL CHECK (quantity >= 0),
  unit         text,
  decision     text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'stays', 'goes')),
  decided_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT household_departure_items_once UNIQUE (departed_id, holding_id),
  -- Decidido tem quem e quando; pendente não tem nenhum dos dois.
  CONSTRAINT household_departure_items_decided CHECK (
    (decision = 'pending' AND decided_by IS NULL AND decided_at IS NULL)
    OR (decision <> 'pending' AND decided_at IS NOT NULL)
  )
);

-- Quem decidiu é obrigatório NO MOMENTO da decisão (Codex P2, PR #39).
-- Não é CHECK porque `decided_by` é ON DELETE SET NULL: apagar depois a conta
-- do Admin não pode travar a exclusão. O gatilho só olha a TRANSIÇÃO
-- pending → decidido (ou a inserção já decidida).
CREATE OR REPLACE FUNCTION public.household_departure_items_require_actor()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.decision <> 'pending'
     AND (TG_OP = 'INSERT' OR OLD.decision = 'pending' OR OLD.decision <> NEW.decision)
     AND NEW.decided_by IS NULL THEN
    RAISE EXCEPTION 'household_departure_items: decisão % exige decided_by', NEW.decision
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS household_departure_items_require_actor ON public.household_departure_items;
CREATE TRIGGER household_departure_items_require_actor
  BEFORE INSERT OR UPDATE ON public.household_departure_items
  FOR EACH ROW EXECUTE FUNCTION public.household_departure_items_require_actor();

CREATE INDEX IF NOT EXISTS household_departure_items_pending
  ON public.household_departure_items (circle_id)
  WHERE decision = 'pending';

-- Sem policy para anon/authenticated: só o service role lê e escreve, depois
-- de a rota conferir que quem pede é Admin do círculo (§4.5).
ALTER TABLE public.household_departure_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.household_departure_items FROM anon, authenticated;

COMMENT ON TABLE public.household_departure_items IS
  'Itens que um morador tinha na Casa quando saiu, para o Admin decidir se ficam (vão para a conta dele) ou vão com a pessoa. Mochilas pessoais não entram. HOUSEHOLD-PLAN-001 §3.7.';
