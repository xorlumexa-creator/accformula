import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import Logo from '@/components/Logo';
import LoadingScreen from '@/components/LoadingScreen';
import ThemeToggle from '@/components/ThemeToggle';
import VerifyEmailScreen from '@/components/VerifyEmailScreen';
import {
  RECENT_START_MS, approvalMessage, browserStorage, clearConnectReq, functionBase, isSafeRedirect, isValidConnectReq, readState, saveConnectReq,
} from '@/lib/claudeConnector';

interface RequestInfo { client_name: string; redirect_host: string; loopback: boolean }

/** Claude has just sent the person here (Edge Function -> /connect-claude?req=...). They must be signed in before they can allow anything. */
export default function ConnectClaudePage() {
  const { user, loading, signOut } = useAuth();
  const [params] = useSearchParams();
  const req = params.get('req');

  if (loading) return <LoadingScreen message="Opening Dynaxor" />;
  if (!isValidConnectReq(req)) {
    return (
      <Shell>
        <Problem title="This link is not valid" text="Go back to Claude and add the Dynaxor connector again." />
      </Shell>
    );
  }
  if (!user) return <SignInFirst req={req} />;
  if (!user.email_confirmed_at) {
    return <VerifyFirst req={req} email={user.email ?? ''} onBack={signOut} />;
  }
  return <Consent req={req} userId={user.id} />;
}

/** Remember the request, sign in as usual, and the app brings the person back here (see ProtectedRoute). */
function SignInFirst({ req }: { req: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    saveConnectReq(browserStorage(), req, Date.now());
    navigate('/auth', { replace: true });
  }, [req, navigate]);
  return <LoadingScreen message="Taking you to sign in" />;
}

function VerifyFirst({ req, email, onBack }: { req: string; email: string; onBack: () => void }) {
  useEffect(() => { saveConnectReq(browserStorage(), req, Date.now()); }, [req]);
  return <VerifyEmailScreen email={email} onBack={onBack} backLabel="Sign out" />;
}

function Consent({ req, userId }: { req: string; userId: string }) {
  const navigate = useNavigate();
  const base = functionBase(import.meta.env.VITE_SUPABASE_URL);
  const [info, setInfo] = useState<RequestInfo | null>(null);
  const [loadError, setLoadError] = useState<{ text: string; retry: boolean } | null>(null);
  const [busy, setBusy] = useState<'allow' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // We are back from signing in: the remembered request has done its job (leaving it would bounce Cancel straight back here).
  useEffect(() => { clearConnectReq(browserStorage()); }, []);

  useEffect(() => {
    if (!base) { setLoadError({ text: 'Dynaxor is not set up for Claude on this site yet.', retry: false }); return; }
    const ctl = new AbortController();
    setInfo(null); setLoadError(null);
    (async () => {
      try {
        const r = await fetch(`${base}/authorize/request?req=${encodeURIComponent(req)}`, { signal: ctl.signal, headers: { accept: 'application/json' } });
        if (!r.ok) { setLoadError({ text: approvalMessage(r.status), retry: r.status >= 500 }); return; }
        const j = await r.json() as Partial<RequestInfo>;
        if (typeof j.client_name !== 'string' || typeof j.redirect_host !== 'string') { setLoadError({ text: approvalMessage(500), retry: true }); return; }
        setInfo({ client_name: j.client_name, redirect_host: j.redirect_host, loopback: j.loopback === true });
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') setLoadError({ text: 'Could not reach the connection service. Check your internet and try again.', retry: true });
      }
    })();
    return () => ctl.abort();
  }, [base, req, attempt]);

  const answer = async (approve: boolean) => {
    if (!base || busy) return;
    setBusy(approve ? 'allow' : 'cancel');
    setError(null);
    try {
      // a fresh session, not the one from when the page opened (it may have been renewed since)
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError(approvalMessage(401)); setBusy(null); return; }
      const r = await fetch(`${base}/authorize/approve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ req, approve }),
      });
      const j = await r.json().catch(() => ({})) as { redirect_to?: unknown; error?: unknown };
      if (!r.ok || !isSafeRedirect(j.redirect_to)) {
        setError(approvalMessage(r.ok ? 500 : r.status, typeof j.error === 'string' ? j.error : undefined));
        setBusy(null);
        return;
      }
      // Back to Claude (the page stays on "busy" while the browser leaves)
      window.location.assign(j.redirect_to);
    } catch {
      setError('Could not reach the connection service. Check your internet and try again.');
      setBusy(null);
    }
  };

  const startedHere = (() => {
    const s = readState(browserStorage(), userId).started;
    return s !== undefined && Date.now() - s < RECENT_START_MS;
  })();

  if (loadError) {
    return (
      <Shell>
        <Problem title="Cannot continue" text={loadError.text} />
        <div className="mt-6 flex justify-center gap-2">
          {loadError.retry && <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
          <Button variant="outline" onClick={() => navigate('/', { replace: true })}>Go to Dynaxor</Button>
        </div>
      </Shell>
    );
  }
  if (!info) return <LoadingScreen message="Checking the request" />;

  return (
    <Shell>
      <div className="animate-pop mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
        <ShieldCheck className="h-7 w-7 text-primary" />
      </div>
      <h1 className="mt-5 text-center text-2xl font-semibold">Allow Claude to use Dynaxor?</h1>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{info.client_name}</span> wants to design parts and run simulations in Dynaxor for you.
      </p>

      <dl className="mt-6 divide-y divide-border rounded-xl border border-border text-sm">
        <Row term="Asking" detail={info.client_name} />
        <Row term="Returns to" detail={info.redirect_host} />
        <Row term="Can do" detail="Design parts, run the solvers, read results" />
      </dl>

      {info.loopback && (
        <Warning>
          This request comes from an app running on your own computer, not from claude.ai. Only continue if you started it yourself.
        </Warning>
      )}
      {!startedHere && (
        <Warning>
          You did not start this from the Connect to Claude button. Only continue if you just added Dynaxor in Claude yourself.
        </Warning>
      )}

      {error && <p role="alert" className="mt-4 text-center text-sm text-destructive">{error}</p>}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="outline" disabled={busy !== null} onClick={() => answer(false)}>
          {busy === 'cancel' && <Loader2 className="h-4 w-4 animate-spin" />} Cancel
        </Button>
        <Button disabled={busy !== null} onClick={() => answer(true)} className="press">
          {busy === 'allow' && <Loader2 className="h-4 w-4 animate-spin" />} Allow
        </Button>
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        You can stop this any time by removing the connector in Claude.
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="absolute right-4 top-4" />
      <main className="animate-page-in w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg">
        <Logo className="mx-auto mb-6 h-16" />
        {children}
      </main>
    </div>
  );
}

function Problem({ title, text }: { title: string; text: string }) {
  return (
    <div className="text-center">
      <XCircle className="mx-auto h-10 w-10 text-destructive" />
      <h1 className="mt-4 text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function Row({ term, detail }: { term: string; detail: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{detail}</dd>
    </div>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" className="mt-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
