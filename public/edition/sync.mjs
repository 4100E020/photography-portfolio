import { API } from '../assets/api.mjs';
import { imageExtension } from '../admin/photo-encoding.mjs';
const preview = 'https://br-misty-darkness-biqsnhgr-preview.compute.c-5.ap-southeast-1.aws.neon.tech';
const uploaded = new Set();
async function request(url, options = {}) {
  const key = 'frame.studio.google-session.1';
  const session = JSON.parse(localStorage.getItem(key)) || JSON.parse(sessionStorage.getItem(key));
  if (!session) throw Error('請重新登入。');
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + session.token, ...options.headers },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok)
    throw Object.assign(Error((await response.json().catch(() => null))?.error || '連線失敗'), {
      status: response.status,
    });
  return response;
}
const layout = (key) => preview + '/layout?key=' + encodeURIComponent(key);
export const readLayout = async (key) => (await request(layout(key))).json();
const asset = (path) => API + '/image?path=' + encodeURIComponent(path);
export const getImage = async (path) => (await request(asset(path))).blob();
export async function saveLayout(key, revision, record) {
  const document = key === 'home' ? record : { rows: structuredClone(record.rows) };
  for (const row of document.rows || []) {
    for (const photo of row.photos || []) {
      if (!photo.image.startsWith('preview:')) continue;
      const file = record.images.get(photo.image);
      if (!file) throw Error('找不到試排照片。');
      const path = 'uploads/preview-' + photo.image.slice(8) + '.' + imageExtension(file.type);
      if (!uploaded.has(path)) {
        await request(asset(path), {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type },
        });
        uploaded.add(path);
      }
      photo.image = path;
    }
  }
  return (
    await request(layout(key), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision, document }),
    })
  ).json();
}
