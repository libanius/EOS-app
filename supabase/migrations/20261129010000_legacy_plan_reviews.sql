-- HPLAN-T08 / D-P8 — Revisão do plano antigo, um a um.
-- Spec: specs/HOUSEHOLD-PLAN-001-o-plano-e-da-casa.md §3.8a, §4.7; docs/06, docs/37.
-- Aditiva e idempotente. `checklists` continua congelada: a revisão NUNCA a
-- altera (regra 9); a decisão do Admin fica aqui.
--   brought   = trazida para o Plano; plan_key é a chave criada (ou a que já
--               existia na casa, E24).
--   discarded = descartada; nada foi para o Plano nem para o Estoque.
-- Uma linha antiga é revisada uma vez só (PK em checklist_id): revisada não
-- volta, mesmo se a linha do Plano for apagada depois (§3.8a.9).
CREATE TABLE IF NOT EXISTS public.legacy_plan_reviews (
  checklist_id  uuid PRIMARY KEY REFERENCES public.checklists(id) ON DELETE CASCADE,
  profile_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decision      text NOT NULL CHECK (decision IN ('brought', 'discarded')),
  plan_key      text,
  decided_by    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decided_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legacy_plan_reviews_key CHECK ((decision = 'brought') = (plan_key IS NOT NULL))
);

-- Sem policy para anon/authenticated: só o service role, depois de a rota
-- conferir que quem pede é o Admin da casa (§3.8a.1).
ALTER TABLE public.legacy_plan_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legacy_plan_reviews FROM anon, authenticated;

COMMENT ON TABLE public.legacy_plan_reviews IS
  'Decisão do Admin sobre cada linha do checklist antigo (checklists, congelada): trazida para o Plano ou descartada. HOUSEHOLD-PLAN-001 §3.8a.';

-- Trazer = revisão + linha do Plano NUMA transação só (Codex P2, PR #45):
-- se a linha do Plano falhar, a revisão também não existe, e o Admin pode
-- tentar de novo. `p_requirement` nulo = a chave já está no Plano da casa
-- (E24): só a revisão é gravada. Dois toques: a PK da revisão barra o
-- segundo com 23505 (E25), antes de qualquer linha do Plano.
CREATE OR REPLACE FUNCTION public.bring_legacy_plan_row(
  p_checklist_id uuid,
  p_profile_id   uuid,
  p_plan_key     text,
  p_requirement  jsonb
) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.legacy_plan_reviews (checklist_id, profile_id, decision, plan_key, decided_by)
  VALUES (p_checklist_id, p_profile_id, 'brought', p_plan_key, p_profile_id);

  IF p_requirement IS NOT NULL THEN
    INSERT INTO public.requirements
      (profile_id, resource_key, label, kind, status, quantity, unit, tier, kit_id, scenario_id, provenance, provenance_ref, updated_at)
    VALUES (
      p_profile_id,
      p_requirement->>'resource_key',
      p_requirement->>'label',
      p_requirement->>'kind',
      'needed',
      COALESCE((p_requirement->>'quantity')::numeric, 1),
      p_requirement->>'unit',
      COALESCE(p_requirement->>'tier', 'ESSENTIAL'),
      NULL,
      NULLIF(p_requirement->>'scenario_id', '')::uuid,
      p_requirement->>'provenance',
      NULL,
      now()
    );
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.bring_legacy_plan_row(uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bring_legacy_plan_row(uuid, uuid, text, jsonb) TO service_role;
