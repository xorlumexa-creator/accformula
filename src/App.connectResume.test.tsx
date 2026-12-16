import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Only the routing in App.tsx is under test, so everything heavy is replaced by a label.
const auth: { current: { user: unknown; loading: boolean; signOut: () => void } } = { current: { user: null, loading: false, signOut: vi.fn() } };
vi.mock('./hooks/useAuth', () => ({ AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useAuth: () => auth.current }));
vi.mock('./hooks/useProjects', () => ({ ProjectsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useProjects: () => ({}) }));
vi.mock('./context/TelemetryContext', () => ({ TelemetryProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('./components/theme-provider', () => ({ ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null }));
vi.mock('@/components/ui/sonner', () => ({ Toaster: () => null }));
vi.mock('./components/AppLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  return { default: () => <div data-testid="layout"><Outlet /></div> };
});
vi.mock('./components/LoadingScreen', () => ({ default: () => <div>LOADING</div> }));
vi.mock('./components/VerifyEmailScreen', () => ({ default: () => <div>VERIFY</div> }));
vi.mock('./pages/LandingPage', () => ({ default: () => <div>LANDING</div> }));
vi.mock('./pages/AuthPage', () => ({ default: () => <div>AUTH</div> }));
vi.mock('./pages/HomePage', () => ({ default: () => <div>HOME</div> }));
vi.mock('./pages/ConnectClaudePage', () => ({ default: () => <div>CONSENT {window.location.search}</div> }));
vi.mock('./pages/NewProjectPage', () => ({ default: () => null }));
vi.mock('./pages/ProjectDashboardPage', () => ({ default: () => null }));
vi.mock('./pages/PlanPage', () => ({ default: () => null }));
vi.mock('./pages/FeedbackPage', () => ({ default: () => null }));
vi.mock('./pages/PricingPage', () => ({ default: () => null }));
vi.mock('./pages/NotFound', () => ({ default: () => null }));

import App from './App';

const REQ = 'lmx_rq_' + 'c'.repeat(32);
const KEY = 'lumexa.claude.connectReq';
const VERIFIED = { id: 'u1', email: 'a@b.co', email_confirmed_at: '2026-12-01T00:00:00Z' };

beforeEach(() => { localStorage.clear(); auth.current = { user: VERIFIED, loading: false, signOut: vi.fn() }; window.history.pushState({}, '', '/'); });
afterEach(cleanup);

describe('App: returning to a Claude approval after signing in', () => {
  it('signed in at Home with a fresh remembered request -> goes to the approval page with it', async () => {
    localStorage.setItem(KEY, JSON.stringify({ req: REQ, at: Date.now() }));
    render(<App />);
    expect(await screen.findByText(`CONSENT ?req=${REQ}`)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/connect-claude');
  });

  it('a normal visit still shows Home', async () => {
    render(<App />);
    expect(await screen.findByText('HOME')).toBeInTheDocument();
  });

  it('an old remembered request is ignored', async () => {
    localStorage.setItem(KEY, JSON.stringify({ req: REQ, at: Date.now() - 11 * 60 * 1000 }));
    render(<App />);
    expect(await screen.findByText('HOME')).toBeInTheDocument();
  });

  it('signed out visitors still get the landing page, not the approval page', async () => {
    auth.current = { user: null, loading: false, signOut: vi.fn() };
    localStorage.setItem(KEY, JSON.stringify({ req: REQ, at: Date.now() }));
    render(<App />);
    expect(await screen.findByText('LANDING')).toBeInTheDocument();
  });

  it('unverified accounts see the verify screen first', async () => {
    auth.current = { user: { ...VERIFIED, email_confirmed_at: null }, loading: false, signOut: vi.fn() };
    localStorage.setItem(KEY, JSON.stringify({ req: REQ, at: Date.now() }));
    render(<App />);
    expect(await screen.findByText('VERIFY')).toBeInTheDocument();
  });

  it('opening /connect-claude directly reaches the approval page', async () => {
    window.history.pushState({}, '', `/connect-claude?req=${REQ}`);
    render(<App />);
    expect(await screen.findByText(`CONSENT ?req=${REQ}`)).toBeInTheDocument();
  });
});
