# 06 — Data Model

## Ingestão de evacuações oficiais (D-254)

`official_evacuation_sources` contém o último snapshot íntegro por fonte e o resultado da última tentativa. `official_evacuation_revisions` guarda alterações de conteúdo, com execução idempotente e ordenação pela hora de início da coleta. Ambas têm RLS e acesso somente do servidor. Ver [OFFICIAL-EVAC-001](../specs/OFFICIAL-EVAC-001.md).

---

## Core Tables

### profiles
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK, references auth.users |
| name | text | |
| location | text | |
| map_base_mode | text | App-wide map base preference: `satellite` (default), `hybrid`, or `dark`. Added by `20260819144004_exec_t06_map_base_mode.sql`. |
| created_at | timestamptz | |
| updated_at | timestamptz | |

`profiles` is also the storage source for the Ficha Master. Emergency-card fields
added by migration `20260628000400_profile_emergency_card.sql` are:
`blood_type`, `allergies`, `emergency_contact_name`,
`emergency_contact_phone`, `medical_notes`, and `medications`.
There is no separate Master Profile table.

**Location — two distinct concepts (D-064). Do not conflate them:**

| Column | Type | Notes |
|---|---|---|
| location_lat / location_lng | double precision | **Profile point.** Geocoded home/base address. Static. Pre-existing. |
| last_location_lat / last_location_lng | double precision | **Live point.** Last GPS position reported by the client. Added by `20260727000000_live_location.sql`. |
| last_location_at | timestamptz | When the live point was recorded. Drives the freshness label. |
| last_location_accuracy_m | double precision | GPS accuracy in metres, as reported by the browser. |

Retention is **the latest point only** (D-051 §2, reaffirmed by D-064). There is no
trail, no replay and no history table — a new report overwrites the previous one.
A live point is only readable by others when the member has consented (see
`circle_members.shared_fields` below); otherwise the profile point is used and must
be labelled `perfil`, never as a current position.

### profile_personalization
| Column | Type | Notes |
|---|---|---|
| profile_id | uuid | PK/FK → profiles.id; one row per authenticated profile |
| avatar_url | text | Optional authenticated profile image URL used by EOS UI components |
| avatar_path | text | Optional private Supabase Storage path in bucket `profile-photos` |
| user_context_md | text | User-authored Markdown preferences/context for Pilot |
| pilot_memory_md | text | Pilot-maintained memory document; explicit user-controlled writes in MVP |
| decision_style | text | `concise`, `balanced`, `detailed`, or `checklist` |
| risk_tolerance | text | `conservative`, `balanced`, or `flexible` |
| created_at | timestamptz | |
| updated_at | timestamptz | |
| pilot_memory_updated_at | timestamptz | Last explicit update to Pilot memory |

This table is part of the authenticated Ficha Master experience but is not part
of the public emergency QR contract.

### pilot_memory_events
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| source | text | e.g. `pilot_chat` |
| reason | text | Why the memory was useful enough to propose |
| proposal_md | text | Exact Markdown the user confirmed |
| previous_memory_md | text | Snapshot before confirmation |
| next_memory_md | text | Snapshot after confirmation |
| status | text | `confirmed` |
| confirmed_at | timestamptz | |
| created_at | timestamptz | |

UPP-03 writes this table only through RPC `confirm_pilot_memory(...)`, which
updates `profile_personalization.pilot_memory_md` and inserts the audit event in
one database transaction. Browser clients have read-only RLS for their own
events and no direct insert/update policy.

### affiliate_codes
| Column | Type | Notes |
|---|---|---|
| code | text | PK; customer-facing Stripe promotion code, e.g. `EOSPARTNER` |
| tag | text | Admin label/campaign tag |
| active | boolean | Whether checkout may use it |
| eligible_plans | text[] | `family` and/or `premium` |
| discount_percent_off | integer | Current D-099 default: 100 |
| discount_duration | text | Current D-099 value: `once` |
| commission_percent | numeric | Current `EOSPARTNER` default: 70 |
| max_redemptions | integer | Nullable = unlimited |
| stripe_coupon_id | text | Stripe coupon backing the discount |
| stripe_promotion_code_id | text | Stripe promotion code ID used by Checkout `discounts` |
| stripe_promotion_code | text | Human-facing code |
| created_by | uuid | Admin user who created/synced it |
| created_at / updated_at | timestamptz | |

### affiliate_referrals
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| affiliate_code | text | FK → `affiliate_codes.code` |
| profile_id | uuid | User attributed to the checkout |
| plan | text | `family` or `premium` |
| stripe_customer_id | text | |
| stripe_subscription_id | text | Unique when known |
| stripe_checkout_session_id | text | Unique |
| status | text | `pending`, `converted`, `canceled` |
| created_at / converted_at | timestamptz | |

### affiliate_conversions
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| affiliate_code | text | FK → `affiliate_codes.code` |
| referral_id | uuid | FK → `affiliate_referrals.id` |
| profile_id | uuid | User who paid |
| plan | text | `family` or `premium` |
| stripe_customer_id / stripe_subscription_id | text | |
| stripe_invoice_id | text | Unique; source of payment truth |
| amount_paid_cents | integer | Stripe `amount_paid`; must be > 0 |
| currency | text | |
| commission_percent | numeric | Snapshot from code at conversion time |
| commission_cents | integer | Calculated owed amount |
| status | text | `owed`, `paid`, or `void` |
| occurred_at / created_at | timestamptz | |

Affiliate tables are RLS-enabled with no browser policies. Owner/admin routes and
Stripe webhook use service-role access. No commission is recorded for zero-dollar
invoices.

### Storage buckets

| Bucket | Public | Contents | Access |
|---|---|---|---|
| profile-photos | false | User profile photos under `{profile_id}/avatar.{ext}` | Owner-only RLS; authenticated API returns temporary signed URLs |

### family_members
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| name | text | |
| age | integer | |
| medical_conditions | text[] | array of conditions |
| mobility_impaired | boolean | |
| is_infant | boolean | |
| created_at | timestamptz | |

### resource_inventory
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id — **`UNIQUE`: one row per profile** |
| fuel_liters | numeric | |
| water_liters | numeric | |
| food_days | numeric | |
| battery_percent | numeric | |
| cash | numeric | ⚠️ **contradiction flagged 2026-08-12 (PREP-T03):** `supabase/schema.sql:118` declares `cash_amount numeric(14,2)`, and the code reads `cash_amount`. This doc's `cash` appears to be wrong. Not corrected here — needs its own decision, per AGENTS.md Rule 6 |
| has_medical_kit | boolean | |
| has_communication_device | boolean | |
| updated_at | timestamptz | ⚠️ **contradiction flagged 2026-08-12 (PREP-T03):** not present in `supabase/schema.sql:109-119`. Same treatment as above |

> **Aggregate, not items.** This table holds one row per profile with seven
> scalars. It cannot represent an object, a quantity per object, or a place.
> That limitation is the origin of the Preparedness State work — see
> [`37-preparedness-state.md`](37-preparedness-state.md) §3.

### locations
> Aplicada em produção em 2026-08-13 (PREP-T04 / D-160). Verificada por REST.

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| parent_id | uuid | FK → locations.id (auto-referente, `ON DELETE CASCADE`). Árvore: Casa → Garagem → Armário |
| name | text | não vazio |
| kind | text | `HOME`, `FARM`, `WAREHOUSE`, `OFFICE`, `VEHICLE`, `RV`, `BOAT`, `STORAGE_UNIT`, `SECOND_RESIDENCE`, `CUSTOM`. **`HOME` é o único com efeito de cálculo** — a autonomia da casa lê consumíveis sob ele (D-156) |
| is_default | boolean | A casa criada pelo sistema. Índice parcial único garante **uma** por perfil |
| holding_id | uuid | FK → holdings.id (`ON DELETE SET NULL`), único quando presente. **Mochila**: o lugar aponta para o item que ele é; mover o lugar move tudo dentro (INVENTORY-001 / D-236) |
| lat, lng | double precision | opcionais |
| created_at | timestamptz | |

### holdings
> Aplicada em produção em 2026-08-13 (PREP-T04 / D-160). **INVENTORY-001 (D-236,
> migração `20261108000000_inventory_stock.sql`)**: vira o **estoque único da
> casa**, item a item, e `resource_inventory` passa a ser a soma dele
> (`lib/inventory.ts` → `projectInventory`).

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| location_id | uuid | FK → locations.id (`ON DELETE CASCADE`) — coisa sem lugar não existe neste modelo |
| resource_key | text | **Mesma identidade de `checklists.canonical_key`** — é a chave que liga precisar a ter |
| label | text | como o usuário chama |
| kind | text | `CONSUMABLE` (quantidade, contada uma vez por lugar) ou `DURABLE` (presença; cobre vários kits alcançáveis dali) |
| quantity | numeric(12,3) | ≥ 0 |
| unit | text | **Unidade é dado, não convenção** (D-158): `5` + `gal` |
| brand, model, notes | text | opcionais (INVENTORY-001) |
| expires_on | date | validade **opcional**; aviso em ≤ 30 dias (D-I4) |
| category | text | categoria do catálogo (`lib/resource-catalog.ts`) |
| food_type | text | só comida: `arroz`, `feijao`, `macarrao`, `aveia`, `farinha`, `acucar`, `leite-po`, `castanhas`, `enlatado`, `pronta`, `outro` — define as kcal/kg da estimativa (D-I6) |
| meals_override | numeric | ≥ 0; refeições digitadas à mão, valem no lugar da estimativa |
| provenance | text | mesmo enum de `requirements.provenance` + `BACKFILL` (linhas de agosto). Padrão `MANUAL` |
| provenance_ref | text | ex.: slug do Sinal quando `PROTOCOL` |
| created_by, updated_by | uuid | FK → profiles.id (`ON DELETE SET NULL`). A casa toda edita; o item guarda quem criou e quem mexeu (D-I5) |
| created_at, updated_at | timestamptz | `updated_at` por trigger |

~~Único: `(profile_id, location_id, resource_key)`~~ — **removido em INVENTORY-001**:
cada linha é um item (duas mochilas na mesma garagem, dois rádios em casa).
Quantidade gravada é o total (20 gal); comida em gramas.

### stock_locks
> INVENTORY-001 / INV-T02 (migração `20261108010000_inventory_stock_lock.sql`).

| Column | Type | Notes |
|---|---|---|
| profile_id | uuid | PK, FK → profiles.id |
| token | uuid | quem segura a trava |
| locked_until | timestamptz | validade curta (15 s); trava vencida não segura ninguém |

Uma escrita de cada vez por conta no estoque (E25). RLS ligada **sem política**:
só o service role, pelas funções `acquire_stock_lock(uuid[], uuid, int)` (tudo
ou nada) e `release_stock_lock(uuid)`, `SECURITY DEFINER` executáveis só por
`service_role` (D-234). `holdings` ganha o índice único parcial
`holdings_one_informed_per_resource (profile_id, resource_key) WHERE provenance = 'BACKFILL'`.

### household_departure_items
> HOUSEHOLD-PLAN-001 / HPLAN-T02 (migração `20261129000000_household_plan.sql`).

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| circle_id | uuid | FK → circles.id (casa de onde a pessoa saiu) |
| departed_id | uuid | FK → profiles.id (quem saiu) |
| holding_id | uuid | FK → holdings.id; apagar o item apaga o retrato |
| label · quantity · unit | text · numeric (≥ 0) · text | **retrato** no momento da saída: o Admin não lê mais as linhas de quem saiu |
| decision | text | `pending` · `stays` (passa para a conta do Admin que decidiu, D-P5) · `goes` (vai com a pessoa) |
| decided_by · decided_at | uuid · timestamptz | obrigatórios na decisão (`decided_at` por CHECK; `decided_by` por gatilho, porque é `ON DELETE SET NULL` e a exclusão da conta não pode travar); nulos quando `pending` |
| created_at | timestamptz | |

Único `(departed_id, holding_id)`. Mochilas pessoais não entram (vão com a pessoa, D-P3). RLS ligada **sem política**: só o service role, depois de a rota conferir que quem pede é Admin do círculo.

### product_codes
> STOCK-ROOT-001 §3.8, §4.1 / ROOT-T01 (migração `20261130000000_stock_root.sql`, D-247).

Memória do EOS: **código de barras → produto → raiz**, compartilhada entre as famílias. **Nenhuma coluna identifica conta, casa ou lugar** (CA 9).

| Column | Type | Notes |
|---|---|---|
| code | text | PK, GTIN em 14 dígitos (CHECK) |
| name · brand | text | nome do produto e marca, como o banco devolveu |
| package_qty · package_unit | numeric · text | tamanho da embalagem (ex.: 1 kg) |
| root_key | text | raiz do catálogo ou `custom:<genérico>` |
| generic_name · food_type | text | "feijão enlatado"; tipo de comida (só comida) |
| is_medicine | bool | remédio sempre confirma (§3.7) |
| image_url · image_credit | text | **só Open Food Facts**, link (nunca cópia), crédito obrigatório (CHECK, D-S7) |
| source | text | `OFF` · `OPENFDA` · `UPCITEMDB` · `CURATOR` · `PERSON` |
| confidence | numeric | 0–1 |
| confirmations | int | quantas casas confirmaram |

### household_product_choices
Correção de raiz feita por uma casa para um código; vale na hora para ela. PK `(household_key, code)`; `household_key` = o círculo da casa ou a conta de quem mora sozinho; `decided_by` → profiles (SET NULL). A linha de `product_codes` só muda com 2 casas concordando (§3.8).

Ambas: RLS ligada **sem política**, REVOKE de `anon`/`authenticated`; só o service role, pela rota do scanner.

`holdings.barcode` (text, 14 dígitos ou nulo, índice parcial): o código do produto no item do Estoque — soma na Entrada e acha na Saída (§3.4–§3.5).

### legacy_plan_reviews
> HOUSEHOLD-PLAN-001 §3.8a, §4.7 / HPLAN-T08 (migração `20261129010000_legacy_plan_reviews.sql`).

| Column | Type | Notes |
|---|---|---|
| checklist_id | uuid | PK, FK → checklists.id: uma linha antiga é revisada uma vez só |
| profile_id | uuid | FK → profiles.id (dono da linha antiga = o Admin que revisa) |
| decision | text | `brought` (trazida para o Plano) · `discarded` |
| plan_key | text | chave do Plano (`raiz\|kit\|cenário`) criada ou já existente (E24); obrigatória se `brought`, nula se `discarded` (CHECK) |
| decided_by · decided_at | uuid · timestamptz | quem e quando |

Trazer grava a revisão e a linha do Plano juntas pela função `bring_legacy_plan_row(uuid, uuid, text, jsonb)` (uma transação; `EXECUTE` só para `service_role`). `checklists` nunca é alterada pela revisão (regra 9). RLS ligada **sem política**: só o service role, depois de a rota conferir que quem pede é o Admin da casa (ou a conta que mora sozinha).

### scenarios
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| description | text | user's emergency description |
| type | scenario_type_enum | inferred from description |
| created_at | timestamptz | |

### action_plans
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| scenario_id | uuid | FK → scenarios.id |
| mode | text | CONNECTED, LOCAL_AI, SURVIVAL |
| priority | smallint | 4=CRITICAL, 3=HIGH, 2=MEDIUM, 1=LOW |
| risks | text[] | |
| immediate_actions | text[] | next 15 minutes |
| short_term_actions | text[] | next 1 hour |
| mid_term_actions | text[] | next 3–24 hours |
| rules_applied | text[] | which rules fired |
| created_at | timestamptz | |

### checklists
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| scenario_id | uuid | Optional FK → scenarios.id |
| canonical_key | text | Dedup key generated from item name |
| item_name | text | Display name |
| tier | checklist_tier_enum | `ESSENTIAL`, `MODERATE`, `EXCELLENT` |
| quantity | numeric | |
| unit | text | Nullable |
| acquired | boolean | |
| acquired_at | timestamptz | Nullable |
| kit_type | text | Source/grouping: `GERAL`, `BUG_OUT`, `EDU_CONTENT`, `SIMULATION_DEBRIEF`, etc. |

`SIMULATION_DEBRIEF` is the v1 persistence marker for SIM-T11. It means the
item was explicitly confirmed from a simulation debrief proposal.
`PILOT_RECOMMENDATION` is the v1 persistence marker for PILOT-T08. It means the
item was explicitly confirmed from a Pilot proposal. Neither is an automatic
write; both should be displayed as source/provenance in Preparação.

`PATCH /api/checklist/[id]` owns checklist edits. When `item_name` changes, the
route recalculates `canonical_key`; clients should not patch `canonical_key`
directly. `DELETE /api/checklist/[id]` deletes only that row id, not all rows
with the same canonical key.

### circles
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| name | text | |
| owner_id | uuid | FK → profiles.id |
| invite_code | text | unique |
| created_at | timestamptz | |

### circle_members
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| circle_id | uuid | FK → circles.id |
| profile_id | uuid | FK → profiles.id |
| joined_at | timestamptz | |
| share_inventory | boolean | member shares resources with the circle |
| shared_fields | text[] | which fields are shared |
| family_access_status | text | `none`, `requested`, `approved`, `denied` |
| family_access_requested_at | timestamptz | when the member requested inner-family access |
| family_access_requested_by | uuid | Admin/head who invited this member into the intimate family layer |
| family_access_approved_at | timestamptz | when an Admin approved/denied inner-family access |
| family_access_approved_by | uuid | Admin who last approved/denied inner-family access |

**`shared_fields` semantics (D-064):**

| Value | Gates |
|---|---|
| `water`, `food`, `medical`, `comms` | inventory quantities in the household pool |
| `emergency_contact` | emergency contact name/phone |
| `location` | **both** the live point and the profile point on the map |

**D-107 correction**: `medical` does **not** make another circle member part of
the user's intimate family. It gates medical inventory/resource sharing only.
Pilot access to another user's master medical ficha requires
`family_access_status='approved'` on that member's `circle_members` row.

An **empty array means "share all"** for the inventory/contact fields — that legacy
default predates D-064. `location` is deliberately **excluded from that default**:
it is only shared when the string `location` is explicitly present. Members who
never touched the toggle must not start broadcasting position because of a legacy
convention.

**Family access semantics (D-107):**

| Value | Meaning |
|---|---|
| `none` | member is in the broader circle only |
| `requested` | Admin/head invited the member into the intimate family layer; member must accept |
| `approved` | data owner accepted intimate-family access; Pilot may use master ficha fields |
| `denied` | data owner denied the request; member remains in the broader circle |

Family access does not replace `location` consent. Live/profile location remains
visible only when `shared_fields` contains `location` or when viewing yourself.

### circle_messages
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| circle_id | uuid | FK → circles.id, cascade delete |
| sender_id | uuid | FK → profiles.id, cascade delete |
| body | text | User-authored message, 1–1000 characters after trim |
| kind | text | `text`, `system`, or `alert`; COMMS-T01 writes only `text` |
| created_at | timestamptz | Server timestamp |
| deleted_at | timestamptz | Nullable soft delete marker |

`circle_messages` is the v1 data contract for app-level Comms (D-087 /
COMMS-T01). D-110 allows direct SELECT only for realtime delivery to authenticated
members of the same circle. Writes still go through `/api/comms/messages`, which
checks authenticated membership before service-role writes. Chat messages are not
emergency alerts by default and do not imply SMS, dispatch, radio transmission,
or guaranteed delivery.

### circle_notifications
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| circle_id | uuid | nullable FK → circles.id, cascade delete; null for app-level scopes |
| recipient_id | uuid | FK → auth.users.id; badge/timeline owner |
| actor_id | uuid | FK → auth.users.id; nullable actor who caused the event |
| scope | text | `circle`, `weather`, `edu`, `simulation`, or `system` |
| kind | text | compact event type, e.g. `message`, `weather_alert`, `edu_content_approved`, `simulation_invite` |
| title | text | compact notification title |
| body | text | timeline text |
| href | text | app destination, default `/comms?view=notifications` |
| severity | text | nullable `WATCH`, `HIGH`, `CRITICAL`, etc. |
| source_key | text | nullable dedupe key; unique per recipient when present |
| metadata | jsonb | optional structured context |
| read_at | timestamptz | null means unread |
| created_at | timestamptz | server timestamp |

`circle_notifications` started as D-109 / COMMS-T04 for circle interactions.
D-111 turns it into the app-level Inbox EOS while keeping the same table for
compatibility. D-110 allows direct SELECT only for the row's recipient so
Supabase Realtime can update the Web/PWA badge. Writes and read state still go
through app APIs. It is not push, SMS, dispatch, emergency alert, or Mesh/LoRa
delivery.

### circle_radio_profiles
| Column | Type | Notes |
|---|---|---|
| circle_id | uuid | PK/FK → circles.id, cascade delete |
| config | jsonb | Normalized `RadioConfig` for PT/EN radio reference content |
| updated_by | uuid | FK → profiles.id, nullable on delete |
| updated_at | timestamptz | Last saved timestamp |

`circle_radio_profiles` is the editable radio reference for Comms (D-089 /
COMMS-T03). It is separate from `circle_messages`: chat messages are events,
radio profile is configuration. RLS is enabled with no direct policies. Reads
and writes go through `/api/comms/radio`; all circle members can read, but only
`Admin` and `Editor` roles can write. The JSON stores operational reference
content only; it is not a legal validation engine or proof of transmission
rights.

### knowledge_base
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| content | text | chunk text |
| embedding | vector(1536) | text-embedding-3-small |
| source | text | filename without extension |
| source_version | text | For EDU ingestion: `v<edu_content.version>` |
| scenario_type | scenario_type_enum | inferred from filename |
| chunk_index | integer | position in source document |
| created_at | timestamptz | |

EDU-T03 also writes approved educational content into `knowledge_base` using
`source='edu:<edu_content.id>'` and `source_version='v<edu_content.version>'`.
This preserves provenance without a new table or schema change.

### edu_content
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| title | text | Required educational item title |
| source_type | text | `youtube`, `manual`, `pdf`, or `external` |
| source_url | text | Optional source URL |
| scenario_tags | text[] | Scenario tags used by `/edu` filters |
| summary | text | User-facing content summary |
| transcript | text | Transcript, notes, or teaching body |
| status | text | `draft`, `approved`, or `archived` |
| version | integer | Increments on owner/admin update |
| view_count | integer | D-112 lightweight platform click count for the featured video |
| rag_enabled | boolean | Eligible for future RAG ingestion; not proof of ingestion |
| rag_ingested_at | timestamptz | Null until a future explicit ingestion job writes embeddings |
| created_by / updated_by | uuid | FK → profiles.id |
| approved_at | timestamptz | Set when status becomes approved |
| created_at / updated_at | timestamptz | |
| video | jsonb | CONTENT-001 §4.2b: `{pt?:{youtubeId}, en?:{youtubeId}}`. Null for legacy rows, which keep using `source_url` |
| lesson | jsonb | CONTENT-001 §4.2b: bilingual `{title, summary, body}`. `title`/`summary` columns keep the PT text |
| content_slug | text | Slug of the originating content package; unique when present |

`edu_content` is the official EDU catalog (D-090 / EDU-T01). RLS is enabled
with no direct policies. `/api/edu` returns approved content to authenticated
users and lets only app owner/admin emails create/update content. It does not
write to `knowledge_base`; YouTube/API ingestion and embedding generation are
future explicit tasks that must preserve `edu_content.id` and `version` as
provenance.

---

## Content pipeline (CONTENT-001) — applied

> ✅ Migração `supabase/migrations/20261106000000_content_pipeline.sql` **aplicada
> em produção em 2026-11-06** (pelo agente, com autorização do dono), conferida
> por SQL: tabelas, 3 colunas novas em `edu_content`, RLS ligado, funções
> executáveis só pelo `service_role`. Testada antes contra Postgres 16 por
> `scripts/content-pipeline-sql-test.sh`.

| Table | Shape | Purpose |
|---|---|---|
| `content_packages` | `id · slug · version · status · payload · hash · applied_at · applied_by · received_at` | Toda versão **válida** recebida do pipeline. Único por `(slug, version)`. Status `draft`/`review`/`archived`. Receber não é publicar |
| `signals` | `id · slug · status · version · level · occurred_on · published_on · region · official_alert · reviewed_by_curator · content · sources · protocol · video · edu_content_id · approved_by · published_at · archived_at · updated_at` | Sinais no ar (`published`) ou arquivados. `content` e `protocol` são `jsonb` bilíngue (D-P3). `CHECK`: `AGIR` exige `official_alert` |

Escrita **só** por três funções `SECURITY DEFINER`, executáveis apenas pelo
service role: `receive_content_package` (grava a candidata; decide entre
criado, sem mudança, conflito e versão velha), `publish_content_package`
(promove a versão aprovada para `signals` e `edu_content` numa transação) e
`archive_content_package`. RLS ligado sem política: leitura por rota.

## Preparedness requirements & kits (PREP-T05 / D-161) — applied

> ✅ **`kits` e `requirements` existem no banco de produção.**
> Migração `supabase/migrations/20260813120000_preparedness_requirements_kits.sql`.
> Verificado pelo dono no SQL Editor em **2026-11-02** (`to_regclass` = true).

| Table | Shape | Purpose |
|---|---|---|
| `kits` | `id · profile_id · slug · name · icon` | Conjunto nomeado de requisitos. Sem discriminador de propósito (D-157). Único por `(profile_id, slug)` |
| `requirements` | `id · profile_id · resource_key · label · quantity · unit · kit_id · scenario_id · location_scope_id · tier · status · provenance · provenance_ref` | O que DEVERIA existir. Chave natural `(profile_id, resource_key, kit_id, scenario_id)` com `COALESCE` — **`provenance` fica FORA dela** (D-161) |

> **HOUSEHOLD-PLAN-001 (2026-11-29, D-243):** `requirements.kind` = `ITEM` (padrão; coisa física, "feito" vem do Estoque) ou `ACTION` (algo a fazer, marcado à mão, conta só na porcentagem do Plano da casa — nunca no Estoque). Migração `20261129000000_household_plan.sql`. A classificação das linhas existentes é o HPLAN-T03 (script a seco).

> **SIGNAL-002 (2026-11-07, D-235):** `provenance` aceita também `PROTOCOL` (item respondido na folha de um Sinal; `provenance_ref` = slug). Migração `20261107000000_requirements_protocol_provenance.sql`.

`kit_id` NULO = requisito de **linha de base da casa**. É para lá que o
`kit_type='GERAL'` do legado é projetado: "Preparação Geral" nunca foi uma
mochila.

## Proposed / NOT IMPLEMENTED

This document describes the **current implemented model only**. Nothing in this
section exists in the database or in a migration.

D-155 / PREP-T03 specifies five entities. Two of them (`Location`, `Holding`)
have a migration above. The remaining three — **`Requirement`, `Kit`,
`ReadinessAssessment`** — are specified in
[`37-preparedness-state.md`](37-preparedness-state.md) and deliberately not
duplicated here, so this file never reads as if those tables exist.
`Requirement` and `Kit` are PREP-T05.

---

## Enums

```sql
CREATE TYPE scenario_type_enum AS ENUM (
  'HURRICANE', 'EARTHQUAKE', 'FALLOUT', 'PANDEMIC', 'FIRE', 'FLOOD', 'GENERAL'
);
```

---

## IndexedDB Stores (offline cache)

| Store | Contents |
|---|---|
| profile | Current user profile |
| inventory | Current resource inventory |
| plans | Last 5 action plans |
| checklist | Current checklist |

---

## Critical Field Name Notes

These have caused bugs. Never use the wrong names:
- `profiles.id` (not `profiles.user_id`)
- `family_members.profile_id` (not `family_members.user_id`)
- `resource_inventory.profile_id` (not `resource_inventory.user_id`)
- `resource_inventory.fuel_liters` (not `fuel`)
- `resource_inventory.battery_percent` (not `battery`)
- `resource_inventory.has_medical_kit` (not `medical_kit`)
- `action_plans.priority` is `smallint` — must map string → int (CRITICAL=4, HIGH=3, MEDIUM=2, LOW=1)

### Official evacuation push (D-254)

`user_hazard_preferences.official_evacuation_push` guarda a autorização explícita, desligada inicialmente. `official_evacuation_push_claims` registra uma tentativa por usuário, zona e revisão. A tabela tem RLS e acesso somente do serviço. Coordenadas e chaves Web Push não são gravadas no histórico de entrega.
