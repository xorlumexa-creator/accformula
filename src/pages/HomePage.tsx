import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Flame, FolderPlus, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProjects } from '@/hooks/useProjects';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import Logo from '@/components/Logo';
import ConnectClaudeCard from '@/components/ConnectClaudeCard';

export const PHASES = ['Planning', 'Design', 'Analysis', 'Code', 'Assembly', 'Testing'];

interface Streak { current_streak: number; longest_streak: number; last_active_date: string | null }

function timeAgo(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { projects, projectsLoading, profile, enterProject, leaveProject } = useProjects();
  const [streak, setStreak] = useState<Streak>({ current_streak: 0, longest_streak: 0, last_active_date: null });

  // Home is the "no project open" mode, so the menu goes back to its short version.
  useEffect(() => { leaveProject(); }, [leaveProject]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const today = new Date().toISOString().split('T')[0];
      const { data: existing } = await supabase.from('user_streaks').select('*').eq('user_id', user.id).maybeSingle();
      if (!existing) {
        await supabase.from('user_streaks').insert({ user_id: user.id, current_streak: 1, longest_streak: 1, last_active_date: today });
        setStreak({ current_streak: 1, longest_streak: 1, last_active_date: today });
        return;
      }
      if (existing.last_active_date === today) { setStreak(existing as Streak); return; }
      const last = existing.last_active_date ? new Date(existing.last_active_date) : null;
      const diffDays = last ? Math.floor((new Date(today).getTime() - last.getTime()) / 86400000) : 999;
      const current = diffDays === 1 ? existing.current_streak + 1 : 1;
      const longest = Math.max(current, existing.longest_streak);
      await supabase.from('user_streaks').update({ current_streak: current, longest_streak: longest, last_active_date: today }).eq('user_id', user.id);
      setStreak({ current_streak: current, longest_streak: longest, last_active_date: today });
    })();
  }, [user]);

  const openProject = (id: string) => { enterProject(id); navigate(`/project/${id}`); };
  const who = profile?.team_name || profile?.name || 'Builder';

  return (
    <div className="space-y-8">
      <div className="reveal flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium">
            {projects.length ? 'Welcome back,' : 'Welcome,'} <span className="text-primary">{who}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projects.length ? 'Pick a project to keep building, or start a new one.' : 'Start by creating your first project.'}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 shadow-sm">
          <Flame className="h-5 w-5 text-orange-500" />
          <span className="text-lg font-bold text-orange-500">{streak.current_streak}</span>
          <span className="text-xs text-muted-foreground">day streak</span>
        </div>
      </div>

      {/* only while Claude is not connected; it disappears for good once it is */}
      <ConnectClaudeCard />

      {projectsLoading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="shimmer h-44 rounded-2xl border border-border bg-card" />)}
        </div>
      )}

      {!projectsLoading && projects.length === 0 && (
        <div className="reveal flex flex-col items-center justify-center gap-6 rounded-3xl border border-dashed border-border bg-card/60 px-6 py-16 text-center" style={{ '--i': 1 } as React.CSSProperties}>
          <Logo variant="mark" className="h-28" />
          <div>
            <h2 className="text-2xl font-medium">No projects yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Tell Dynaxor what you want to build. It will interview you, then create the plan, parts list and tasks.
            </p>
          </div>
          <Button size="lg" onClick={() => navigate('/new-project')} className="press gap-2">
            <Plus className="h-5 w-5" /> Add project
          </Button>
        </div>
      )}

      {!projectsLoading && projects.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p, i) => {
            const progress = p.progress_percent ?? 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => openProject(p.id)}
                className="reveal lift press group flex flex-col rounded-2xl border border-border bg-card p-5 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ '--i': i + 1 } as React.CSSProperties}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-xl font-medium">{p.project_name}</h3>
                    <p className="truncate text-xs text-muted-foreground">{p.category || 'Project'} · updated {timeAgo(p.updated_at)}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                    {PHASES[(p.current_phase || 1) - 1] ?? 'Planning'}
                  </span>
                </div>
                <p className="mb-4 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">{p.description || 'No description yet.'}</p>
                <div className="mt-auto">
                  <div className="h-2 overflow-hidden rounded-full bg-border">
                    <div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{progress}% complete</span>
                    <span className="inline-flex items-center gap-1 font-medium text-primary transition-transform group-hover:translate-x-1">
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => navigate('/new-project')}
            className="reveal lift press flex min-h-[11rem] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-transparent p-5 text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ '--i': projects.length + 1 } as React.CSSProperties}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FolderPlus className="h-6 w-6" />
            </span>
            <span className="font-display text-lg font-medium">Add project</span>
            <span className="flex items-center gap-1 text-xs"><Sparkles className="h-3.5 w-3.5" /> Chat to create the plan</span>
          </button>
        </div>
      )}

    </div>
  );
}
