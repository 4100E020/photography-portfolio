import { validateGallery, validPosition } from './gallery.mjs?v=design1';
export const THEMES = ['paper', 'dark', 'sand'];
export const LAYOUTS = ['editorial', 'grid', 'list'];
export function escapeHTML(value = '') {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
export function basePath(value = '') {
  if (!value || value === '/') return '';
  if (!/^\/[A-Za-z0-9_./-]+$/.test(value) || value.includes('..')) throw new Error('Invalid BASE_PATH');
  return value.replace(/\/$/, '');
}
export function assetURL(path, base = '') {
  if (/^https:\/\//.test(path)) return path;
  const clean = path.replace(/^\/+/, '');
  if (!clean || /[\\?#]/.test(clean) || clean.split('/').includes('..') || /^[a-z]+:/i.test(clean))
    throw new Error('Invalid image path');
  return base + '/' + clean.split('/').map(encodeURIComponent).join('/');
}
function text(value, key, max = 5000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new Error(`Invalid ${key}`);
}
export function validate(site, albums) {
  text(site.name, 'name', 80);
  text(site.headline, 'headline', 150);
  text(site.intro, 'intro');
  text(site.subtitle, 'subtitle', 150);
  text(site.about, 'about');
  text(site.heroAlt, 'heroAlt');
  assetURL(site.hero);
  if (!THEMES.includes(site.theme) || !LAYOUTS.includes(site.layout))
    throw new Error('Invalid theme/layout');
  if (!Number.isInteger(site.columns) || site.columns < 2 || site.columns > 4)
    throw new Error('Columns must be 2–4');
  if (!Number.isInteger(site.gap) || site.gap < 8 || site.gap > 64) throw new Error('Gap must be 8–64');
  if (site.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(site.email))
    throw new Error('Invalid email');
  if (site.instagram && !/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/.test(site.instagram))
    throw new Error('Invalid Instagram URL');
  if (!['split', 'reverse', 'banner'].includes(site.heroLayout ?? 'split'))
    throw new Error('Invalid hero layout');
  if (
    site.heroZoom !== undefined &&
    (!Number.isInteger(site.heroZoom) || site.heroZoom < 100 || site.heroZoom > 400)
  )
    throw new Error('Invalid hero zoom');
  if (site.heroPosition !== undefined && !validPosition(site.heroPosition))
    throw new Error('Invalid hero position');
  for (const key of [
    'workTitle',
    'workNote',
    'aboutTitle',
    'contactTitle',
    'heroCaption',
    'heroLink',
    'heroMeta',
    'heroLabel',
    'contactLink',
  ]) {
    if (site[key] !== undefined && (typeof site[key] !== 'string' || site[key].length > 300))
      throw new Error('Invalid ' + key);
  }
  const cats = new Set();
  for (const c of site.categories) {
    if (!/^[a-z0-9-]+$/.test(c.id) || cats.has(c.id)) throw new Error('Invalid/duplicate category ID');
    text(c.name, 'category');
    text(c.english, 'category english');
    cats.add(c.id);
  }
  if (!cats.size) throw new Error('At least one category required');
  if (
    !Array.isArray(site.sections) ||
    site.sections.length !== 3 ||
    new Set(site.sections).size !== 3 ||
    site.sections.some((s) => !['work', 'about', 'contact'].includes(s))
  )
    throw new Error('Invalid sections');
  const slugs = new Set();
  for (const a of albums) {
    validateGallery(a);
    if (!/^[a-z0-9-]+$/.test(a.slug) || slugs.has(a.slug))
      throw new Error('Invalid/duplicate album slug');
    slugs.add(a.slug);
    text(a.title, 'album title', 150);
    text(a.coverAlt, 'coverAlt');
    text(a.description, 'description');
    if (!cats.has(a.category)) throw new Error(`Unknown category: ${a.category}`);
    if (typeof a.published !== 'boolean' || !Number.isInteger(a.order))
      throw new Error('Invalid publish/order');
    if (!['normal', 'wide'].includes(a.span)) throw new Error('Invalid album span');
    assetURL(a.cover);
    if (a.coverPosition !== undefined && !validPosition(a.coverPosition))
      throw new Error('Invalid focal point');
    if (!Array.isArray(a.photos) || (a.published && a.photos.length === 0))
      throw new Error('Album needs photos');
    for (const photo of a.photos) {
      assetURL(photo.image);
      text(photo.alt, 'photo alt');
      if (!['normal', 'wide'].includes(photo.span)) throw new Error('Invalid photo span');
    }
  }
  return {
    site,
    albums: albums
      .filter((a) => a.published)
      .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)),
  };
}
