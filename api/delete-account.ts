import { header, supabaseAsService, supabaseAsUser } from './_supabase.js';

interface VercelRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status(code: number): VercelResponse;
  json(data: any): void;
}

/** Avatars live in <user id>/ inside a public bucket, and only the storage API can delete files. */
async function deleteAvatars(userId: string) {
  const list = await supabaseAsService('/storage/v1/object/list/avatars', {
    method: 'POST',
    body: JSON.stringify({ prefix: `${userId}/`, limit: 1000 }),
  });
  if (!list.ok) throw new Error(`Could not list avatars: ${list.status}`);
  const files = (await list.json()) as { name: string }[];
  if (files.length === 0) return;
  const removed = await supabaseAsService('/storage/v1/object/avatars', {
    method: 'DELETE',
    body: JSON.stringify({ prefixes: files.map(f => `${userId}/${f.name}`) }),
  });
  if (!removed.ok) throw new Error(`Could not delete avatars: ${removed.status}`);
}

/** Deletes the account of whoever makes the request, and everything in it. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const token = header(req, 'authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const auth = await supabaseAsUser('/auth/v1/user', token);
    const userId = auth.ok ? ((await auth.json()) as { id?: string }).id : undefined;
    if (!userId) return res.status(401).json({ error: 'Authentication required' });

    await deleteAvatars(userId);

    // Runs with the user's own token: the function can only delete the caller
    const deleted = await supabaseAsUser('/rest/v1/rpc/delete_my_account', token, { method: 'POST', body: '{}' });
    if (!deleted.ok) throw new Error(`delete_my_account failed: ${deleted.status} ${await deleted.text()}`);

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Account deletion failed:', err);
    return res.status(500).json({ error: 'Could not delete the account' });
  }
}
