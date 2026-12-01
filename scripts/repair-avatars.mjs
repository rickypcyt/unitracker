// One-off repair for avatars uploaded while supabaseClient sent a global
// "Content-Type: application/json" header. Those objects were stored as
// application/json and contain the raw multipart/form-data body instead of the
// image. This extracts the image from each one and re-uploads it in place
// (same path, so profiles.avatar_url keeps working) with the right type.
//
// Usage (service role key needed to overwrite other users' files):
//   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/repair-avatars.mjs          # dry run
//   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/repair-avatars.mjs --apply

const URL_BASE = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APPLY = process.argv.includes('--apply');
const BUCKET = 'avatars';

if (!URL_BASE || !KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const auth = { apikey: KEY, Authorization: `Bearer ${KEY}` };

async function list(prefix) {
  const res = await fetch(`${URL_BASE}/storage/v1/object/list/${BUCKET}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix, limit: 1000 }),
  });
  if (!res.ok) throw new Error(`list ${prefix}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Returns { bytes, type } of the file part inside a multipart body, or null. */
function extractFilePart(buf) {
  const firstLineEnd = buf.indexOf('\r\n');
  if (firstLineEnd <= 2 || buf[0] !== 0x2d || buf[1] !== 0x2d) return null; // must start with "--boundary"
  const boundary = buf.subarray(0, firstLineEnd); // "--XYZ"
  let pos = 0;
  while (pos < buf.length) {
    const partStart = buf.indexOf(boundary, pos);
    if (partStart === -1) return null;
    const headersStart = partStart + boundary.length + 2;
    const headersEnd = buf.indexOf('\r\n\r\n', headersStart);
    if (headersEnd === -1) return null;
    const headers = buf.subarray(headersStart, headersEnd).toString('utf8');
    const bodyStart = headersEnd + 4;
    const next = buf.indexOf(Buffer.concat([Buffer.from('\r\n'), boundary]), bodyStart);
    if (next === -1) return null;
    if (/filename=/i.test(headers)) {
      const type = /content-type:\s*([^\r\n;]+)/i.exec(headers)?.[1]?.trim() ?? 'application/octet-stream';
      return { bytes: buf.subarray(bodyStart, next), type };
    }
    pos = next + 2;
  }
  return null;
}

const folders = (await list('')).filter((o) => o.id === null).map((o) => o.name);
let fixed = 0;
let broken = 0;

for (const folder of folders) {
  for (const obj of await list(`${folder}/`)) {
    const mime = obj.metadata?.mimetype ?? '';
    if (mime.startsWith('image/')) continue;
    broken++;
    const path = `${folder}/${obj.name}`;
    const raw = Buffer.from(await (await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${path}`, { headers: auth })).arrayBuffer());
    const part = extractFilePart(raw);
    if (!part || !part.type.startsWith('image/')) {
      console.warn(`skip ${path}: no image part found (${mime})`);
      continue;
    }
    console.log(`${APPLY ? 'fix ' : 'would fix'} ${path}: ${raw.length}B ${mime} -> ${part.bytes.length}B ${part.type}`);
    if (!APPLY) continue;
    const res = await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': part.type, 'cache-control': 'max-age=31536000', 'x-upsert': 'true' },
      body: part.bytes,
    });
    if (!res.ok) {
      console.error(`  failed: ${res.status} ${await res.text()}`);
      continue;
    }
    fixed++;
  }
}

console.log(`\n${broken} broken file(s); ${APPLY ? `${fixed} repaired` : 'dry run, pass --apply to repair'}.`);
