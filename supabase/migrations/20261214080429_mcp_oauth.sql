-- OAuth state of the lumexa-mcp Edge Function (the Claude connector's front door).  ADDITIVE ONLY.
-- Only the function (service role) touches these tables: RLS is enabled WITHOUT policies and every privilege is revoked from anon / authenticated.
-- Codes and tokens are stored as SHA-256 hashes only; the plaintext values exist only in the connector.

create table if not exists public.mcp_oauth_codes (
  code_hash       text primary key,
  client_id       text not null,
  redirect_uri    text not null,
  code_challenge  text not null,
  scope           text not null default 'mcp',
  expires_at      timestamptz not null,
  used            boolean not null default false,
  created_at      timestamptz not null default now()
);

create table if not exists public.mcp_oauth_tokens (
  id                  uuid primary key,
  access_hash         text not null unique,
  refresh_hash        text not null unique,
  client_id           text not null,
  scope               text not null default 'mcp',
  access_expires_at   timestamptz not null,
  refresh_expires_at  timestamptz not null,
  revoked_at          timestamptz,
  created_at          timestamptz not null default now()
);

create index if not exists mcp_oauth_tokens_client_idx  on public.mcp_oauth_tokens (client_id) where revoked_at is null;
create index if not exists mcp_oauth_tokens_refresh_exp on public.mcp_oauth_tokens (refresh_expires_at);
create index if not exists mcp_oauth_codes_exp          on public.mcp_oauth_codes (expires_at);

alter table public.mcp_oauth_codes  enable row level security;
alter table public.mcp_oauth_tokens enable row level security;
revoke all on table public.mcp_oauth_codes  from anon, authenticated;
revoke all on table public.mcp_oauth_tokens from anon, authenticated;

comment on table public.mcp_oauth_codes  is 'Authorization codes (hashed, 60 s, single use) of the lumexa-mcp Edge Function. Service role only.';
comment on table public.mcp_oauth_tokens is 'Access / refresh tokens (hashed) of the lumexa-mcp Edge Function. Revoke everything: update public.mcp_oauth_tokens set revoked_at = now() where revoked_at is null. Service role only.';
