import { describe, expect, it } from 'vitest';
import {
  CONNECT_REQ_TTL_MS, PENDING_WINDOW_MS, SNOOZE_MS, approvalMessage, clearConnectReq, functionBase, isPending, isSafeRedirect,
  isSnoozed, isValidConnectReq, mcpUrl, parseConnection, peekConnectReq, readState, saveConnectReq, writeState,
} from './claudeConnector';

function memoryStore(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    raw: m,
  };
}
const brokenStore = {
  getItem: () => { throw new Error('blocked'); },
  setItem: () => { throw new Error('blocked'); },
  removeItem: () => { throw new Error('blocked'); },
};

describe('addresses', () => {
  it('builds the function and connector addresses from the Supabase address', () => {
    expect(functionBase('https://abc.supabase.co')).toBe('https://abc.supabase.co/functions/v1/lumexa-mcp');
    expect(functionBase('  https://abc.supabase.co/// ')).toBe('https://abc.supabase.co/functions/v1/lumexa-mcp');
    expect(mcpUrl('https://abc.supabase.co')).toBe('https://abc.supabase.co/functions/v1/lumexa-mcp/mcp');
  });
  it('gives null when there is no usable address', () => {
    for (const bad of [undefined, null, '', 'abc', 42, 'https://', 'https://a b.co', 'ftp://x.co', 'https://x.co/path?q=1']) {
      expect(mcpUrl(bad)).toBeNull();
    }
  });
});

describe('remembered state', () => {
  it('round-trips, merges and removes keys', () => {
    const s = memoryStore();
    expect(readState(s, 'u1')).toEqual({});
    writeState(s, 'u1', { started: 100 });
    writeState(s, 'u1', { snoozedUntil: 500 });
    expect(readState(s, 'u1')).toEqual({ started: 100, snoozedUntil: 500 });
    writeState(s, 'u1', { started: undefined });
    expect(readState(s, 'u1').started).toBeUndefined();
    writeState(s, 'u1', { snoozedUntil: undefined });
    expect(s.raw.size).toBe(0);
  });
  it('keeps people apart', () => {
    const s = memoryStore();
    writeState(s, 'u1', { connected: 5 });
    expect(readState(s, 'u2')).toEqual({});
  });
  it('ignores damaged or wrong-typed data', () => {
    expect(readState(memoryStore({ 'lumexa.claude.v1.u': '{nope' }), 'u')).toEqual({});
    expect(readState(memoryStore({ 'lumexa.claude.v1.u': JSON.stringify({ connected: 'yes', started: -4, snoozedUntil: null }) }), 'u'))
      .toEqual({});
  });
  it('never throws when storage is blocked or missing', () => {
    expect(readState(brokenStore, 'u')).toEqual({});
    expect(() => writeState(brokenStore, 'u', { started: 1 })).not.toThrow();
    expect(writeState(null, 'u', { started: 1 })).toEqual({ started: 1 });
  });
  it('pending lasts ten minutes; snooze a week', () => {
    expect(isPending({ started: 1000 }, 1000 + PENDING_WINDOW_MS - 1)).toBe(true);
    expect(isPending({ started: 1000 }, 1000 + PENDING_WINDOW_MS)).toBe(false);
    expect(isPending({}, 5)).toBe(false);
    expect(isSnoozed({ snoozedUntil: 1000 + SNOOZE_MS }, 1000 + SNOOZE_MS - 1)).toBe(true);
    expect(isSnoozed({ snoozedUntil: 1000 }, 1000)).toBe(false);
    expect(isSnoozed({}, 1)).toBe(false);
  });
});

describe('database answer', () => {
  it('reads a connected account', () => {
    expect(parseConnection({ connected: true, last_used_at: '2026-12-15T10:00:00Z', clients: 2 }))
      .toEqual({ connected: true, lastUsedAt: '2026-12-15T10:00:00Z', clients: 2 });
  });
  it('treats anything unexpected as not connected', () => {
    for (const bad of [null, undefined, 'true', 1, [], { connected: 'true' }, { connected: 1 }, {}]) {
      expect(parseConnection(bad).connected).toBe(false);
    }
  });
});

describe('approval link', () => {
  const REQ = 'lmx_rq_' + 'a'.repeat(30);
  it('accepts only ids that look like ours', () => {
    expect(isValidConnectReq(REQ)).toBe(true);
    for (const bad of [null, undefined, '', 'short', 'x'.repeat(201), 'has space ' + 'a'.repeat(30), '../' + 'a'.repeat(30), 7]) {
      expect(isValidConnectReq(bad)).toBe(false);
    }
  });
  it('remembers a request across sign-in and forgets it when old', () => {
    const s = memoryStore();
    saveConnectReq(s, REQ, 1000);
    expect(peekConnectReq(s, 1000 + CONNECT_REQ_TTL_MS)).toBe(REQ);
    expect(peekConnectReq(s, 1000 + CONNECT_REQ_TTL_MS + 1)).toBeNull();
    clearConnectReq(s);
    expect(peekConnectReq(s, 1001)).toBeNull();
  });
  it('does not store junk, and tolerates damaged or future-dated entries', () => {
    const s = memoryStore();
    saveConnectReq(s, 'nope', 1);
    expect(s.raw.size).toBe(0);
    expect(peekConnectReq(memoryStore({ 'lumexa.claude.connectReq': '{x' }), 5)).toBeNull();
    expect(peekConnectReq(memoryStore({ 'lumexa.claude.connectReq': JSON.stringify({ req: REQ, at: 10 ** 15 }) }), 5)).toBeNull();
    expect(peekConnectReq(brokenStore, 5)).toBeNull();
    expect(() => saveConnectReq(brokenStore, REQ, 5)).not.toThrow();
    expect(() => clearConnectReq(brokenStore)).not.toThrow();
  });
  it('only follows safe redirect addresses', () => {
    expect(isSafeRedirect('https://claude.ai/api/mcp/auth_callback?code=x&state=y')).toBe(true);
    expect(isSafeRedirect('http://127.0.0.1:53682/callback?code=x')).toBe(true);
    expect(isSafeRedirect('http://localhost:3000/cb')).toBe(true);
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'http://evil.example/cb', 'https://user:pw@claude.ai/x', '//claude.ai/x', '', null, undefined, 5, 'x'.repeat(5000)]) {
      expect(isSafeRedirect(bad)).toBe(false);
    }
  });
  it('explains what went wrong in plain words', () => {
    expect(approvalMessage(404)).toMatch(/expired/);
    expect(approvalMessage(410)).toMatch(/expired/);
    expect(approvalMessage(401)).toMatch(/sign in again/);
    expect(approvalMessage(403, 'email_not_verified')).toMatch(/verify/);
    expect(approvalMessage(429)).toMatch(/Too many/);
    expect(approvalMessage(502)).toMatch(/problem/);
    expect(approvalMessage(400)).toMatch(/Something went wrong/);
  });
});
