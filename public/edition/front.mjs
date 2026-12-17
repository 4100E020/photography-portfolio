import { featureHTML } from './feature.mjs';
import { API } from '../assets/api.mjs';
import { inquiryForm, bindInquiry } from '../assets/inquiry.mjs';
import { driveURL, external, platforms } from '../assets/links.mjs';
import { esc, source, original, sequence, rowHTML } from './layout.mjs';
const $ = (id) => document.getElementById(id),
  content = $('content'),
  query = new URLSearchParams(location.search);
const link = (a) => './?album=' + encodeURIComponent(a.slug);
const img = (p, alt = '') => `<img src="${esc(source(p))}" alt="${esc(alt)}" decoding="async">`;
const sample = (a) => (original(a) ? '' : ' · 示意');
async function load() {
  const res = await fetch(API + '/public', { cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Error();
  const { data } = await res.json(),
    { site, albums } = data;
  const all = albums.filter((a) => a.published),
    real = all.filter(original);
  const featured = real.find((a) => a.slug === site.featuredSlug) || real[0] || all[0];
  const cat = (a) => site.categories.find((c) => c.id === a.category)?.name || '攝影系列';
  const a = all.find((item) => item.slug === query.get('album'));
  document.title = (a ? a.title + ' · ' : '') + site.name + '｜作品集預覽';
  $('brand').textContent = $('signature').textContent = site.name;
  if (a) {
    const series = original(a) ? real : all,
      next = series.length > 1 ? series[(series.indexOf(a) + 1) % series.length] : null;
    content.innerHTML = `<section class="album-head"><a href="./#works">← 作品索引</a><div class="folio">${esc(cat(a))} / ${esc(a.year || '')}</div><h1>${esc(a.title)}</h1><p>${esc(a.description || '')}</p></section>
   <section class="pages" aria-label="作品照片">${sequence(a)
     .map((r) => rowHTML(r, source))
     .join('')}</section>
   <div class="actions"><a class="ink" href="./?reference=${encodeURIComponent(a.title)}&amp;category=${encodeURIComponent(a.category)}#contact">整理拍攝需求 ↗</a>${a.drivePublic && driveURL(a.driveUrl) ? `<a href="${esc(driveURL(a.driveUrl))}">完整相簿 ↗</a>` : ''}${next ? `<a href="${link(next)}">下一組 · ${esc(next.title)} →</a>` : ''}</div>`;
    let index = 0;
    const plates = [...content.querySelectorAll('.plate')],
      viewer = $('viewer');
    function show(i) {
      index = (i + plates.length) % plates.length;
      const p = plates[index].querySelector('img'),
        v = viewer.querySelector('img');
      v.src = p.src;
      v.alt = p.alt;
      viewer.querySelector('output').textContent = index + 1 + ' / ' + plates.length;
    }
    plates.forEach(
      (p, i) =>
        (p.onclick = () => {
          show(i);
          viewer.showModal();
        }),
    );
    $('close').onclick = () => viewer.close();
    $('prev').onclick = () => show(index - 1);
    $('next').onclick = () => show(index + 1);
    viewer.onkeydown = (e) => {
      if (e.key === 'ArrowRight') show(index + 1);
      if (e.key === 'ArrowLeft') show(index - 1);
    };
    return;
  }
  const works = real.length ? real : all;
  const cards = (items) =>
    items
      .map(
        (item) =>
          `<a class="series-card" href="${link(item)}">${img(item.cover, item.coverAlt)}<div><strong>${esc(item.title)}</strong><small>${esc(cat(item))}${sample(item)}　/　${item.photos.length} 張</small><b aria-hidden="true">↗</b></div></a>`,
      )
      .join('');
  const featuredPhotos = featured
    ? [
        { image: featured.cover, alt: featured.coverAlt },
        ...featured.photos.filter((p) => p.image !== featured.cover),
      ]
    : [];
  content.innerHTML = `${featureHTML(site, featured, cat, img, link)}
 <section id="works" class="archive"><div class="section-title"><h2>作品索引</h2><small>${works.length} 組系列</small></div><div class="catalog">${cards(works)}</div>${real.length && all.length > real.length ? `<details class="samples"><summary>查看示意相簿（${all.length - real.length}）</summary><div class="catalog">${cards(all.filter((a) => !original(a)))}</div></details>` : ''}</section>
 <section id="about" class="about"><h2>關於攝影師</h2><p>${esc(site.about)}</p></section>
 <section id="contact" class="contact"><div><h2>拍攝洽詢</h2><p>${site.email || ['line', 'instagram'].some((k) => external(site[k], platforms[k][1])) ? '整理拍攝想法，選擇聯絡方式。' : '聯絡方式尚未公開，可先整理並複製需求。'}</p></div>${inquiryForm(site)}</section>`;
  content.querySelectorAll('[data-frame]').forEach(
    (b, i) =>
      (b.onclick = () => {
        const p = featuredPhotos[i];
        $('hero-image').innerHTML = img(p.image, p.alt);
        content
          .querySelectorAll('[data-frame]')
          .forEach((n) => n.setAttribute('aria-pressed', String(n === b)));
      }),
  );
  bindInquiry(document, query);
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
load().catch(() => {
  content.innerHTML =
    '<p role="alert">作品暫時無法載入。<button onclick="location.reload()">重新載入</button></p>';
});
