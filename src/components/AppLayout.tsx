import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Upload, FileInput, Search, Microscope, MessageSquare, LogOut, Menu, X,
  Rocket, Box, Code2, Cpu, CreditCard, Layers,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
}

// The groups follow the brand line: Design. Simulate. Innovate.
const navGroups: { heading?: string; items: NavItem[] }[] = [
  {
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/project-plan', icon: Rocket, label: 'Project Plan' },
    ],
  },
  {
    heading: 'Design',
    items: [
      { to: '/parts', icon: Box, label: 'Parts & Materials' },
      { to: '/import-design', icon: FileInput, label: 'CAD Analysis' },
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
      { to: '/code-section', icon: Code2, label: 'Code Section' },
      { to: '/ic-wire', icon: Cpu, label: 'IC & Wire' },
      { to: '/chat', icon: MessageSquare, label: 'AI Coach' },
    ],
  },
];

const footerItems: NavItem[] = [{ to: '/pricing', icon: CreditCard, label: 'Pricing' }];

function SidebarLink({ to, icon: Icon, label }: NavItem) {
  // Colours for .nav-btn live in src/index.css (--nav / --nav-text): neon pastel in dark, neon green in light.
  return (
    <NavLink to={to} end={to === '/'} className="nav-btn">
      <Icon className="h-[18px] w-[18px]" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const { user, signOut } = useAuth();
  const email = user?.email ?? '';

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

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {navGroups.map((group, i) => (
          <div key={group.heading ?? i} className="space-y-1.5">
            {group.heading && (
              <p className="px-3 pb-0.5 text-xs font-semibold text-muted-foreground">{group.heading}</p>
            )}
            {group.items.map((item) => (
              <SidebarLink key={item.to} {...item} />
            ))}
          </div>
        ))}
      </nav>

      <div className="space-y-3 border-t border-sidebar-border p-3">
        {footerItems.map((item) => (
          <SidebarLink key={item.to} {...item} />
        ))}

        <ThemeToggle variant="segmented" />

        <div className="flex items-center gap-2 rounded-lg px-1 pt-1">
          <div
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary"
          >
            {(email[0] ?? 'D').toUpperCase()}
          </div>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={email}>
            {email || 'Signed in'}
          </span>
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

  // Close the mobile drawer on navigation
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  // Close on outside click and on Escape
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
        <SidebarContent />
      </aside>

      {/* Mobile / tablet: top bar + slide-in drawer */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/85 px-3 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>
        <NavLink to="/" aria-label="Dynaxor home">
          <Logo variant="mark" className="h-9" />
        </NavLink>
        <ThemeToggle />
      </header>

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
        <SidebarContent onClose={() => setMenuOpen(false)} />
      </div>

      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-7xl p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
