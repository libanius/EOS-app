create function public.read_official_evacuation_snapshots(p_state text)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_object_agg(source, jsonb_build_object(
    'snapshot', snapshot,
    'last_success_at', last_success_at,
    'last_error', last_error
  )), '{}'::jsonb)
  from public.official_evacuation_sources
  where (p_state = 'CA' and source in ('CA', 'LA', 'LAFD'))
     or (p_state = 'FL' and source = 'FL');
$$;
revoke execute on function public.read_official_evacuation_snapshots(text) from public, anon, authenticated;
grant execute on function public.read_official_evacuation_snapshots(text) to service_role;
