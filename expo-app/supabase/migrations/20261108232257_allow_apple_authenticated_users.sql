create or replace function public.is_mriyas_user()
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    lower(coalesce(auth.jwt() ->> 'email', '')) ~ '^[^@[:space:]]+@mriyas[.]com$'
    or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'apple'
    or coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'apple';
$$;

revoke all on function public.is_mriyas_user() from public, anon;
grant execute on function public.is_mriyas_user() to authenticated;
