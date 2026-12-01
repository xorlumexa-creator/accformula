import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, FolderKanban, LayoutGrid, Plus } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useProjects } from '@/hooks/useProjects';
import { cn } from '@/lib/utils';

/** Lives in the top bar right next to the light/dark button. Tap it to see every project and switch. */
export default function ProjectSwitcher({ className }: { className?: string }) {
  const navigate = useNavigate();
  const { projects, activeProjectId, activeProject, enterProject, leaveProject } = useProjects();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Switch project"
          className={cn(
            'press inline-flex h-9 max-w-[220px] items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground',
            'transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            className,
          )}
        >
          <FolderKanban className="h-4 w-4 shrink-0 text-primary" />
          <span className="hidden truncate sm:inline">{activeProject?.project_name ?? 'Projects'}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72 animate-pop">
        <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">Your projects</DropdownMenuLabel>

        {projects.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">No projects yet. Create your first one below.</p>
        )}

        <div className="max-h-64 overflow-y-auto">
          {projects.map((p) => {
            const active = p.id === activeProjectId;
            return (
              <DropdownMenuItem
                key={p.id}
                onSelect={() => { enterProject(p.id); navigate(`/project/${p.id}`); }}
                className="flex items-center gap-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.project_name}</p>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${p.progress_percent ?? 0}%` }} />
                  </div>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">{p.progress_percent ?? 0}%</span>
                {active && <Check className="h-4 w-4 text-primary" />}
              </DropdownMenuItem>
            );
          })}
        </div>

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { leaveProject(); navigate('/'); }} className="gap-2">
          <LayoutGrid className="h-4 w-4" /> All projects (Home)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/new-project')} className="gap-2 font-medium text-primary">
          <Plus className="h-4 w-4" /> New project
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
