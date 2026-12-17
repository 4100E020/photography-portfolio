import postgres from 'postgres';
import { createHash } from 'node:crypto';

const origins = new Set([
  'https://4100e020.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
]);
const json = (value, status = 200) => Response.json(value, { status });
let db;
async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  const token = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) return json({ error: '請先登入工作室。' }, 401);
  const sql = (db ??= postgres(process.env.DATABASE_URL, {
    ssl: 'require',
    max: 2,
    prepare: false,
    idle_timeout: 10,
  }));
  const digest = createHash('sha256')
    .update('google-owner-v1:' + token)
    .digest('hex');
  const [session] = await sql`select 1 from studio.sessions where digest=${digest} and expires_at>now()`;
  if (!session) return json({ error: '登入已到期。' }, 401);
  const url = new URL(req.url),
    key = url.searchParams.get('key');
  if (
    url.pathname !== '/layout' ||
    !key ||
    key.length > 300 ||
    !(key === 'home' || key.startsWith('album/'))
  )
    return json({ error: '無效的試排項目。' }, 400);
  if (req.method === 'GET') {
    const [row] = await sql`select revision, document from studio.preview_layouts where key=${key}`;
    return json(row || { revision: 0, document: null });
  }
  if (req.method !== 'PUT') return json({ error: '無效操作。' }, 405);
  const body = await req.text();
  if (body.length > 4000000) return json({ error: '試排內容過大。' }, 413);
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return json({ error: '無效內容。' }, 400);
  }
  const { revision, document } = data || {};
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !document ||
    typeof document !== 'object' ||
    (key !== 'home' && !Array.isArray(document.rows))
  )
    return json({ error: '無效版本或內容。' }, 422);
  const [saved] =
    revision === 0
      ? await sql`insert into studio.preview_layouts values (${key},1,${sql.json(document)}) on conflict do nothing returning revision`
      : await sql`update studio.preview_layouts set revision=revision+1, document=${sql.json(document)} where key=${key} and revision=${revision} returning revision`;
  return saved ? json(saved) : json({ error: '另一台裝置已有新版。' }, 409);
}
export default {
  async fetch(req) {
    const origin = req.headers.get('origin');
    if (origin && !origins.has(origin)) return json({}, 403);
    let res;
    try {
      res = await handle(req);
    } catch {
      res = json({ error: '暫時無法存取雲端試排。' }, 503);
    }
    if (origin) res.headers.set('Access-Control-Allow-Origin', origin);
    res.headers.set('Vary', 'Origin');
    res.headers.set('Access-Control-Allow-Methods', 'GET,PUT,OPTIONS');
    res.headers.set('Access-Control-Allow-Headers', 'authorization,content-type');
    res.headers.set('Cache-Control', 'no-store');
    return res;
  },
};
