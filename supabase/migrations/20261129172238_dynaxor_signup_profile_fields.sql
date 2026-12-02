-- Dynaxor sign-up details (additive: existing rows and columns are untouched)
alter table public.profiles
  add column if not exists email text,
  add column if not exists account_type text,
  add column if not exists team_name text,
  add column if not exists location_label text,
  add column if not exists location_lat double precision,
  add column if not exists location_lng double precision,
  add column if not exists cad_knowledge text,
  add column if not exists profession text,
  add column if not exists use_reason text,
  add column if not exists signup_completed_at timestamptz;

alter table public.profiles
  add constraint profiles_account_type_check check (account_type is null or account_type in ('individual','team')),
  add constraint profiles_cad_knowledge_check check (cad_knowledge is null or cad_knowledge in ('none','beginner','intermediate','advanced')),
  add constraint profiles_use_reason_check check (use_reason is null or use_reason in ('startup','work','hobby','experience'));

-- Sign-up trigger: copy the details the sign-up form sends (user metadata) into the profile.
-- Optional details can never block an account from being created: on any error a minimal profile is stored instead.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := case when m->>'account_type' in ('individual','team') then m->>'account_type' end;
  v_cad  text := case when m->>'cad_knowledge' in ('none','beginner','intermediate','advanced') then m->>'cad_knowledge' end;
  v_use  text := case when m->>'use_reason' in ('startup','work','hobby','experience') then m->>'use_reason' end;
  v_lat  double precision := case when m->>'location_lat' ~ '^-?[0-9]+(\.[0-9]+)?$' then (m->>'location_lat')::double precision end;
  v_lng  double precision := case when m->>'location_lng' ~ '^-?[0-9]+(\.[0-9]+)?$' then (m->>'location_lng')::double precision end;
  v_name text := coalesce(nullif(trim(m->>'name'), ''), nullif(trim(m->>'team_name'), ''), split_part(coalesce(new.email, ''), '@', 1), '');
begin
  insert into public.profiles (
    user_id, name, email, account_type, team_name, location_label, location_lat, location_lng, gps_location, country,
    cad_knowledge, experience_level, profession, occupation, use_reason, primary_purpose, signup_completed_at
  ) values (
    new.id, v_name, new.email, v_type, left(nullif(trim(m->>'team_name'), ''), 120),
    left(nullif(trim(m->>'location_label'), ''), 160), v_lat, v_lng,
    case when v_lat is not null and v_lng is not null then round(v_lat::numeric, 4) || ', ' || round(v_lng::numeric, 4) end,
    left(nullif(trim(m->>'country'), ''), 80),
    v_cad, case v_cad when 'none' then 'beginner' else v_cad end,
    left(nullif(trim(m->>'profession'), ''), 80), left(nullif(trim(m->>'profession'), ''), 80),
    v_use,
    case v_use when 'startup' then 'Startup / commercial product' when 'work' then 'Work project'
               when 'hobby' then 'Personal hobby project' when 'experience' then 'Gaining experience' end,
    case when v_type is not null then now() end
  );
  return new;
exception when others then
  insert into public.profiles (user_id, name) values (new.id, coalesce(split_part(coalesce(new.email, ''), '@', 1), ''));
  return new;
end;
$$;
