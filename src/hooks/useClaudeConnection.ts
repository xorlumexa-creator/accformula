import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import {
  SNOOZE_MS, browserStorage, isPending, isSnoozed, parseConnection, readState, writeState, type ClaudeUiState,
} from '@/lib/claudeConnector';

/**
 * loading        first check still running (and nothing remembered)
 * connected      this account has a live Claude connection (or we saw one last visit and the check has not answered yet)
 * not_connected  no live connection
 * unknown        the check itself failed (network, or the database part is not installed): the UI shows nothing rather than guessing
 */
export type ClaudeStatus = 'loading' | 'connected' | 'not_connected' | 'unknown';

const POLL_MS = 4000;

/**
 * Whether the signed-in person has connected Claude, kept in the database (rpc lumexa_mcp_connection, bound to the signed-in user).
 * Persistence: what we last saw lives in localStorage per user, so a person who is connected never sees the card flash on reload,
 * and the steps stay open while they work in the other tab. The database always has the final say.
 */
export function useClaudeConnection() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [ui, setUi] = useState<ClaudeUiState>(() => (uid ? readState(browserStorage(), uid) : {}));
  const [status, setStatus] = useState<ClaudeStatus>(() => (uid && readState(browserStorage(), uid).connected ? 'connected' : 'loading'));
  const [now, setNow] = useState(() => Date.now());
  const statusRef = useRef(status);
  statusRef.current = status;
  const uiRef = useRef(ui);
  uiRef.current = ui;

  const save = useCallback((patch: Parameters<typeof writeState>[2]) => {
    if (!uid) return;
    setUi(writeState(browserStorage(), uid, patch));
  }, [uid]);

  // a different person signed in (or out): load what is remembered for them
  useEffect(() => {
    const s = uid ? readState(browserStorage(), uid) : {};
    setUi(s);
    setStatus(uid && s.connected ? 'connected' : 'loading');
  }, [uid]);

  const refresh = useCallback(async () => {
    if (!uid) return;
    const { data, error } = await supabase.rpc('lumexa_mcp_connection');
    if (error) {
      // keep what we know; only an empty "loading" turns into "unknown"
      setStatus((s) => (s === 'loading' ? 'unknown' : s));
      return;
    }
    const c = parseConnection(data);
    const t = Date.now();
    setNow(t);
    if (c.connected) {
      const wasWaiting = statusRef.current === 'not_connected' && isPending(uiRef.current, t);
      save({ connected: t, started: undefined, snoozedUntil: undefined });
      setStatus('connected');
      if (wasWaiting) toast({ title: 'Claude is connected', description: 'Open Claude and ask it to design or test a part.' });
    } else {
      if (uiRef.current.connected) save({ connected: undefined });
      setStatus('not_connected');
    }
  }, [uid, save]);

  // first check, and again whenever the person comes back to this tab (typically from claude.ai)
  useEffect(() => {
    if (!uid) return;
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [uid, refresh]);

  const pending = status === 'not_connected' && isPending(ui, now);

  // while the person is in Claude finishing the three steps, look every few seconds
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => { setNow(Date.now()); void refresh(); }, POLL_MS);
    return () => window.clearInterval(id);
  }, [pending, refresh]);

  const startPending = useCallback(() => {
    const t = Date.now();
    setNow(t);
    save({ started: t, snoozedUntil: undefined });
  }, [save]);

  const snooze = useCallback(() => {
    save({ started: undefined, snoozedUntil: Date.now() + SNOOZE_MS });
  }, [save]);

  /** Revokes every Claude token of this account. */
  const disconnect = useCallback(async (): Promise<boolean> => {
    const { error } = await supabase.rpc('lumexa_mcp_disconnect');
    if (error) return false;
    save({ connected: undefined, started: undefined });
    setStatus('not_connected');
    return true;
  }, [save]);

  return {
    status,
    pending,
    snoozed: isSnoozed(ui, now),
    startPending,
    snooze,
    refresh,
    disconnect,
  };
}
