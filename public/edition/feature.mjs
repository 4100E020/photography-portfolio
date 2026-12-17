import { esc } from './layout.mjs';
export function featureHTML(site, featured, cat, img, link) {
  const featuredPhotos = featured
    ? [
        { image: featured.cover, alt: featured.coverAlt },
        ...featured.photos.filter((p) => p.image !== featured.cover),
      ]
    : [];
  return `${featured ? `<section class="feature"><div class="lead"><div class="folio">${esc(site.subtitle)}</div><h1>${esc(featured.title)}</h1><p>${esc(site.intro)}</p><a class="ink" href="${link(featured)}">進入系列 <span>↗</span></a><small>${esc(cat(featured))}　/　${esc(featured.year || '')}　/　${featured.photos.length} 張</small></div><div class="cover"><a href="${link(featured)}" id="hero-image">${img(featured.cover, featured.coverAlt)}</a><div class="contactsheet" aria-label="選擇預覽照片">${featuredPhotos.map((p, i) => `<button aria-label="預覽第 ${i + 1} 張" aria-pressed="${!i}" data-frame="${i}">${img(p.image)}</button>`).join('')}</div></div></section>` : ''}`;
}
