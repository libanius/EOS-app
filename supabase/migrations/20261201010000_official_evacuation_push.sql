alter table public.user_hazard_preferences
  add column official_evacuation_push boolean not null default false;

create table public.official_evacuation_push_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  zone text not null,
  version text not null,
  claimed_at timestamptz not null default now(),
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed', 'no_device')),
  primary key (user_id, zone, version)
);
alter table public.official_evacuation_push_claims enable row level security;
revoke all on public.official_evacuation_push_claims from public, anon, authenticated;
grant select, insert, update on public.official_evacuation_push_claims to service_role;
