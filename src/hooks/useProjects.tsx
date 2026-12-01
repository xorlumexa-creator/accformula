import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface ProjectSummary {
  id: string;
  project_name: string;
  category: string | null;
  description: string | null;
  current_phase: number | null;
  progress_percent: number | null;
  created_at: string;
  updated_at: string;
}

interface ProjectsContextType {
  projects: ProjectSummary[];
  projectsLoading: boolean;
  profile: any | null;
  /** The project the user has "entered". null = on Home (global menu). */
  activeProjectId: string | null;
  activeProject: ProjectSummary | null;
  /** Enter a project: the menu switches to the project menu and pages scope to it. */
  enterProject: (id: string) => void;
  /** Go back to Home mode (global menu). The last project is remembered. */
  leaveProject: () => void;
  /** The project that was open most recently (used to restore it after a refresh or back-navigation). */
  lastProjectId: string | null;
  refresh: () => Promise<void>;
}

const ProjectsContext = createContext<ProjectsContextType>({
  projects: [],
  projectsLoading: true,
  profile: null,
  activeProjectId: null,
  activeProject: null,
  enterProject: () => {},
  leaveProject: () => {},
  lastProjectId: null,
  refresh: async () => {},
});

const key = (uid: string, kind: 'active' | 'last') => `dynaxor:${kind}:${uid}`;
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* storage blocked: stay in memory */ }
};

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [profile, setProfile] = useState<any | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [activeProjectId, setActive] = useState<string | null>(null);
  const [lastProjectId, setLast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    const [{ data: rows }, { data: prof }] = await Promise.all([
      supabase
        .from('projects')
        .select('id, project_name, category, description, current_phase, progress_percent, created_at, updated_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    ]);
    const list = (rows ?? []) as ProjectSummary[];
    setProjects(list);
    setProfile(prof ?? null);
    // forget remembered ids that no longer exist
    setActive((cur) => (cur && list.some((p) => p.id === cur) ? cur : null));
    setLast((cur) => (cur && list.some((p) => p.id === cur) ? cur : null));
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProjects([]); setProfile(null); setActive(null); setLast(null); setProjectsLoading(false);
      return;
    }
    setActive(read(key(user.id, 'active')));
    setLast(read(key(user.id, 'last')));
    setProjectsLoading(true);
    refresh().finally(() => setProjectsLoading(false));
  }, [user, refresh]);

  const enterProject = useCallback((id: string) => {
    if (!user) return;
    setActive(id); setLast(id);
    write(key(user.id, 'active'), id);
    write(key(user.id, 'last'), id);
  }, [user]);

  const leaveProject = useCallback(() => {
    if (!user) return;
    setActive(null);
    write(key(user.id, 'active'), null);
  }, [user]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const value = useMemo(
    () => ({ projects, projectsLoading, profile, activeProjectId, activeProject, enterProject, leaveProject, lastProjectId, refresh }),
    [projects, projectsLoading, profile, activeProjectId, activeProject, enterProject, leaveProject, lastProjectId, refresh],
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export const useProjects = () => useContext(ProjectsContext);
