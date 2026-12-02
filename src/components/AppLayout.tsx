import { Suspense, useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import {
  Home, Microscope, MessageSquare, LogOut, Menu, X, Box, Code2, Cpu, CreditCard, Layers,
  Search, Upload, MessageCircleHeart, ClipboardList, LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProjects } from '@/hooks/useProjects';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import ProjectSwitcher from '@/components/ProjectSwitcher';
import LoadingScreen from '@/components/LoadingScreen';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  icon: typeof Home;
  label: string;
  end?: boolean;
}
interface NavGroup {
  heading?: string;
  items: NavItem[];
}

// Before any project is open the menu is deliberately short.
const homeMenu: NavGroup[] = [
  {
    items: [
      { to: '/', icon: Home, label: 'Home', end: true },
      { to: '/fea', icon: Microscope, label: 'FEA' },
    ],
  },
];

// Inside a project the groups follow the brand line: Design. Simulate. Innovate.
function projectMenu(projectId: string): NavGroup[] {
  return [
    {
      items: [
        { to: '/', icon: Home, label: 'Home', end: true },
        { to: `/project/${projectId}`, icon: LayoutDashboard, label: 'Dashboard', end: true },
        { to: '/plan', icon: ClipboardList, label: 'Plan' },
      ],
    },
    {
      heading: 'Design',
      items: [
        { to: '/parts', icon: Box, label: 'Parts' },
        { to: '/import-design', icon: Search, label: 'CAD Analysis' },
        { to: '/assembly-studio', icon: Layers, label: 'Assembly' },
        { to: '/assembly', icon: Search, label: 'Inspector' },
      ],
    },
    {
      heading: 'Simulate',
      items: [
        { to: '/fea', icon: Microscope, label: 'FEA' },
        { to: '/upload', icon: Upload, label: 'Telemetry' },
      ],
    },
    {
      heading: 'Innovate',
      items: [
        { to: '/ic-wire', icon: Cpu, label: 'IC & Wire' },
        { to: '/code-section', icon: Code2, label: 'Code' },
        { to: '/chat', icon: MessageSquare, label: 'AI Coach' },
      ],
    },
  ];
}

const footerItems: NavItem[] = [
  { to: '/pricing', icon: CreditCard, label: 'Pricing' },
  { to: '/feedback', icon: MessageCircleHeart, label: 'Feedback' },
];

function SidebarLink({ to, icon: Icon, label, end }: NavItem) {
  // Colours for .nav-btn live in src/index.css (--nav / --nav-text): neon pastel in dark, neon green in light.
  return (
    <NavLink to={to} end={end} className="nav-btn press">
      <Icon className="h-[18px] w-[18px]" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

function SidebarContent({ groups, onClose }: { groups: NavGroup[]; onClose?: () => void }) {
  const { user, signOut } = useAuth();
  const { profile } = useProjects();
  const email = user?.email ?? '';
  const display = profile?.team_name || profile?.name || email;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-3 pt-5">
        <NavLink to="/" aria-label="Dynaxor home" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo className="h-16" />
        </NavLink>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {groups.map((group, i) => (
          <div key={group.heading ?? i} className="space-y-1">
            {group.heading && (
              <p className="px-3 pb-0.5 text-xs font-semibold text-muted-foreground">{group.heading}</p>
            )}
            {group.items.map((item) => (
              <SidebarLink key={item.to} {...item} />
            ))}
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-sidebar-border p-3">
        {footerItems.map((item) => (
          <SidebarLink key={item.to} {...item} />
        ))}

        <div className="flex items-center gap-2 px-1 pt-2">
          <div
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary"
          >
            {(display[0] ?? 'D').toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium" title={display}>{display || 'Signed in'}</p>
            {profile?.account_type && (
              <p className="text-[11px] capitalize text-muted-foreground">{profile.account_type} plan</p>
            )}
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const panelRef = useRef<HTMLDivElement>(null);
  const { projects, activeProjectId } = useProjects();

  // The project dashboard URL wins immediately; other pages follow the project the user entered.
  const dashboardMatch = useMatch('/project/:projectId');
  const projectId = dashboardMatch?.params.projectId ?? activeProjectId;
  const project = projects.find((p) => p.id === projectId) ?? null;
  const groups = projectId && project ? projectMenu(projectId) : homeMenu;

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <div className="min-h-screen">
      {/* Desktop: permanent sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:block">
        <SidebarContent groups={groups} />
      </aside>

      <div className="lg:pl-64">
        {/* Top bar: menu button (mobile) | project switcher + light/dark toggle */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/85 px-3 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="press flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <Menu className="h-[18px] w-[18px]" />
            </button>
            <NavLink to="/" aria-label="Dynaxor home" className="lg:hidden">
              <Logo variant="mark" className="h-9" />
            </NavLink>
            <p className="hidden min-w-0 truncate text-sm text-muted-foreground lg:block">
              {project ? (
                <>Project <span className="mx-1 text-border">/</span> <span className="font-medium text-foreground">{project.project_name}</span></>
              ) : (
                'All projects'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ProjectSwitcher />
            <ThemeToggle />
          </div>
        </header>

        {/* Mobile / tablet drawer */}
        <div
          aria-hidden
          onClick={() => setMenuOpen(false)}
          className={cn(
            'fixed inset-0 z-[70] bg-black/50 transition-opacity duration-200 lg:hidden',
            menuOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
          )}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          className={cn(
            'fixed inset-y-0 left-0 z-[80] w-[280px] border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl',
            'transition-transform duration-200 ease-out motion-reduce:transition-none lg:hidden',
            menuOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <SidebarContent groups={groups} onClose={() => setMenuOpen(false)} />
        </div>

        <main className="mx-auto w-full max-w-7xl p-4 md:p-6">
          {/* keyed so every route (or project) change replays the zoom-in transition */}
          <div key={`${location.pathname}:${projectId ?? ''}`} className="animate-page-in">
            <Suspense fallback={<LoadingScreen fullScreen={false} message="Loading page" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
