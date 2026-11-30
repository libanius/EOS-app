-- STOCK-ROOT-001 / ROOT-T01 — Scanner de produtos e curador da raiz.
-- Spec: specs/STOCK-ROOT-001-scanner-e-curador.md §3.6–§3.8, §4.1; D-247.
-- Aditiva e idempotente. Nenhuma linha existente muda.

-- Memória do EOS: código → produto → raiz. COMPARTILHADA entre as famílias
-- (D-S5) e por isso SEM nenhuma coluna que identifique conta, casa ou lugar
-- (§3.8, CA 9). Só o service role lê e escreve, depois da rota do scanner.
CREATE TABLE IF NOT EXISTS public.product_codes (
  code            text PRIMARY KEY CHECK (code ~ '^[0-9]{14}$'),   -- GTIN em 14 dígitos
  name            text NOT NULL CHECK (length(btrim(name)) > 0),
  brand           text,
  package_qty     numeric CHECK (package_qty IS NULL OR package_qty > 0),
  package_unit    text,
  root_key        text NOT NULL CHECK (length(btrim(root_key)) > 0), -- raiz do catálogo ou custom:<genérico>
  generic_name    text,
  food_type       text,
  is_medicine     boolean NOT NULL DEFAULT false,
  image_url       text,             -- só Open Food Facts (D-S7): link, nunca cópia do arquivo
  image_credit    text,
  source          text NOT NULL CHECK (source IN ('OFF', 'OPENFDA', 'UPCITEMDB', 'CURATOR', 'PERSON')),
  confidence      numeric CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  confirmations   integer NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- Foto só com crédito, e só do Open Food Facts (D-S7).
  CONSTRAINT product_codes_image_off CHECK (image_url IS NULL OR (source = 'OFF' AND image_credit IS NOT NULL))
);
ALTER TABLE public.product_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_codes FROM anon, authenticated;
-- Busca por nome (§3.10) na memória do EOS.
CREATE INDEX IF NOT EXISTS product_codes_name_idx ON public.product_codes (lower(name));

-- A escolha de uma casa: vale na hora para ela; a memória compartilhada só
-- muda com 2 casas concordando (§3.8, CA 10). household_key = o círculo da
-- casa, ou a conta de quem mora sozinho.
CREATE TABLE IF NOT EXISTS public.household_product_choices (
  household_key   text NOT NULL CHECK (length(household_key) > 0),
  code            text NOT NULL REFERENCES public.product_codes(code) ON DELETE CASCADE,
  root_key        text NOT NULL CHECK (length(btrim(root_key)) > 0),
  food_type       text,
  decided_by      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_key, code)
);
ALTER TABLE public.household_product_choices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.household_product_choices FROM anon, authenticated;

-- O item do Estoque guarda o código: soma na Entrada, acha na Saída (§3.4, §3.5).
ALTER TABLE public.holdings ADD COLUMN IF NOT EXISTS barcode text;
ALTER TABLE public.holdings DROP CONSTRAINT IF EXISTS holdings_barcode_format;
ALTER TABLE public.holdings ADD CONSTRAINT holdings_barcode_format CHECK (barcode IS NULL OR barcode ~ '^[0-9]{14}$');
CREATE INDEX IF NOT EXISTS holdings_barcode_idx ON public.holdings (barcode) WHERE barcode IS NOT NULL;

COMMENT ON TABLE public.product_codes IS
  'Memória do EOS: código de barras → produto → raiz, compartilhada entre famílias, sem dado pessoal. STOCK-ROOT-001 §3.8.';
COMMENT ON TABLE public.household_product_choices IS
  'Correção de raiz feita por uma casa para um código. STOCK-ROOT-001 §3.8.';
