import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getSession = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: () => getSession() } } }));

import { functionHeaders } from './functionAuth';

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'publishable-key');
  getSession.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe('functionHeaders', () => {
  it('signed in: the person\'s own token, plus the apikey', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'user-jwt' } } });
    expect(await functionHeaders()).toEqual({
      'Content-Type': 'application/json',
      apikey: 'publishable-key',
      Authorization: 'Bearer user-jwt',
    });
  });

  it('signed out: falls back to the publishable key', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    expect((await functionHeaders()).Authorization).toBe('Bearer publishable-key');
  });

  it('a failing session read never breaks the request', async () => {
    getSession.mockRejectedValue(new Error('storage blocked'));
    expect((await functionHeaders()).Authorization).toBe('Bearer publishable-key');
  });

  it('extra headers are added and can override', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const h = await functionHeaders({ Accept: 'text/event-stream', 'Content-Type': 'text/plain' });
    expect(h.Accept).toBe('text/event-stream');
    expect(h['Content-Type']).toBe('text/plain');
  });

  it('without any key it still returns a usable header set', async () => {
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    getSession.mockResolvedValue({ data: { session: null } });
    const h = await functionHeaders();
    expect(h.apikey).toBeUndefined();
    expect(h['Content-Type']).toBe('application/json');
  });
});
