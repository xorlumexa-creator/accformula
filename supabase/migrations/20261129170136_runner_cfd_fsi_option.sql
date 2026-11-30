-- cfd_spec may now carry "fsi" options for two-way coupling; submit_job forwards them to /cfd-analyze-async.
--   "cfd_spec": {"flow": {"solver": "openfoam", "coupling": "two_way", ...}, "fixed": {...}, "fsi": {"max_iterations": 12, "tol_disp": 0.001}}
-- flow.solver: openfoam (default) | su2 (aerodynamics);  flow.coupling: one_way (default) | two_way (OpenFOAM + CalculiX through preCICE).
-- The live submit_job is patched in place with an anchored replace; the migration aborts, changing nothing, if its text is not as expected.
set local lock_timeout = '8s';
do $do$
declare d text; nd text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'lumexa_runner' and p.proname = 'submit_job';
  if d is null then raise exception 'lumexa_runner.submit_job() not found'; end if;
  if position('cfd_spec->''fsi''' in d) > 0 then return; end if;                -- already patched
  nd := replace(d, '|| ''&load_scale='' || coalesce(j.cfd_spec->>''load_scale'', ''1'');',
                   '|| ''&load_scale='' || coalesce(j.cfd_spec->>''load_scale'', ''1'')'
                   || E'\n      || ''&fsi='' || lumexa_runner.urlencode(coalesce(j.cfd_spec->''fsi'', ''{}''::jsonb)::text);');
  if nd = d or position('cfd_spec->''fsi''' in nd) = 0 then
    raise exception 'lumexa_runner.submit_job() has an unexpected shape; not patched';
  end if;
  execute nd;
end $do$;
