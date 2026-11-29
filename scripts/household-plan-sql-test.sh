#!/usr/bin/env bash
# HOUSEHOLD-PLAN-001 / HPLAN-T02 — testa a migração do Plano da casa contra um Postgres descartável.
# Uso: PGURL="postgresql://postgres@localhost:5432/plantest" bash scripts/household-plan-sql-test.sh  (banco vazio)
# Sai com código 1 se QUALQUER checagem falhar (Codex P2, PR #39).
set -uo pipefail
cd "$(dirname "$0")/.."
P="psql ${PGURL:?defina PGURL} -v ON_ERROR_STOP=1 -qtA"
falhas=0
ok()   { echo "ok   $1"; }
fail() { echo "FAIL $1"; falhas=$((falhas + 1)); }
# roda: o comando TEM que dar certo
roda()   { if $P -c "$2" >/dev/null 2>&1; then ok "$1"; else fail "$1"; fi; }
# recusa: o comando TEM que falhar
recusa() { if $P -c "$2" >/dev/null 2>&1; then fail "$1"; else ok "$1"; fi; }
# igual: a consulta TEM que devolver o valor
igual()  { local v; v=$($P -c "$2" 2>&1); if [ "$v" = "$3" ]; then ok "$1"; else fail "$1 (veio: $v, esperado: $3)"; fi; }

set -e
$P -c "do \$\$ begin create role anon; exception when duplicate_object then null; end \$\$; do \$\$ begin create role authenticated; exception when duplicate_object then null; end \$\$; do \$\$ begin create role service_role; exception when duplicate_object then null; end \$\$;"
$P -c "create schema if not exists auth; create or replace function auth.uid() returns uuid language sql as 'select null::uuid';"
$P -c "create table if not exists profiles(id uuid primary key); create table if not exists circles(id uuid primary key); create table if not exists scenarios(id uuid primary key);
insert into profiles values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003') on conflict do nothing;
insert into circles values ('20000000-0000-0000-0000-000000000001') on conflict do nothing;"
$P -f supabase/migrations/20260813000000_preparedness_holdings_locations.sql
$P -f supabase/migrations/20260813120000_preparedness_requirements_kits.sql
$P -f supabase/migrations/20261107000000_requirements_protocol_provenance.sql
$P -f supabase/migrations/20261108000000_inventory_stock.sql
A=00000000-0000-0000-0000-000000000001
B=00000000-0000-0000-0000-000000000002
X=00000000-0000-0000-0000-000000000003
C=20000000-0000-0000-0000-000000000001
H=30000000-0000-0000-0000-000000000001
H2=30000000-0000-0000-0000-000000000002
$P -c "insert into requirements(profile_id,resource_key,label,status,provenance) values ('$A','lanterna','Lanterna','needed','PILOT')"
$P -f supabase/migrations/20261129000000_household_plan.sql
$P -f supabase/migrations/20261129000000_household_plan.sql
set +e
ok "idempotente (duas execuções sem erro)"

igual  "linha existente vira ITEM (padrão)" "select kind from requirements where resource_key='lanterna'" "ITEM"
igual  "nenhuma linha criada ou apagada" "select count(*) from requirements" "1"
roda   "ACTION aceito" "insert into requirements(profile_id,resource_key,label,status,provenance,kind) values ('$A','encher-tanque','Encher o tanque','needed','PILOT','ACTION')"
recusa "kind fora da lista recusado" "update requirements set kind='TAREFA'"

roda   "item de quem vai sair" "insert into locations(id,profile_id,name,is_default) values ('10000000-0000-0000-0000-000000000002','$B','Casa',true);
insert into holdings(id,profile_id,location_id,resource_key,label,quantity,unit) values ('$H','$B','10000000-0000-0000-0000-000000000002','agua','Água',20,'L'),('$H2','$B','10000000-0000-0000-0000-000000000002','lanterna','Lanterna',2,'un')"
roda   "retrato da saída gravado como pending" "insert into household_departure_items(circle_id,departed_id,holding_id,label,quantity,unit) values ('$C','$B','$H','Água',20,'L')"
recusa "o mesmo item não é retratado duas vezes" "insert into household_departure_items(circle_id,departed_id,holding_id,label,quantity,unit) values ('$C','$B','$H','Água',20,'L')"
recusa "decisão sem data recusada" "update household_departure_items set decision='stays', decided_by='$A'"
recusa "decisão sem quem decidiu recusada (Codex P2)" "update household_departure_items set decision='stays', decided_at=now()"
recusa "inserção já decidida sem quem decidiu recusada" "insert into household_departure_items(circle_id,departed_id,holding_id,label,quantity,decision,decided_at) values ('$C','$B','$H2','Lanterna',2,'goes',now())"
roda   "decisão com quem e quando aceita" "update household_departure_items set decision='stays', decided_by='$X', decided_at=now() where holding_id='$H'"
recusa "decisão fora da lista recusada" "update household_departure_items set decision='talvez'"
recusa "quantidade negativa recusada" "update household_departure_items set quantity=-1"
roda   "apagar a conta de quem decidiu não trava (SET NULL)" "delete from profiles where id='$X'"
igual  "decisão continua registrada depois disso" "select decision from household_departure_items where holding_id='$H'" "stays"
igual  "RLS ligado" "select relrowsecurity from pg_class where relname='household_departure_items'" "t"
igual  "sem policy: anon/authenticated não leem" "select count(*) from pg_policies where tablename='household_departure_items'" "0"
igual  "authenticated sem privilégio" "select has_table_privilege('authenticated','household_departure_items','select')" "f"
roda   "apagar o item" "delete from holdings where id='$H'"
igual  "item apagado leva o retrato junto" "select count(*) from household_departure_items" "0"

# ── HPLAN-T08: revisão do plano antigo (§4.7) ────────────────────────────
L1=40000000-0000-0000-0000-000000000001
L2=40000000-0000-0000-0000-000000000002
set -e
$P -c "create table if not exists checklists(id uuid primary key, profile_id uuid, canonical_key text);
insert into checklists values ('$L1','$A','fio-polipropileno'),('$L2','$A','avoid-cars') on conflict do nothing"
$P -f supabase/migrations/20261129010000_legacy_plan_reviews.sql
$P -f supabase/migrations/20261129010000_legacy_plan_reviews.sql
set +e
ok "revisão: idempotente (duas execuções sem erro)"
roda   "revisão: trazida com chave" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,plan_key,decided_by) values ('$L1','$A','brought','custom:fio-polipropileno||','$A')"
recusa "revisão: a mesma linha não é revisada duas vezes" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,decided_by) values ('$L1','$A','discarded','$A')"
recusa "revisão: trazida sem chave recusada" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,decided_by) values ('$L2','$A','brought','$A')"
recusa "revisão: descartada com chave recusada" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,plan_key,decided_by) values ('$L2','$A','discarded','x','$A')"
recusa "revisão: decisão fora da lista recusada" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,decided_by) values ('$L2','$A','talvez','$A')"
roda   "revisão: descartada sem chave aceita" "insert into legacy_plan_reviews(checklist_id,profile_id,decision,decided_by) values ('$L2','$A','discarded','$A')"
L3=40000000-0000-0000-0000-000000000003
L4=40000000-0000-0000-0000-000000000004
$P -c "insert into checklists values ('$L3','$A','pomada'),('$L4','$A','tanque') on conflict do nothing" >/dev/null
roda   "trazer: revisão e linha do Plano juntas" "select public.bring_legacy_plan_row('$L3','$A','kit-medico||','{\"resource_key\":\"kit-medico\",\"label\":\"Pomada\",\"kind\":\"ITEM\",\"quantity\":1,\"unit\":\"un\",\"tier\":\"ESSENTIAL\",\"provenance\":\"EDU\"}'::jsonb)"
igual  "trazer: linha needed criada" "select status||'/'||kind from requirements where resource_key='kit-medico'" "needed/ITEM"
recusa "trazer: segundo toque barrado pela PK" "select public.bring_legacy_plan_row('$L3','$A','kit-medico||',null)"
recusa "trazer: linha do Plano inválida falha tudo" "select public.bring_legacy_plan_row('$L4','$A','x||','{\"resource_key\":\"x\",\"label\":\"Tanque\",\"kind\":\"COISA\",\"provenance\":\"EDU\"}'::jsonb)"
igual  "trazer: e a revisão não ficou (transação)" "select count(*) from legacy_plan_reviews where checklist_id='$L4'" "0"
roda   "trazer: chave já no Plano grava só a revisão (E24)" "select public.bring_legacy_plan_row('$L4','$A','kit-medico||',null)"
igual  "trazer: nenhuma linha a mais" "select count(*) from requirements where resource_key='kit-medico'" "1"
igual  "trazer: authenticated não executa" "select has_function_privilege('authenticated','public.bring_legacy_plan_row(uuid,uuid,text,jsonb)','execute')" "f"
igual  "revisão: checklists não muda" "select count(*) from checklists" "4"
igual  "revisão: RLS ligado" "select relrowsecurity from pg_class where relname='legacy_plan_reviews'" "t"
igual  "revisão: sem policy" "select count(*) from pg_policies where tablename='legacy_plan_reviews'" "0"
igual  "revisão: authenticated sem privilégio" "select has_table_privilege('authenticated','legacy_plan_reviews','select')" "f"

echo
if [ "$falhas" -gt 0 ]; then echo "$falhas checagem(ns) falharam"; exit 1; fi
echo "todas as checagens passaram"
