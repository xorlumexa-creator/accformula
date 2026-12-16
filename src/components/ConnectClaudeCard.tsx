import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy, Loader2, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useClaudeConnection } from '@/hooks/useClaudeConnection';
import { CLAUDE_CONNECTORS_URL, mcpUrl } from '@/lib/claudeConnector';
import { copyText } from '@/lib/copyText';
import { cn } from '@/lib/utils';

interface Props {
  /** Defaults to the app's own Supabase address (VITE_SUPABASE_URL). Only tests pass it. */
  supabaseUrl?: string;
}

/**
 * "Connect to Claude" on the Home page.
 * Shown only while this account has no live Claude connection. Once connected it is not rendered at all (and, because the last
 * answer is remembered per person, it does not flash on the next visit either).
 */
export default function ConnectClaudeCard({ supabaseUrl = import.meta.env.VITE_SUPABASE_URL }: Props) {
  const { status, pending, snoozed, startPending, snooze, refresh } = useClaudeConnection();
  const address = mcpUrl(supabaseUrl);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const copiedTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  if (!address || status !== 'not_connected' || (snoozed && !pending)) return null;

  const flashCopied = (ok: boolean) => {
    setCopied(ok);
    setCopyFailed(!ok);
    window.clearTimeout(copiedTimer.current);
    if (ok) copiedTimer.current = window.setTimeout(() => setCopied(false), 2500);
  };

  // The copy and the new tab both start inside the click, so the browser lets them through.
  const connect = () => {
    const copying = copyText(address);
    window.open(CLAUDE_CONNECTORS_URL, '_blank', 'noopener,noreferrer');
    startPending();
    void copying.then(flashCopied);
  };

  const copyAgain = () => { void copyText(address).then(flashCopied); };

  const checkNow = async () => {
    setChecking(true);
    try { await refresh(); } finally { setChecking(false); }
  };

  return (
    <section
      aria-labelledby="connect-claude-title"
      className="reveal overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-sm"
      style={{ '--i': 1 } as React.CSSProperties}
    >
      <div className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 id="connect-claude-title" className="text-lg font-medium">Connect Dynaxor to Claude</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Design parts and run the solvers just by chatting with Claude. It takes about a minute and you do it once.
            </p>
          </div>
        </div>
        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          {!pending && (
            <Button variant="ghost" size="sm" onClick={snooze} className="text-muted-foreground">Not now</Button>
          )}
          <Button onClick={connect} variant={pending ? 'outline' : 'default'} className="press flex-1 gap-2 sm:flex-none">
            {pending ? <ArrowUpRight className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            {pending ? 'Open Claude again' : 'Connect to Claude'}
          </Button>
        </div>
      </div>

      {pending && (
        <div className="animate-page-in border-t border-border bg-muted/30 p-5 sm:p-6">
          <ol className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-4">
            <Step n={1} title="Click Add custom connector" hint="In Claude, open Customize → Connectors and press the button.">
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-primary/50 bg-background px-3 py-2 text-sm font-medium text-primary">
                <Plus className="h-4 w-4" /> Add custom connector
              </div>
            </Step>

            <Step n={2} title="Paste (already copied!)" hint="Name it Dynaxor, then paste the address in the URL box.">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-background py-1 pl-3 pr-1">
                <code
                  data-testid="mcp-address"
                  className="min-w-0 flex-1 select-all truncate text-xs text-foreground"
                  title={address}
                >
                  {address}
                </code>
                <Button size="sm" variant="ghost" onClick={copyAgain} className="h-8 shrink-0 gap-1.5 px-2 text-xs" aria-label="Copy the connector address">
                  {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy again'}
                </Button>
              </div>
              {copyFailed && (
                <p role="alert" className="mt-2 text-xs text-destructive">
                  Your browser did not allow copying. Select the address above and copy it yourself.
                </p>
              )}
            </Step>

            <Step n={3} title="Log in" hint="Sign in to Dynaxor if Claude asks, then press Allow.">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
                <span className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-primary" /> Allow Claude</span>
                <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">Allow</span>
              </div>
            </Step>
          </ol>

          <div role="status" aria-live="polite" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Waiting for you to finish in Claude…
            </span>
            <Button size="sm" variant="outline" onClick={checkNow} disabled={checking} className="gap-2">
              {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Check now
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground')}>{n}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium leading-7">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="min-w-0 pl-10">{children}</div>
    </li>
  );
}
