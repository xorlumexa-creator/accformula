-- Macro-part verification results: one row per verification run of a macro part, one row per micro part in it.
-- ADDITIVE ONLY: creates two tables, one view and one function; changes nothing that exists.
-- NOT APPLIED to any project by the backend repo - review it, then apply it yourself (supabase db push / SQL editor / Supabase MCP apply_migration).
-- Writes come from the backend runner with the service role (like part_design_jobs); signed-in users can only read and delete their own rows.

create table if not exists public.macro_verifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  project_id      uuid not null,
  macro_part_id   uuid references public.project_macro_parts(id) on delete cascade,
  verdict         text not null check (verdict in ('PASS', 'FAIL', 'INCOMPLETE')),
  coverage        jsonb not null default '{}'::jsonb,      -- parts / tested / passed / failed / not_tested / solver_verified / assumed_load_case ...
  blocking        jsonb not null default '[]'::jsonb,      -- what stops a PASS, one entry per part
  next_actions    jsonb not null default '[]'::jsonb,
  report          jsonb,                                   -- the full roll-up returned by POST /verify-macro-async
  backend_job_id  text,
  seconds         numeric,
  created_at      timestamptz not null default now()
);

create table if not exists public.micro_part_verifications (
  id               uuid primary key default gen_random_uuid(),
  verification_id  uuid not null references public.macro_verifications(id) on delete cascade,
  user_id          uuid not null,
  project_id       uuid not null,
  part_id          uuid references public.project_parts(id) on delete cascade,   -- null for a part that only existed in the request
  part_name        text not null,
  class            text,                                   -- designed | purchased | wire
  status           text not null check (status in ('PASS', 'FAIL', 'ERROR', 'NOT_TESTED', 'NOT_TESTABLE')),
  real_solver      boolean not null default false,         -- true only when a Code_Aster (or other FEM) test actually ran
  plan_source      text,                                   -- supplied | embedded in script | default-assumed | none
  material_used    text,
  min_safety_factor numeric,
  reasons          jsonb not null default '[]'::jsonb,
  record           jsonb not null,                         -- the complete per-part record (tests, assumed load case, material warning, ...)
  created_at       timestamptz not null default now()
);

create index if not exists macro_verifications_macro_idx on public.macro_verifications (macro_part_id, created_at desc);
create index if not exists macro_verifications_user_idx  on public.macro_verifications (user_id);
create index if not exists micro_part_verifications_part_idx on public.micro_part_verifications (part_id, created_at desc);
create index if not exists micro_part_verifications_run_idx  on public.micro_part_verifications (verification_id);
create index if not exists micro_part_verifications_user_idx on public.micro_part_verifications (user_id);

alter table public.macro_verifications      enable row level security;
alter table public.micro_part_verifications enable row level security;

create policy "Users can view own macro verifications"  on public.macro_verifications      for select using (auth.uid() = user_id);
create policy "Users can delete own macro verifications" on public.macro_verifications     for delete using (auth.uid() = user_id);
create policy "Users can view own micro part verifications"   on public.micro_part_verifications for select using (auth.uid() = user_id);
create policy "Users can delete own micro part verifications" on public.micro_part_verifications for delete using (auth.uid() = user_id);

-- Latest verification of every micro part (RLS of the caller applies).
create or replace view public.latest_micro_part_verification with (security_invoker = true) as
  select distinct on (part_id) *
  from public.micro_part_verifications
  where part_id is not null
  order by part_id, created_at desc;

-- The request body for POST /verify-macro-async (or the MCP tool verify_macro_part) for one macro part: every micro part, with the load case of its latest design job.
-- Runs with the caller's rights, so row level security decides what is visible.
create or replace function public.build_macro_verify_spec(p_macro_part_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'macro_id', m.id,
    'macro_name', m.name,
    'parts', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'part_id', p.id,
               'part_name', p.part_name,
               'script', p.cad_script,
               'material', p.material,
               'manufacturing_method', p.manufacturing_method,
               'housed_components', p.housed_components,
               'required_tests', p.required_tests,
               'force_n', j.force_n,
               'force_dir', j.force_dir,
               'test_plan', j.test_plan
             )) order by p.sort_order, p.created_at)
      from public.project_parts p
      left join lateral (
        select d.force_n, d.force_dir, d.test_plan
        from public.part_design_jobs d
        where d.part_id = p.id
        order by d.created_at desc
        limit 1
      ) j on true
      where p.macro_part_id = m.id
    ), '[]'::jsonb)
  )
  from public.project_macro_parts m
  where m.id = p_macro_part_id
$$;
