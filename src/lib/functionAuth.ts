import { supabase } from '@/integrations/supabase/client';

/**
 * Headers for calling a Supabase Edge Function with fetch() (streaming chat, design-generator, gemini-interpret ...).
 *
 * - A signed-in person is sent with their own access token, so a function that checks the user (verify_jwt = true) accepts them.
 * - Before sign-in (or if the session cannot be read) the public publishable key is used, which is what the open functions expect.
 * - `apikey` is always sent, as the Supabase gateway and the functions' CORS lists expect.
 *
 * supabase.functions.invoke() does all of this by itself; use this helper only where raw fetch() is needed (e.g. to read a stream).
 */
export async function functionHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? '';
  let token = key;
  try {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token ?? key;
  } catch {
    /* keep the publishable key */
  }
  return {
    'Content-Type': 'application/json',
    ...(key ? { apikey: key } : {}),
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}
