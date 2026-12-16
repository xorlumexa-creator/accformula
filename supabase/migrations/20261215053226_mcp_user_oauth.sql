-- Per-user sign-in for the Claude connector (lumexa-mcp Edge Function).  ADDITIVE ONLY; the owner's existing pre-registered client keeps working (its rows have user_id = null).
--
--   mcp_oauth_clients   Claude's dynamic registrations (public clients: no secret; redirect URIs are limited to claude.ai / claude.com / loopback by the function)
--   mcp_oauth_requests  pending authorization requests: created by /authorize, consumed once when the signed-in person presses Allow on the website (10 minutes)
--   user_id on codes / tokens: which Lumexa user approved the connection
--
-- The tables are touched only by the function (service role): RLS on, no policies, no grants for anon / authenticated.
-- The website reads and changes ITS OWN connection state only through the two functions below (SECURITY DEFINER, authenticated only, bound to auth.uid()).

create table if not exists public.mcp_oauth_clients (
  client_id      text primary key,
  client_name    text not null default 'MCP client',
  redirect_uris  text[] not null,
  created_at     timestamptz not null default now(),
  last_used_at   timestamptz not null default now()
);

create table if not exists public.mcp_oauth_requests (
  request_hash   text primary key,
  client_id      text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  redirect_uri   text not null,
  code_challenge text not null,
  state          text,
  scope          text not null default 'mcp',
  expires_at     timestamptz not null,
  used           boolean not null default false,
  created_at     timestamptz not null default now()
);

alter table public.mcp_oauth_codes  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.mcp_oauth_tokens add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.mcp_oauth_tokens add column if not exists last_used_at timestamptz;

create index if not exists mcp_oauth_tokens_user_idx     on public.mcp_oauth_tokens (user_id) where revoked_at is null;
create index if not exists mcp_oauth_requests_exp        on public.mcp_oauth_requests (expires_at);
create index if not exists mcp_oauth_clients_last_used   on public.mcp_oauth_clients (last_used_at);

alter table public.mcp_oauth_clients  enable row level security;
alter table public.mcp_oauth_requests enable row level security;
revoke all on table public.mcp_oauth_clients  from anon, authenticated;
revoke all on table public.mcp_oauth_requests from anon, authenticated;

comment on table public.mcp_oauth_clients  is 'Dynamically registered (public) clients of the lumexa-mcp Edge Function. Service role only.';
comment on table public.mcp_oauth_requests is 'Pending authorization requests (hashed id, 10 min, single use) waiting for the signed-in user to press Allow on the website. Service role only.';

-- Is the signed-in user connected to Claude?  True while they hold a live (not revoked, refresh not expired) token.
create or replace function public.lumexa_mcp_connection()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'connected',    coalesce(bool_or(true), false),
    'last_used_at', max(coalesce(t.last_used_at, t.created_at)),
    'clients',      count(distinct t.client_id)
  )
  from public.mcp_oauth_tokens t
  where t.user_id = auth.uid() and t.revoked_at is null and t.refresh_expires_at > now()
$$;

-- Disconnect: revoke every token of the signed-in user.  Returns how many were revoked.
create or replace function public.lumexa_mcp_disconnect()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if auth.uid() is null then return 0; end if;
  update public.mcp_oauth_tokens set revoked_at = now() where user_id = auth.uid() and revoked_at is null;
  get diagnostics n = row_count;
  return n;
end
$$;

revoke all on function public.lumexa_mcp_connection() from public, anon;
revoke all on function public.lumexa_mcp_disconnect() from public, anon;
grant execute on function public.lumexa_mcp_connection() to authenticated;
grant execute on function public.lumexa_mcp_disconnect() to authenticated;

comment on function public.lumexa_mcp_connection() is 'Website: is the signed-in user connected to Claude (live token)? {connected, last_used_at, clients}';
comment on function public.lumexa_mcp_disconnect() is 'Website: revoke the signed-in user''s Claude connection.';
