#!/usr/bin/env bash
# STOCK-ROOT-001 / ROOT-T01 — testa a migração do scanner contra um Postgres descartável.
# Uso: PGURL="postgresql://postgres@localhost:5432/roottest" bash scripts/stock-root-sql-test.sh  (banco vazio)
# Sai com código 1 se QUALQUER checagem falhar.
set -uo pipefail
cd "$(dirname "$0")/.."
P="psql ${PGURL:?defina PGURL} -v ON_ERROR_STOP=1 -qtA"
falhas=0
ok()   { echo "ok   $1"; }
fail() { echo "FAIL $1"; falhas=$((falhas + 1)); }
roda()   { if $P -c "$2" >/dev/null 2>&1; then ok "$1"; else fail "$1"; fi; }
recusa() { if $P -c "$2" >/dev/null 2>&1; then fail "$1"; else ok "$1"; fi; }
igual()  { local v; v=$($P -c "$2" 2>&1); if [ "$v" = "$3" ]; then ok "$1"; else fail "$1 (veio: $v, esperado: $3)"; fi; }

set -e
$P -c "do \$\$ begin create role anon; exception when duplicate_object then null; end \$\$; do \$\$ begin create role authenticated; exception when duplicate_object then null; end \$\$; do \$\$ begin create role service_role; exception when duplicate_object then null; end \$\$;"
$P -c "create schema if not exists auth; create or replace function auth.uid() returns uuid language sql as 'select null::uuid';"
$P -c "create table if not exists profiles(id uuid primary key); create table if not exists circles(id uuid primary key); create table if not exists scenarios(id uuid primary key);
insert into profiles values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;"
$P -f supabase/migrations/20260813000000_preparedness_holdings_locations.sql
$P -f supabase/migrations/20261108000000_inventory_stock.sql
A=00000000-0000-0000-0000-000000000001
$P -c "insert into locations(id,profile_id,name,is_default) values ('10000000-0000-0000-0000-000000000001','$A','Casa',true);
insert into holdings(profile_id,location_id,resource_key,label,quantity,unit) values ('$A','10000000-0000-0000-0000-000000000001','agua','Água',20,'L')"
$P -f supabase/migrations/20261130000000_stock_root.sql
$P -f supabase/migrations/20261130000000_stock_root.sql
set +e
ok "idempotente (duas execuções sem erro)"
igual  "nenhum item do Estoque mudou" "select count(*)||'/'||count(barcode) from holdings" "1/0"

roda   "produto do Open Food Facts com foto e crédito" "insert into product_codes(code,name,brand,package_qty,package_unit,root_key,food_type,source,confidence,image_url,image_credit) values ('07896006744115','Feijão preto 1 kg','Camil',1,'kg','comida','feijao','OFF',0.95,'https://images.openfoodfacts.org/x.jpg','Open Food Facts (CC BY-SA)')"
recusa "foto sem crédito recusada (D-S7)" "insert into product_codes(code,name,root_key,source,image_url) values ('00000000000017','X','lanterna','OFF','https://x')"
recusa "foto de outra fonte recusada (D-S7)" "insert into product_codes(code,name,root_key,source,image_url,image_credit) values ('00000000000024','X','lanterna','UPCITEMDB','https://x','loja')"
recusa "código fora de 14 dígitos recusado" "insert into product_codes(code,name,root_key,source) values ('7896006744115','X','comida','OFF')"
recusa "fonte fora da lista recusada" "insert into product_codes(code,name,root_key,source) values ('00000000000031','X','comida','GOOGLE')"
recusa "confiança acima de 1 recusada" "insert into product_codes(code,name,root_key,source,confidence) values ('00000000000048','X','comida','CURATOR',1.2)"
recusa "raiz vazia recusada" "insert into product_codes(code,name,root_key,source) values ('00000000000055','X',' ','PERSON')"
igual  "memória compartilhada sem coluna pessoal (CA 9)" "select count(*) from information_schema.columns where table_name='product_codes' and column_name in ('profile_id','household_key','location_id','created_by','updated_by','decided_by')" "0"

roda   "escolha da casa gravada" "insert into household_product_choices(household_key,code,root_key,food_type,decided_by) values ('circ-1','07896006744115','comida','arroz','$A')"
recusa "a mesma casa não tem duas escolhas para o código" "insert into household_product_choices(household_key,code,root_key) values ('circ-1','07896006744115','comida')"
roda   "outra casa escolhe o mesmo código" "insert into household_product_choices(household_key,code,root_key) values ('circ-2','07896006744115','comida')"
recusa "escolha de código desconhecido recusada" "insert into household_product_choices(household_key,code,root_key) values ('circ-1','00000000000062','comida')"
igual  "item do Estoque com código" "update holdings set barcode='07896006744115' returning barcode" "07896006744115"
recusa "código mal formado no item recusado" "update holdings set barcode='123'"

roda   "apagar a conta de quem escolheu não trava (SET NULL)" "delete from profiles where id='$A'"
igual  "a escolha da casa continua, sem autor" "select count(*) from household_product_choices where household_key='circ-1' and decided_by is null" "1"

for t in product_codes household_product_choices; do
  igual  "$t: RLS ligado" "select relrowsecurity from pg_class where relname='$t'" "t"
  igual  "$t: sem policy" "select count(*) from pg_policies where tablename='$t'" "0"
  igual  "$t: authenticated sem privilégio" "select has_table_privilege('authenticated','$t','select')" "f"
  igual  "$t: anon sem privilégio" "select has_table_privilege('anon','$t','select')" "f"
done

echo
if [ "$falhas" -gt 0 ]; then echo "$falhas checagem(ns) falharam"; exit 1; fi
echo "todas as checagens passaram"
