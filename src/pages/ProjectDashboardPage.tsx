import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Box, CheckCircle2, ChevronRight, ClipboardList, Circle, Clock, Code2, Cpu, Layers, MessageSquare, Microscope, Search,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProjects } from '@/hooks/useProjects';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import LoadingScreen from '@/components/LoadingScreen';
import AdSenseBanner from '@/components/AdSenseBanner';
import { PHASES } from '@/pages/HomePage';

interface Task { id: string; task_number: number; title: string; estimated_hours: number | null; status: string | null; phase: number | null }

const links = [
  { to: '/plan', icon: ClipboardList, label: 'Plan' },
  { to: '/parts', icon: Box, label: 'Parts' },
  { to: '/import-design', icon: Search, label: 'CAD Analysis' },
  { to: '/assembly-studio', icon: Layers, label: 'Assembly' },
  { to: '/fea', icon: Microscope, label: 'FEA' },
  { to: '/ic-wire', icon: Cpu, label: 'IC & Wire' },
  { to: '/code-section', icon: Code2, label: 'Code' },
  { to: '/chat', icon: MessageSquare, label: 'AI Coach' },
];

function ProgressRing({ value }: { value: number }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-border" />
        <circle
          cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round"
          className="stroke-primary transition-[stroke-dashoffset] duration-1000 ease-out"
          strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">{value}%</span>
    </div>
  );
}

export default function ProjectDashboardPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { enterProject, refresh } = useProjects();
  const [project, setProject] = useState<any>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [counts, setCounts] = useState({ assemblies: 0, components: 0 });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user || !projectId) return;
    const { data: proj } = await supabase.from('projects').select('*').eq('id', projectId).eq('user_id', user.id).maybeSingle();
    if (!proj) {
      toast({ title: 'That project was not found.', variant: 'destructive' });
      navigate('/', { replace: true });
      return;
    }
    setProject(proj);
    enterProject(proj.id);
    const [t, a, e] = await Promise.all([
      supabase.from('project_tasks').select('*').eq('project_id', proj.id).order('sort_order', { ascending: true }),
      supabase.from('project_macro_parts').select('id', { count: 'exact', head: true }).eq('project_id', proj.id),
      supabase.from('project_electronics').select('id', { count: 'exact', head: true }).eq('project_id', proj.id),
    ]);
    setTasks((t.data ?? []) as Task[]);
    setCounts({ assemblies: a.count ?? 0, components: e.count ?? 0 });
    setLoading(false);
  }, [user, projectId, enterProject, navigate, toast]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  const done = tasks.filter((t) => t.status === 'Complete').length;
  const hoursLeft = useMemo(
    () => tasks.filter((t) => t.status !== 'Complete').reduce((s, t) => s + Number(t.estimated_hours ?? 0), 0),
    [tasks],
  );
  const byPhase = useMemo(() => {
    const map = new Map<number, Task[]>();
    tasks.forEach((t) => { const k = t.phase ?? 1; map.set(k, [...(map.get(k) ?? []), t]); });
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [tasks]);

  const toggleTask = async (task: Task) => {
    const next = task.status === 'Complete' ? 'Not Started' : 'Complete';
    const updated = tasks.map((t) => (t.id === task.id ? { ...t, status: next } : t));
    setTasks(updated);
    await supabase.from('project_tasks').update({ status: next }).eq('id', task.id);
    const progress = updated.length ? Math.round((updated.filter((t) => t.status === 'Complete').length / updated.length) * 100) : 0;
    await supabase.from('projects').update({ progress_percent: progress }).eq('id', projectId!);
    setProject((p: any) => (p ? { ...p, progress_percent: progress } : p));
    refresh();
  };

  if (loading || !project) return <LoadingScreen fullScreen={false} message="Opening project" />;

  const progress = project.progress_percent ?? 0;

  return (
    <div className="space-y-8">
      <section className="reveal flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <ProgressRing value={progress} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">
            {project.category || 'Project'} · Phase {project.current_phase || 1}: {PHASES[(project.current_phase || 1) - 1]}
          </p>
          <h1 className="truncate text-3xl font-medium">{project.project_name}</h1>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{project.description || project.purpose}</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Tasks done', value: `${done}/${tasks.length}` },
          { label: 'Hours left', value: `~${hoursLeft}h` },
          { label: 'Assemblies', value: counts.assemblies },
          { label: 'Components', value: counts.components },
        ].map((s, i) => (
          <div key={s.label} className="reveal rounded-xl border border-border bg-card p-4" style={{ '--i': i + 1 } as React.CSSProperties}>
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="data-display mt-1 text-2xl font-semibold">{s.value}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {links.map(({ to, icon: Icon, label }, i) => (
          <Link
            key={to} to={to}
            className="reveal lift press flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ '--i': i + 2 } as React.CSSProperties}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Icon className="h-[18px] w-[18px] text-primary" /></span>
            <span className="flex-1 text-sm font-medium">{label}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-xl font-medium"><Clock className="h-5 w-5 text-primary" /> Tasks</h2>
        {tasks.length === 0 && <p className="text-sm text-muted-foreground">This project has no tasks yet.</p>}
        {byPhase.map(([phase, list]) => (
          <div key={phase} className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Phase {phase}: {PHASES[phase - 1] ?? 'Other'} · {list.filter((t) => t.status === 'Complete').length}/{list.length}
            </p>
            {list.map((task) => {
              const complete = task.status === 'Complete';
              return (
                <button
                  key={task.id} type="button" onClick={() => toggleTask(task)}
                  className="press lift flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {complete
                    ? <CheckCircle2 key="c" className="animate-pop h-5 w-5 shrink-0 text-green-500" />
                    : <Circle key="n" className="h-5 w-5 shrink-0 text-muted-foreground" />}
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${complete ? 'text-muted-foreground line-through' : ''}`}>Task {task.task_number}: {task.title}</p>
                    <p className="text-xs text-muted-foreground">~{task.estimated_hours ?? 0}h</p>
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </section>

      <AdSenseBanner />
    </div>
  );
}
