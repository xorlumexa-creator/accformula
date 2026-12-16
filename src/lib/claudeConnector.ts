// Helpers for the "Connect to Claude" flow. No imports on purpose, so everything here is unit-tested without Supabase or React
// (see claudeConnector.test.ts). The pieces that touch Supabase / React are in hooks/useClaudeConnection.ts and the two components.
//
// How the flow works:
//   1. Home page card -> the person presses "Connect to Claude": we copy the connector address and open Claude's connector settings.
//   2. In Claude they add a custom connector with that address. Claude registers itself with the Edge Function (lumexa-mcp) and sends them to
//      /connect-claude on THIS site, where they are signed in as usual and press Allow (pages/ConnectClaudePage.tsx).
//   3. The Edge Function binds Claude's token to their user. "Connected" = the signed-in user holds a live token (rpc lumexa_mcp_connection).

export const CLAUDE_CONNECTORS_URL = 'https://claude.ai/settings/connectors';
export const FUNCTION_NAME = 'lumexa-mcp';

/** How long the steps stay open (and we keep checking) after the button was pressed. */
export const PENDING_WINDOW_MS = 10 * 60 * 1000;
/** "Not now" hides the card for a week. */
export const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
/** A pending approval link survives a sign-in / email verification for as long as the Edge Function keeps the request. */
export const CONNECT_REQ_TTL_MS = 10 * 60 * 1000;

/** https://<ref>.supabase.co  ->  https://<ref>.supabase.co/functions/v1/lumexa-mcp  (null when the Supabase address is not configured) */
export function functionBase(supabaseUrl: unknown): string | null {
  if (typeof supabaseUrl !== 'string') return null;
  const s = supabaseUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/?#]+$/i.test(s)) return null;
  return `${s}/functions/v1/${FUNCTION_NAME}`;
}

/** The address a person pastes into Claude. */
export function mcpUrl(supabaseUrl: unknown): string | null {
  const b = functionBase(supabaseUrl);
  return b ? `${b}/mcp` : null;
}

// ───────────── what the card remembers (per user, in this browser; the database stays the source of truth) ─────────────

export interface ClaudeUiState {
  /** When we last saw the account connected. Lets the card stay hidden on the next visit before the check returns. */
  connected?: number;
  /** When "Connect to Claude" was pressed (keeps the steps open across reloads and while the person is in the other tab). */
  started?: number;
  /** Card hidden until this time ("Not now"). */
  snoozedUntil?: number;
}

/** localStorage, or null where the browser refuses it (private windows, blocked site data). */
export function browserStorage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

type ReadStore = Pick<Storage, 'getItem'> | null | undefined;
type WriteStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined;

const stateKey = (uid: string) => `lumexa.claude.v1.${uid}`;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

export function readState(store: ReadStore, uid: string): ClaudeUiState {
  try {
    const raw = store?.getItem(stateKey(uid));
    if (!raw) return {};
    const o = JSON.parse(raw) as Record<string, unknown>;
    const out: ClaudeUiState = {};
    for (const k of ['connected', 'started', 'snoozedUntil'] as const) { const v = num(o[k]); if (v !== undefined) out[k] = v; }
    return out;
  } catch {
    return {};
  }
}

/** Merge `patch` into the stored state; a key set to undefined is removed. Never throws (private windows, full storage). Returns the new state. */
export function writeState(store: WriteStore, uid: string, patch: Partial<Record<keyof ClaudeUiState, number | undefined>>): ClaudeUiState {
  const next: ClaudeUiState = { ...readState(store, uid) };
  for (const k of Object.keys(patch) as (keyof ClaudeUiState)[]) {
    const v = patch[k];
    if (v === undefined) delete next[k]; else next[k] = v;
  }
  try {
    if (Object.keys(next).length === 0) store?.removeItem(stateKey(uid));
    else store?.setItem(stateKey(uid), JSON.stringify(next));
  } catch { /* the card still works for this visit */ }
  return next;
}

export const isPending = (s: ClaudeUiState, now: number) => s.started !== undefined && now - s.started < PENDING_WINDOW_MS && now >= s.started - 60_000;
export const isSnoozed = (s: ClaudeUiState, now: number) => s.snoozedUntil !== undefined && now < s.snoozedUntil;

// ───────────── the database answer ─────────────

export interface Connection { connected: boolean; lastUsedAt: string | null; clients: number }

/** Reads the jsonb the rpc `lumexa_mcp_connection` returns. Anything unexpected counts as "not connected". */
export function parseConnection(data: unknown): Connection {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { connected: false, lastUsedAt: null, clients: 0 };
  const o = data as Record<string, unknown>;
  return {
    connected: o.connected === true,
    lastUsedAt: typeof o.last_used_at === 'string' ? o.last_used_at : null,
    clients: typeof o.clients === 'number' ? o.clients : 0,
  };
}

// ───────────── the approval page (Claude -> /connect-claude?req=...) ─────────────

/** The id the Edge Function put in the link. Anything else is not ours (it is also what we would send to the server). */
export const isValidConnectReq = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(v);

const REQ_KEY = 'lumexa.claude.connectReq';

/** The person had to sign in (or verify their email) first: remember the request so we can bring them back to it. */
export function saveConnectReq(store: WriteStore, req: string, now: number) {
  if (!isValidConnectReq(req)) return;
  try { store?.setItem(REQ_KEY, JSON.stringify({ req, at: now })); } catch { /* ignore */ }
}

/** The remembered request, if it is still fresh. Does not remove it. */
export function peekConnectReq(store: ReadStore, now: number): string | null {
  try {
    const raw = store?.getItem(REQ_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as { req?: unknown; at?: unknown };
    if (!isValidConnectReq(o.req) || typeof o.at !== 'number' || now - o.at > CONNECT_REQ_TTL_MS || o.at > now + 60_000) return null;
    return o.req;
  } catch {
    return null;
  }
}

export function clearConnectReq(store: WriteStore) {
  try { store?.removeItem(REQ_KEY); } catch { /* ignore */ }
}

/**
 * Where the browser may be sent after Allow / Cancel. The Edge Function already limits redirect addresses; this is a second lock so a
 * wrong answer can never turn into a javascript:/data: address or a plain-http address to some other site.
 */
export function isSafeRedirect(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4096) return false;
  let u: URL;
  try { u = new URL(value); } catch { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === 'https:') return true;
  return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]');
}

/** How long after pressing "Connect to Claude" an approval still counts as "started from here" (no extra warning). */
export const RECENT_START_MS = 60 * 60 * 1000;

/** A plain-words message for what the Edge Function answered to Allow / Cancel. */
export function approvalMessage(status: number, code?: string): string {
  if (status === 410 || status === 404 || code === 'request_expired') return 'This sign-in link has expired. Go back to Claude and add the connector again.';
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status === 403 || code === 'email_not_verified') return 'Please verify your email address first, then try again from Claude.';
  if (status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (status >= 500) return 'The connection service had a problem. Please try again in a moment.';
  return 'Something went wrong. Please try again from Claude.';
}
