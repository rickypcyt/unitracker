import { supabaseAsUser } from './_supabase.js';

interface VercelRequest {
  method?: string;
  url?: string;
}

interface VercelResponse {
  status(code: number): VercelResponse;
  setHeader(name: string, value: string): void;
  send(data?: any): void;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const page = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title} | UniTracker</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:17px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
main{max-width:24rem;padding:1.5rem}h1{font-size:1.5rem;margin:0 0 .5rem}p{color:#a1a1aa;margin:0 0 1.5rem}
button,a{font:inherit;font-weight:600;color:#1e90ff;background:none;border:0;padding:0;cursor:pointer;text-decoration:none}
</style></head><body><main><h1>${title}</h1>${body}</main></body></html>`;

/**
 * Link at the bottom of the weekly summary. GET only shows a button, because mail scanners open
 * every link; POST unsubscribes (also used by the mail client's own "Unsubscribe" button).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const token = new URL(req.url ?? '/', 'https://www.unitracker.me').searchParams.get('token') ?? '';
  const invalid = page('This link is not valid', '<p>You can turn the weekly summary off in UniTracker, under Settings → Account.</p><a href="/">Open UniTracker</a>');
  if (!UUID.test(token)) return res.status(400).send(invalid);

  if (req.method === 'GET') {
    return res.status(200).send(page(
      'Stop the weekly summary?',
      `<p>You won't get this email again. You can turn it back on in Settings → Account.</p><form method="post" action="/api/unsubscribe?token=${token}"><button type="submit">Unsubscribe</button></form>`,
    ));
  }
  if (req.method !== 'POST') return res.status(405).send(invalid);

  try {
    const r = await supabaseAsUser('/rest/v1/rpc/unsubscribe_weekly', null, {
      method: 'POST',
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if ((await r.json()) !== true) return res.status(404).send(invalid);
    return res.status(200).send(page('You are unsubscribed', '<p>You will not get the weekly summary anymore.</p><a href="/">Open UniTracker</a>'));
  } catch (err) {
    console.error('Unsubscribe failed:', err);
    return res.status(500).send(page('Something went wrong', '<p>Try again in a moment, or turn the email off in Settings → Account.</p>'));
  }
}
