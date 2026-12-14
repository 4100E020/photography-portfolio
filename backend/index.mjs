import { verifyOwner } from './google-login.mjs';
import postgres from 'postgres';
import { AwsClient } from 'aws4fetch';
import { createHash, randomBytes } from 'node:crypto';
import { checkImage, imageList, publishable } from './logic.mjs';
import { uploadedImageType } from '../public/admin/photo-encoding.mjs';
const origins = ['https://4100e020.github.io', 'http://127.0.0.1:4173', 'http://localhost:4173'];
const sha = (value) => createHash('sha256').update(value).digest('hex');
// Keys issued by the retired login flow cannot authenticate in this namespace.
const sessionDigest = token => sha('google-owner-v1:' + token);
let db, s3;
const json = (data, status = 200) => Response.json(data, { status });
const fail = (status, error) => json({ error }, status);
const conflict = () => fail(409, '雲端已有新版本，請先下載本機備份，再載入雲端。');
const denied = () => fail(401, '請使用工作室管理者的 Google 帳號登入。');
async function storage(digest, body, type) {
  const env = process.env;
  s3 ??= new AwsClient({
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    region: env.AWS_REGION,
    service: 's3',
    retries: 2,
  });
  const url = env.AWS_ENDPOINT_URL_S3.replace(/\/$/, '') + '/photos/' + digest;
  const res = await s3.fetch(
    url,
    body
      ? { method: 'PUT', body, headers: { 'content-type': type, 'x-amz-content-sha256': digest } }
      : { method: 'GET' },
  );
  if (!res.ok) throw Error('Storage ' + res.status);
  return res;
}
async function handler(req) {
  const sql = (db ??= postgres(process.env.DATABASE_URL, {
    ssl: 'require',
    max: 3,
    idle_timeout: 10,
    connect_timeout: 10,
    prepare: false,
  }));
  const url = new URL(req.url),
    route = req.method + ' ' + url.pathname;
  if (route === 'GET /public') {
    const [r] =
      await sql`select published as data,published_revision as revision from studio.portfolio where id=1`;
    return json(r);
  }
  const path = url.searchParams.get('path');
  if (route === 'GET /image' || route === 'PUT /image') {
    if (!path || path.length > 180 || !/^uploads\/[a-z0-9-]+\.(png|webp|jpe?g)$/.test(path))
      return fail(400, '無效照片路徑');
  }
  if (route === 'POST /login/google') {
    const credential = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/)?.[1];
    if (!credential) return denied();
    try {
      if (!(await verifyOwner(credential))) return fail(403, '這個 Google 帳號沒有工作室管理權限。');
    } catch (error) {
      if (error.code === 'ERR_JWKS_TIMEOUT' || error instanceof TypeError)
        return fail(503, '暫時無法向 Google 驗證，請稍後再試。');
      return denied();
    }
    const key = randomBytes(32).toString('base64url');
    await sql`delete from studio.sessions where expires_at<now()`;
    const [r] =
      await sql`insert into studio.sessions values (${sessionDigest(key)},now()+interval '7 days') returning expires_at`;
    return json({ token: key, expires: r.expires_at });
  }
  const token = req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (route === 'GET /image' && !token) {
    const [image] =
      await sql`select digest from studio.images,studio.portfolio where id=1 and path=${path} and path=any(public_images)`;
    if (!image) return fail(404, '找不到照片');
    return photo(image.digest, path, true);
  }
  if (!token) return denied();
  const digest = sessionDigest(token);
  const [session] = await sql`select 1 from studio.sessions where digest=${digest} and expires_at>now()`;
  if (!session) return denied();
  if (route === 'GET /history')
    return json(
      await sql`select revision,released_at,jsonb_array_length(content->'albums') as albums from studio.releases order by revision desc limit 10`,
    );
  if (route === 'GET /release') {
    const id = Number(url.searchParams.get('id'));
    if (!Number.isSafeInteger(id)) return fail(400, '無效版本');
    const [row] = await sql`select content as data,revision from studio.releases where revision=${id}`;
    return row ? json(row) : fail(404, '找不到版本');
  }
  if (route === 'POST /logout') {
    await sql`delete from studio.sessions where digest=${digest}`;
    return json({ ok: true });
  }
  if (route === 'GET /draft' || route === 'GET /status') {
    const [r] =
      await sql`select revision,saved_at,published_at,published_revision,case when ${route === 'GET /draft'} then draft end as data from studio.portfolio where id=1`;
    return json(r);
  }
  if (route === 'GET /image') {
    const [r] = await sql`select digest from studio.images where path=${path}`;
    return r ? photo(r.digest, path, false) : fail(404, '照片不存在');
  }
  if (route === 'PUT /image') {
    if (Number(req.headers.get('content-length')) > 12582912) return fail(413, '照片太大');
    const bytes = Buffer.from(await req.arrayBuffer());
    let type;
    try {
      type = checkImage(path, bytes);
    } catch (e) {
      return fail(400, e.message);
    }
    const hash = sha(bytes);
    const [old] = await sql`select digest from studio.images where path=${path}`;
    if (!old) {
      await storage(hash, bytes, type);
      await sql`insert into studio.images(path,digest) values(${path},${hash}) on conflict do nothing`;
    }
    const [row] = await sql`select digest from studio.images where path=${path}`;
    return row.digest === hash ? json({ ok: true }) : fail(422, '圖片名稱衝突，請重新加入照片。');
  }
  if (route === 'PUT /draft' || route === 'POST /publish') {
    const raw = await req.text();
    if (raw.length > 4000000) return fail(413, '作品集資料過大');
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch {
      return fail(400, '無效資料');
    }
    const version = doc?.revision;
    if (!Number.isSafeInteger(version) || version < 0) return fail(400, '無效版本');
    if (route === 'PUT /draft') {
      let paths;
      try {
        paths = imageList(doc.data);
      } catch {
        return fail(422, '請檢查相簿與圖片路徑。');
      }
      if (paths.length) {
        const [r] =
          await sql`select count(*)::int as total from studio.images where path=any(${paths}::text[])`;
        if (r.total !== paths.length) return fail(422, '有照片尚未上傳完成。');
      }
      const [r] =
        await sql`update studio.portfolio set draft=${sql.json(doc.data)},revision=revision+1,saved_at=now() where id=1 and revision=${version} returning revision,saved_at`;
      return r ? json(r) : conflict();
    }
    const [r] = await sql`select draft from studio.portfolio where id=1 and revision=${version}`;
    if (!r?.draft) return conflict();
    let data;
    try {
      data = publishable(r.draft);
    } catch {
      return fail(422, '作品內容未填完整，請檢查後再發佈。');
    }
    const [published] =
      await sql`update studio.portfolio set published=${sql.json(data)},published_at=now(),published_revision=revision,public_images=${imageList(data)}::text[] where id=1 and revision=${version} returning published_revision,published_at`;
    return published ? json(published) : conflict();
  }
  return fail(404, '找不到頁面');
}
async function photo(hash, path, visible) {
  const res = await storage(hash);
  return new Response(res.body, {
    headers: {
      'Content-Type': uploadedImageType('public/' + path),
      'Cache-Control': visible ? 'public, max-age=300' : 'private, no-store',
    },
  });
}
export default {
  async fetch(req) {
    const origin = req.headers.get('Origin');
    if (origin && !origins.includes(origin)) return fail(403, '來源不符');
    let res;
    try {
      res = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await handler(req);
    } catch (e) {
      console.error(
        'studio error',
        e.code || e.name,
        e.message?.startsWith('Storage ') ? e.message : '',
      );
      res = fail(503, '雲端暫時無法使用，請稍後重試。');
    }
    if (origin) res.headers.set('Access-Control-Allow-Origin', origin);
    res.headers.set('Vary', 'Origin');
    res.headers.set('Access-Control-Allow-Headers', 'authorization,content-type');
    res.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
    res.headers.set('X-Content-Type-Options', 'nosniff');
    if (!res.headers.has('Cache-Control')) res.headers.set('Cache-Control', 'no-store');
    return res;
  },
};
