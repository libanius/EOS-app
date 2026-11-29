#!/usr/bin/env bash
# HOUSEHOLD-PLAN-001 / HPLAN-T02 — testa a migração do Plano da casa contra um Postgres descartável.
# Uso: PGURL="postgresql://postgres@localhost:5432/plantest" bash scripts/household-plan-sql-test.sh  (banco vazio)
set -euo pipefail
cd "$(dirname "$0")/.."
P="psql ${PGURL:?defina PGURL} -v ON_ERROR_STOP=1 -qtA"
$P -c "do \$\$ begin create role anon; exception when duplicate_object then null; end \$\$; do \$\$ begin create role authenticated; exception when duplicate_object then null; end \$\$;"
$P -c "create schema if not exists auth; create or replace function auth.uid() returns uuid language sql as 'select null::uuid';"
$P -c "create table if not exists profiles(id uuid primary key); create table if not exists circles(id uuid primary key); create table if not exists scenarios(id uuid primary key);
insert into profiles values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002') on conflict do nothing;
insert into circles values ('20000000-0000-0000-0000-000000000001') on conflict do nothing;"
$P -f supabase/migrations/20260813000000_preparedness_holdings_locations.sql
$P -f supabase/migrations/20260813120000_preparedness_requirements_kits.sql
$P -f supabase/migrations/20261107000000_requirements_protocol_provenance.sql
$P -f supabase/migrations/20261108000000_inventory_stock.sql
A=00000000-0000-0000-0000-000000000001
B=00000000-0000-0000-0000-000000000002
$P -c "insert into requirements(profile_id,resource_key,label,status,provenance) values ('$A','lanterna','Lanterna','needed','PILOT')"

$P -f supabase/migrations/20261129000000_household_plan.sql
$P -f supabase/migrations/20261129000000_household_plan.sql
echo "ok   idempotente (duas execuções)"
[ "$($P -c "select kind from requirements where resource_key='lanterna'")" = "ITEM" ] && echo "ok   linha existente vira ITEM (padrão), nada mais muda"
[ "$($P -c "select count(*) from requirements")" = "1" ] && echo "ok   nenhuma linha criada ou apagada"
$P -c "insert into requirements(profile_id,resource_key,label,status,provenance,kind) values ('$A','encher-tanque','Encher o tanque','needed','PILOT','ACTION')" && echo "ok   ACTION aceito"
$P -c "update requirements set kind='TAREFA'" 2>/dev/null && echo "FAIL kind fora da lista" || echo "ok   kind fora da lista recusado"

$P -c "insert into locations(id,profile_id,name,is_default) values ('10000000-0000-0000-0000-000000000002','$B','Casa',true);
insert into holdings(id,profile_id,location_id,resource_key,label,quantity,unit) values ('30000000-0000-0000-0000-000000000001','$B','10000000-0000-0000-0000-000000000002','agua','Água',20,'L')"
C=20000000-0000-0000-0000-000000000001
H=30000000-0000-0000-0000-000000000001
$P -c "insert into household_departure_items(circle_id,departed_id,holding_id,label,quantity,unit) values ('$C','$B','$H','Água',20,'L')" && echo "ok   retrato da saída gravado como pending"
$P -c "insert into household_departure_items(circle_id,departed_id,holding_id,label,quantity,unit) values ('$C','$B','$H','Água',20,'L')" 2>/dev/null && echo "FAIL item retratado duas vezes" || echo "ok   o mesmo item não é retratado duas vezes"
$P -c "update household_departure_items set decision='stays'" 2>/dev/null && echo "FAIL decidido sem data" || echo "ok   decisão sem data recusada"
$P -c "update household_departure_items set decision='stays', decided_by='$A', decided_at=now()" && echo "ok   decisão com quem e quando aceita"
$P -c "update household_departure_items set decision='talvez'" 2>/dev/null && echo "FAIL decisão fora da lista" || echo "ok   decisão fora da lista recusada"
$P -c "update household_departure_items set quantity=-1" 2>/dev/null && echo "FAIL quantidade negativa" || echo "ok   quantidade negativa recusada"
[ "$($P -c "select relrowsecurity from pg_class where relname='household_departure_items'")" = "t" ] && echo "ok   RLS ligado"
[ "$($P -c "select count(*) from pg_policies where tablename='household_departure_items'")" = "0" ] && echo "ok   sem policy: anon/authenticated não leem"
[ "$($P -c "select has_table_privilege('authenticated','household_departure_items','select')")" = "f" ] && echo "ok   authenticated sem privilégio"
$P -c "delete from holdings where id='$H'"
[ "$($P -c "select count(*) from household_departure_items")" = "0" ] && echo "ok   item apagado leva o retrato junto"
