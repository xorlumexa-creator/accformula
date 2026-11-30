-- Lets a design job ask for CFD + FEA: OpenFOAM flow around the part, the wall pressure/shear transferred onto the
-- CalculiX model, one combined verdict with refinement hints.
--
--   part_design_jobs.cfd_spec = {
--     "flow":     {"velocity_ms": 30, "direction": "+x", "fluid": "air", "quality": "coarse", "n_procs": 4},
--     "fixed":    {"at": "min_z", "normal": "-z"}            -- or a list of such selectors; where the part is held
--     "criteria": {"min_safety_factor": 2, "max_drag_n": 10, "max_deflection_mm": 0.5},   -- optional
--     "load_scale": 1.0                                       -- optional gust / safety multiplier on the fluid loads
--   }
--
-- Jobs without cfd_spec behave exactly as before. poll_job's summary gains `combined` (checks, hints, structure, fluid,
-- coupling assessment, load-transfer diagnostics) and `cfd_used`.
-- Fail fast instead of queueing behind the runner's transactions (a queued ALTER would block the whole table).
set local lock_timeout = '8s';
alter table public.part_design_jobs add column if not exists cfd_spec jsonb;
alter table public.part_design_jobs drop constraint if exists part_design_jobs_cfd_spec_valid;
alter table public.part_design_jobs add constraint part_design_jobs_cfd_spec_valid check (
  cfd_spec is null or (jsonb_typeof(cfd_spec) = 'object' and cfd_spec ? 'flow' and cfd_spec ? 'fixed'
                       and (cfd_spec->'flow') ? 'velocity_ms'));
