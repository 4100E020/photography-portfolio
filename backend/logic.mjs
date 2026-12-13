import { validate } from '../public/assets/content.mjs';
import { uploadedImageType } from '../public/admin/photo-encoding.mjs';
export function imageList(data) {
  const all = [
    data.site.hero,
    ...data.albums.flatMap((a) => [a.cover, ...a.photos.map((p) => p.image)]),
  ];
  for (const path of all) {
    if (typeof path !== 'string' || path.length > 180) throw Error('無效圖片路徑');
    if (!/^assets\/sample-(city|event|portrait|product)\.svg$/.test(path))
      uploadedImageType('public/' + path);
  }
  return [...new Set(all.filter((name) => name.startsWith('uploads/')))];
}
export function publishable(data) {
  const snapshot = validate(data.site, data.albums);
  imageList(snapshot);
  snapshot.albums = snapshot.albums.map((album) => {
    const { driveUrl, drivePublic, driveLabel, ...rest } = album;
    return drivePublic === true && driveUrl ? album : rest;
  });
  return snapshot;
}
export function checkImage(path, bytes) {
  const mime = uploadedImageType('public/' + path);
  if (bytes.length < 12 || bytes.length > 12 * 1024 * 1024) throw Error('照片大小不符');
  const prefix = bytes.subarray(0, 12).toString('hex');
  const valid = {
    'image/jpeg': prefix.startsWith('ffd8ff'),
    'image/png': prefix.startsWith('89504e470d0a1a0a'),
    'image/webp': prefix.startsWith('52494646') && prefix.endsWith('57454250'),
  };
  if (!valid[mime]) throw Error('照片格式不符');
  return mime;
}
