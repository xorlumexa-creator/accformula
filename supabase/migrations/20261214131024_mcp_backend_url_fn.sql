-- lumexa-mcp front door: how the Edge Function learns the CURRENT backend (tunnel) URL.
--
-- public.lumexa_get_backend() already exists but is executable by `authenticated` only, so the Edge Function (service_role) cannot call it.
-- Instead of widening that function, this adds a separate function that ONLY service_role can run. It reads the same config key.
-- Nothing here is readable or callable by anon / authenticated / PUBLIC.

create or replace function public.lumexa_mcp_backend_url()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if to_regclass('lumexa_runner.config') is null then
    return null;
  end if;
  return (select nullif(value, '') from lumexa_runner.config where key = 'backend_url');
end
$$;

revoke all on function public.lumexa_mcp_backend_url() from public, anon, authenticated;
grant execute on function public.lumexa_mcp_backend_url() to service_role;

comment on function public.lumexa_mcp_backend_url() is
  'Current Lumexa backend URL for the lumexa-mcp Edge Function (service_role only).';
