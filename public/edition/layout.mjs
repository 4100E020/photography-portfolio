import { API } from '../assets/api.mjs';
import { escapeHTML } from '../assets/content.mjs?v=design1';
import { blocks } from '../assets/groups.mjs';
import { storyLayout, storyMarkup } from '../assets/story.mjs';
import { photoStyle, photoMarkup } from '../assets/gallery.mjs?v=design1';

export const esc = escapeHTML;
export function source(path) {
  return path.startsWith('uploads/')
    ? API + '/image?path=' + encodeURIComponent(path)
    : new URL('../' + path, location.href).href;
}
export const original = (a) =>
  [a.cover, ...a.photos.map((p) => p.image)].some((path) => path && !path.startsWith('assets/sample-'));
export function sequence(a) {
  const units = blocks(a.photos),
    slots = storyLayout(a, units.length),
    rows = [];
  for (const [i, indices] of slots.entries()) {
    for (const index of indices)
      rows.push({ type: 'story', block: structuredClone(a.storyBlocks[index]) });
    if (units[i]) rows.push({ type: 'photos', photos: structuredClone(units[i]) });
  }
  return rows;
}
export function rowHTML(row, url, edit = false) {
  if (row.type === 'story') return storyMarkup(row.block, 0, !edit);
  const pattern = row.photos.length === 4 ? 'story' : row.photos.length > 1 ? 'pair' : 'single';
  return `<div class="spread" data-pattern="${pattern}">${row.photos.map((p, i) => `<figure style="${esc(photoStyle(p))}"><button class="plate" data-image="${i}" aria-label="${edit ? '調整' : '放大'}照片：${esc(p.alt)}">${photoMarkup(p, `<img src="${esc(url(p.image))}" alt="${esc(p.alt)}" decoding="async" loading="lazy">`)}</button>${p.caption ? `<figcaption style="font-size:${[14, 18, 24, 32].includes(p.captionSize) ? p.captionSize : 14}px">${esc(p.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`;
}
