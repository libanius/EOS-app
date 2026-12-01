create table public.official_evacuation_sources (
  source text primary key,
  snapshot jsonb,
  last_success_at timestamptz,
  last_attempt_at timestamptz not null,
  last_error text
);
create table public.official_evacuation_revisions (
  source text not null,
  observed_at timestamptz not null,
  alert_id text not null,
  alert jsonb,
  primary key (source, observed_at, alert_id)
);
alter table public.official_evacuation_sources enable row level security;
alter table public.official_evacuation_revisions enable row level security;
revoke all on public.official_evacuation_sources, public.official_evacuation_revisions from public, anon, authenticated;
grant select, insert, update on public.official_evacuation_sources to service_role;
grant select, insert on public.official_evacuation_revisions to service_role;

create function public.record_official_evacuation_snapshot(
  p_source text, p_started timestamptz, p_snapshot jsonb, p_error text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  previous public.official_evacuation_sources%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('eos:evac:' || p_source));
  select * into previous from public.official_evacuation_sources where source = p_source;
  if previous.last_attempt_at >= p_started then return false; end if;

  if p_snapshot is not null then
    insert into public.official_evacuation_revisions (source, observed_at, alert_id, alert)
    select p_source, p_started, coalesce(current.value->>'id', prior.value->>'id'), current.value
    from jsonb_array_elements(p_snapshot->'alerts') as current(value)
    full join jsonb_array_elements(previous.snapshot->'alerts') as prior(value)
      on current.value->>'id' = prior.value->>'id'
    where current.value is distinct from prior.value;
  end if;

  insert into public.official_evacuation_sources (source, snapshot, last_success_at, last_attempt_at, last_error)
    values (p_source, coalesce(p_snapshot, previous.snapshot),
      case when p_snapshot is not null then p_started else previous.last_success_at end, p_started, p_error)
  on conflict (source) do update
    set snapshot = excluded.snapshot, last_success_at = excluded.last_success_at,
      last_attempt_at = excluded.last_attempt_at, last_error = excluded.last_error;
  return true;
end;
$$;
revoke execute on function public.record_official_evacuation_snapshot(text, timestamptz, jsonb, text) from public, anon, authenticated;
grant execute on function public.record_official_evacuation_snapshot(text, timestamptz, jsonb, text) to service_role;
