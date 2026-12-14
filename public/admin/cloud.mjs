import { API } from '../assets/api.mjs';
import { uploadedImageType } from './photo-encoding.mjs';
const storageKey = 'frame.studio.session.1';
let session;
try {
  session =
    JSON.parse(localStorage.getItem(storageKey)) || JSON.parse(sessionStorage.getItem(storageKey));
} catch {}
export function signedIn() {
  return !!session?.token && Date.parse(session.expires) > Date.now();
}
function reset() {
  session = null;
  try {
    localStorage.removeItem(storageKey);
    sessionStorage.removeItem(storageKey);
  } catch {}
}
async function api(path, { method = 'GET', data, token = session?.token, binary = false } = {}) {
  if (!token) throw Error('請先登入雲端。');
  const blob = data instanceof Blob;
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(data ? { 'Content-Type': blob ? data.type : 'application/json' } : {}),
      },
      body: blob ? data : JSON.stringify(data),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    throw Error('無法連線到雲端，請確認網路後重試。');
  }
  if (res.status === 401) reset();
  if (!res.ok) {
    const message = (await res.json().catch(() => null))?.error;
    throw Object.assign(Error(message || '雲端服務暫時無法使用。'), {status:res.status});
  }
  return binary ? res.blob() : res.json();
}
export function parseManagementKey(input) {
  const raw = String(input ?? '').trim();
  let key = raw;
  if (raw.startsWith('{') && raw.length <= 2048) {
    try { key = JSON.parse(raw).key; } catch { key = ''; }
  }
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(key))
    throw Error('金鑰格式不符。請貼上管理金鑰、完整 JSON，或選取原始金鑰檔。');
  return key;
}
export async function login(input, remember) {
  if (input instanceof Blob && input.size > 2048) throw Error('檔案太大，請選取管理金鑰 JSON。');
  const key = parseManagementKey(input instanceof Blob ? await input.text() : input);
  const data = await api('/login', { method: 'POST', token: key });
  reset();
  session = data;
  try {
    (remember ? localStorage : sessionStorage).setItem(storageKey, JSON.stringify(session));
  } catch {}
}
export async function logout() {
  try {
    await api('/logout', { method: 'POST' });
  } finally {
    reset();
  }
}
export const info = () => api('/status');
export function references(data) {
  return new Set([
    data.site.hero,
    ...data.albums.flatMap((a) => [a.cover, ...a.photos.map((p) => p.image)]),
  ]);
}
const uploaded = new WeakSet();
const imagePath = (path) => '/image?path=' + encodeURIComponent(path);
export async function saveCloud(data, assets, revision, notify) {
  const paths = [...references(data)].filter((p) => p.startsWith('uploads/'));
  for (const [i, path] of paths.entries()) {
    const blob = assets.get(path);
    if (!blob) throw Error('找不到照片，請從雲端或備份重新載入。');
    if (uploaded.has(blob)) continue;
    notify('上傳照片 ' + (i + 1) + ' / ' + paths.length);
    await api(imagePath(path), { method: 'PUT', data: blob });
    uploaded.add(blob);
  }
  notify('正在儲存雲端草稿…');
  return api('/draft', { method: 'PUT', data: { data, revision } });
}
export const history = () => api('/history');
export async function loadCloud(notify, version) {
  const { data, revision } = await api(
    version ? '/release?id=' + encodeURIComponent(version) : '/draft',
  );
  if (!data) throw Error('雲端還沒有草稿。');
  const assets = new Map();
  const paths = [...references(data)].filter((p) => p.startsWith('uploads/'));
  for (const [i, path] of paths.entries()) {
    notify('載入照片 ' + (i + 1) + ' / ' + paths.length);
    const blob = await api(imagePath(path), { binary: true });
    if (blob.type !== uploadedImageType('public/' + path)) throw Error('照片格式不符');
    assets.set(path, blob);
    uploaded.add(blob);
  }
  return { data, revision, assets };
}
export const publish = (revision) => api('/publish', { method: 'POST', data: { revision } });
