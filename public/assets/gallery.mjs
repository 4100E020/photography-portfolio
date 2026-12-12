export const RATIOS = {
  original: 'auto',
  square: '1 / 1',
  landscape: '3 / 2',
  portrait: '2 / 3',
  cinema: '16 / 9',
  vertical: '9 / 16',
  social: '4 / 5',
  classic: '4 / 3',
  custom: null,
};
export const PHOTO_DEFAULTS = {
  ratio: 'original',
  ratioW: 4,
  ratioH: 5,
  position: '50% 50%',
  zoom: 100,
  width: 100,
  align: 50,
  offset: 0,
  frame: 'none',
  frameSize: 12,
};
export const LIMITS = {
  ratioW: [1, 100],
  ratioH: [1, 100],
  zoom: [100, 400],
  width: [20, 100],
  align: [0, 100],
  offset: [0, 240],
  frameSize: [0, 80],
};
export const validPosition = (p) =>
  typeof p === 'string' && /^(100|[0-9]{1,2})% (100|[0-9]{1,2})%$/.test(p);
export function galleryOptions(album = {}) {
  return {
    layout: album.galleryLayout || 'editorial',
    columns: album.galleryColumns ?? 2,
    gap: album.galleryGap ?? 24,
    background: album.galleryBackground || 'paper',
  };
}
export function validateGallery(album) {
  const o = galleryOptions(album);
  if (!['editorial', 'grid', 'stack'].includes(o.layout)) throw new Error('Invalid gallery layout');
  if (!Number.isInteger(o.columns) || o.columns < 1 || o.columns > 4)
    throw new Error('Gallery columns must be 1–4');
  if (!Number.isInteger(o.gap) || o.gap < 0 || o.gap > 64) throw new Error('Gallery gap must be 0–64');
  if (!['paper', 'dark', 'sand'].includes(o.background)) throw new Error('Invalid gallery background');
  for (const photo of album.photos || []) {
    const p = { ...PHOTO_DEFAULTS, ...photo };
    if (typeof p.ratio !== 'string' || !Object.hasOwn(RATIOS, p.ratio))
      throw new Error('Invalid photo ratio');
    if (!validPosition(p.position)) throw new Error('Invalid photo position');
    if (!['none', 'black', 'white'].includes(p.frame)) throw new Error('Invalid frame');
    for (const [key, [min, max]] of Object.entries(LIMITS)) {
      if (!Number.isInteger(p[key]) || p[key] < min || p[key] > max)
        throw new Error('Invalid photo ' + key);
    }
    if (p.ratio === 'custom' && (p.ratioW / p.ratioH < 0.2 || p.ratioW / p.ratioH > 5))
      throw new Error('自訂比例請介於 1:5 與 5:1 之間');
  }
  return o;
}
export function photoStyle(photo) {
  const p = { ...PHOTO_DEFAULTS, ...photo };
  const ratio = p.ratio === 'custom' ? p.ratioW + ' / ' + p.ratioH : RATIOS[p.ratio];
  return [
    '--photo-ratio:' + ratio,
    '--photo-position:' + p.position,
    '--zoom:' + p.zoom / 100,
    '--photo-width:' + p.width + '%',
    '--indent:' + Number((((100 - p.width) * p.align) / 100).toFixed(2)) + '%',
    '--offset:' + p.offset + 'px',
    '--frame:' + (p.frame === 'none' ? 'transparent' : p.frame),
    '--edge:' + (p.frame === 'none' ? 0 : p.frameSize) + 'px',
  ].join(';');
}
export function photoMarkup(photo, img) {
  return (
    '<span class="photo-mat"><span class="photo-window" data-cropped="' +
    Boolean(photo.ratio && photo.ratio !== 'original') +
    '">' +
    img +
    '</span></span>'
  );
}
// Object positioning and scaling use the same anchor so neither axis exposes empty pixels.
export function panPosition(start, delta, box, source, zoom) {
  const scale = (Math.max(box[0] / source[0], box[1] / source[1]) * zoom) / 100;
  return start.map((v, i) => {
    const travel = source[i] * scale - box[i];
    return travel < 0.5 ? v : Math.max(0, Math.min(100, Math.round(v - (100 * delta[i]) / travel)));
  });
}
