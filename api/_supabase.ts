// Shared by the API functions. The leading underscore keeps Vercel from serving this file as an endpoint.

export function header(req: { headers?: Record<string, string | string[] | undefined> }, name: string): string | undefined {
  const v = req.headers?.[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

function config(keyName: 'SUPABASE_SERVICE_ROLE_KEY' | 'SUPABASE_ANON_KEY') {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env[keyName] || (keyName === 'SUPABASE_ANON_KEY' ? process.env.VITE_SUPABASE_ANON_KEY : undefined);
  if (!url || !key) throw new Error(`${keyName} or SUPABASE_URL not configured`);
  return { url, key };
}

/** Calls Supabase as the owner of `token`, or as an anonymous visitor without one. RLS applies. */
export async function supabaseAsUser(path: string, token: string | null, init: RequestInit = {}): Promise<Response> {
  const { url, key } = config('SUPABASE_ANON_KEY');
  return fetch(`${url}${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, 'Content-Type': 'application/json' },
  });
}

/** Calls Supabase with the service role key, which BYPASSES RLS. Never pass user input as the path. */
export async function supabaseAsService(path: string, init: RequestInit = {}): Promise<Response> {
  const { url, key } = config('SUPABASE_SERVICE_ROLE_KEY');
  return fetch(`${url}${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
}
