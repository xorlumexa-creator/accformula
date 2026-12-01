import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Box, Cpu, ShoppingCart } from 'lucide-react';
import { useProjects } from '@/hooks/useProjects';
import { supabase } from '@/integrations/supabase/client';
import LoadingScreen from '@/components/LoadingScreen';
import { PHASES } from '@/pages/HomePage';

interface Macro { id: string; name: string; purpose: string | null; subsystem: string | null; status: string | null }
interface Elec { id: string; component_name: string; model_recommendation: string | null; where_to_buy: string | null; price: number | null; quantity: number | null; purpose: string | null }
interface Task { id: string; phase: number | null; status: string | null }

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}

export default function PlanPage() {
  const { activeProjectId } = useProjects();
  const [project, setProject] = useState<any>(null);
  const [macros, setMacros] = useState<Macro[]>([]);
  const [elec, setElec] = useState<Elec[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeProjectId) return;
    setLoading(true);
    (async () => {
      const [p, m, e, t] = await Promise.all([
        supabase.from('projects').select('*').eq('id', activeProjectId).maybeSingle(),
        supabase.from('project_macro_parts').select('id,name,purpose,subsystem,status').eq('project_id', activeProjectId).order('sort_order'),
        supabase.from('project_electronics').select('id,component_name,model_recommendation,where_to_buy,price,quantity,purpose').eq('project_id', activeProjectId).order('sort_order'),
        supabase.from('project_tasks').select('id,phase,status').eq('project_id', activeProjectId),
      ]);
      setProject(p.data); setMacros((m.data ?? []) as Macro[]); setElec((e.data ?? []) as Elec[]); setTasks((t.data ?? []) as Task[]);
      setLoading(false);
    })();
  }, [activeProjectId]);

  const currency = project?.budget_currency || 'USD';
  const total = useMemo(() => elec.reduce((s, x) => s + Number(x.price ?? 0) * Number(x.quantity ?? 1), 0), [elec]);
  const phases = useMemo(() => PHASES.map((name, i) => {
    const list = tasks.filter((t) => (t.phase ?? 1) === i + 1);
    return { name, total: list.length, done: list.filter((t) => t.status === 'Complete').length };
  }).filter((p) => p.total > 0), [tasks]);

  if (loading || !project) return <LoadingScreen fullScreen={false} message="Loading plan" />;

  const facts: [string, string | null][] = [
    ['Purpose', project.purpose], ['Budget', project.budget_range], ['Environment', project.environment],
    ['Power', project.power_source], ['Control', project.control_method], ['Microcontroller', project.microcontroller],
    ['Target size', project.target_size], ['Target weight', project.target_weight],
  ];

  return (
    <div className="space-y-8">
      <header className="reveal">
        <h1 className="text-3xl font-medium">Plan</h1>
        <p className="mt-1 text-sm text-muted-foreground">{project.project_name}: the build plan Dynaxor created from your interview.</p>
      </header>

      <section className="reveal grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm sm:grid-cols-2" style={{ '--i': 1 } as React.CSSProperties}>
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><p className="text-xs text-muted-foreground">{k}</p><p className="text-sm font-medium">{v}</p></div>
        ))}
      </section>

      {phases.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium">Timeline</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {phases.map((p, i) => (
              <div key={p.name} className="reveal rounded-xl border border-border bg-card p-4" style={{ '--i': i + 2 } as React.CSSProperties}>
                <div className="flex items-baseline justify-between"><p className="font-display text-lg font-medium">{p.name}</p><span className="text-xs tabular-nums text-muted-foreground">{p.done}/{p.total}</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xl font-medium"><Box className="h-5 w-5 text-primary" /> Assemblies</h2>
          <Link to="/parts" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Open parts <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {macros.map((m, i) => (
            <div key={m.id} className="reveal rounded-xl border border-border bg-card p-4" style={{ '--i': i + 2 } as React.CSSProperties}>
              <div className="flex items-start justify-between gap-2"><p className="font-display text-lg font-medium">{m.name}</p>{m.subsystem && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{m.subsystem}</span>}</div>
              <p className="mt-1 text-sm text-muted-foreground">{m.purpose}</p>
            </div>
          ))}
          {macros.length === 0 && <p className="text-sm text-muted-foreground">No assemblies yet.</p>}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xl font-medium"><Cpu className="h-5 w-5 text-primary" /> Electronics</h2>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><ShoppingCart className="h-4 w-4" /> Estimated total <span className="data-display font-semibold text-foreground">{money(total, currency)}</span></p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr><th className="p-3 font-medium">Component</th><th className="p-3 font-medium">Model</th><th className="p-3 text-right font-medium">Qty</th><th className="p-3 text-right font-medium">Price</th></tr></thead>
            <tbody>
              {elec.map((x) => (
                <tr key={x.id} className="border-t border-border/70">
                  <td className="p-3 font-medium">{x.component_name}<p className="text-xs font-normal text-muted-foreground">{x.purpose}</p></td>
                  <td className="p-3 text-muted-foreground">{x.model_recommendation}</td>
                  <td className="p-3 text-right tabular-nums">{x.quantity ?? 1}</td>
                  <td className="p-3 text-right tabular-nums">{money(Number(x.price ?? 0), currency)}</td>
                </tr>
              ))}
              {elec.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No electronics listed.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
