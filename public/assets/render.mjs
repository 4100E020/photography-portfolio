import { inquiryForm } from './inquiry.mjs';
import { storyLayout, storyMarkup } from './story.mjs';
import { blocks } from './groups.mjs';
import { platforms, external, driveURL, socialKeys, chosenAlbum } from './links.mjs';
function socialIcons(site) {
  const links = socialKeys(site)
    .map((k) => {
      const [name, hosts, icon] = platforms[k];
      const url = k === 'email' ? (site.email ? 'mailto:' + site.email : '') : external(site[k], hosts);
      return url
        ? `<a href="${e(url)}" aria-label="${name}" title="${name}" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" viewBox="0 0 24 24">${icon}</svg></a>`
        : '';
    })
    .join('');
  return links ? `<nav class="social-icons" aria-label="社群與聯絡">${links}</nav>` : '';
}
import { galleryOptions, photoStyle, photoMarkup } from './gallery.mjs?v=design1';

import { escapeHTML as e, assetURL } from './content.mjs?v=design1';
export function page(site, body, base, { title, description, image, current = 'work' } = {}) {
  const url = (p) => base + '/' + p;
  return `<!doctype html><html lang="zh-Hant" data-theme="${site.theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="light dark"><title>${e(title || site.name + ' · 攝影作品集')}</title><meta name="description" content="${e(description || site.intro)}"><meta property="og:title" content="${e(title || site.name)}"><meta property="og:description" content="${e(description || site.intro)}"><link rel="icon" href="${url('assets/favicon.svg')}"><link rel="stylesheet" href="${url('assets/style.css?v=portfolio7')}"><link rel="stylesheet" href="${url('assets/gallery.css?v=story4')}"><script type="module" src="${url('assets/app.js?v=portfolio7')}"></script></head><body style="--columns:${site.columns};--gap:${site.gap}px"><a class="skip" href="#main">跳至主要內容</a><header class="header"><a class="wordmark" href="${url('index.html')}" aria-label="${e(site.name)} 首頁">${e(site.name)}<span class="brand-dot"></span></a><nav aria-label="主要導覽"><a ${current === 'work' ? 'aria-current="page"' : ''} href="${url('index.html')}#work">作品 <span>Work</span></a><a href="${url('index.html')}#about">關於 <span>About</span></a><a class="contact-nav" href="${url('index.html')}#contact">聯絡合作 ↗</a></nav></header><main id="main">${body}</main><footer>${socialIcons(site)}<a class="wordmark" href="${url('index.html')}">${e(site.name)}<span class="brand-dot"></span></a><p>© ${new Date().getUTCFullYear()} ${e(site.name)} · ${e(site.subtitle)}</p></footer><div class="viewer" id="viewer" role="dialog" aria-modal="true" aria-label="照片檢視器" hidden><div class="viewer-bar"><span id="viewer-count"></span><button type="button" id="viewer-close" aria-label="關閉照片檢視器">關閉 ✕</button></div><button class="viewer-prev" id="viewer-prev" type="button" aria-label="上一張照片">←</button><figure><img id="viewer-image" alt=""><figcaption id="viewer-caption"></figcaption></figure><button class="viewer-next" id="viewer-next" type="button" aria-label="下一張照片">→</button><p class="sr-only" aria-live="polite" id="viewer-status"></p></div></body></html>`;
}
export const COPY = {
  workTitle: '每一種視角，\n都有故事。',
  workNote: '活動的溫度、物件的質感，\n以及鏡頭前真實的你。',
  aboutTitle: '觀察細節。\n記錄真實。',
  contactTitle: '下一個故事，\n一起完成。',
  heroCaption: 'LIGHT. MOMENTS. STORIES.',
  heroLink: '探索攝影作品',
  heroMeta: 'IN EVERY FRAME,\nA DIFFERENT STORY.',
  heroLabel: '獨立攝影作品集\nPHOTO PORTFOLIO',
  contactLink: '聊聊你的拍攝計畫',
};
function albumURL(base, slug, images) {
  return typeof images === 'function'
    ? base + '/?album=' + encodeURIComponent(slug)
    : base + '/albums/' + encodeURIComponent(slug) + '/';
}
export function home(site, albums, base, images = {}) {
  const featured = chosenAlbum(site, albums);
  const useCover = featured && site.featuredSlug;
  const featureURL = featured ? base + '/?album=' + encodeURIComponent(featured.slug) : '#work';
  const lines = (key) => e(site[key] ?? COPY[key]).replace(/\n/g, '<br>');
  const catName = (id) => site.categories.find((c) => c.id === id)?.name || '';
  const cards = albums
    .map(
      (a) =>
        `<article class="album-card span-${a.span}" data-slug="${e(a.slug)}" data-category="${e(a.category)}"><a href="${base}/albums/${a.slug}/"><div class="image-wrap">${imageTag(a.cover, base, `alt="${e(a.coverAlt)}" loading="lazy" decoding="async" width="1600" height="1100" style="object-position:${e(a.coverPosition || '50% 50%')}"`, images)}<span class="card-id">${a.photos.length} 張</span><span class="image-arrow" aria-hidden="true">↗</span></div><div class="card-caption"><div><span class="eyebrow">${e(a.label || catName(a.category))}</span><h3>${e(a.title)}</h3></div><span class="card-year">${e(a.year || '')}</span></div></a></article>`,
    )
    .join('');
  const projectIndex = albums.length ? `<details class="project-index"><summary>攝影系列索引 <span>${albums.length} 組作品</span></summary><nav aria-label="攝影系列索引">${albums.map(a => `<a href="${albumURL(base,a.slug,images)}">${imageTag(a.cover,base,'alt="" loading="lazy" decoding="async"',images)}<strong>${e(a.title)}</strong><small>${e(catName(a.category))} · ${a.photos.length} 張</small><span aria-hidden="true">↗</span></a>`).join('')}</nav></details>` : '';
  const work = `<section id="work" class="work section"><div class="section-heading"><div><p class="eyebrow">SELECTED WORK / 精選作品</p><h2>${lines('workTitle')}</h2></div><p class="section-note">${lines('workNote')}</p></div>${projectIndex}<div class="work-tools"><div class="filters" role="group" aria-label="攝影分類"><button type="button" class="active" data-filter="all" aria-pressed="true">全部作品 <span>${String(albums.length).padStart(2, '0')}</span></button>${site.categories.map((c) => `<button type="button" data-filter="${e(c.id)}" aria-pressed="false">${e(c.name)} <span>${String(albums.filter((a) => a.category === c.id).length).padStart(2, '0')}</span></button>`).join('')}</div><div class="layout-switch" role="group" aria-label="作品排列"><button type="button" data-layout="editorial" aria-label="編輯式排列" aria-pressed="${site.layout === 'editorial'}">▦</button><button type="button" data-layout="grid" aria-label="等寬網格" aria-pressed="${site.layout === 'grid'}">▥</button><button type="button" data-layout="list" aria-label="單欄排列" aria-pressed="${site.layout === 'list'}">☰</button></div></div><p id="filter-status" class="sr-only" aria-live="polite"></p><div id="album-grid" class="album-grid" data-layout="${site.layout}">${cards}</div><p class="empty" ${albums.length ? 'hidden' : ''}>目前沒有公開作品，敬請期待。</p></section>`;
  const about = `<section id="about" class="about section"><p class="eyebrow">BEHIND THE LENS / 關於攝影</p><div><h2>${lines('aboutTitle')}</h2><p class="about-copy">${e(site.about)}</p><div class="services">${site.categories.map((c, i) => `<div><span>0${i + 1}</span><h3>${e(c.name)}</h3><span>${e(c.english)} ↗</span></div>`).join('')}</div></div></section>`;
  const contact = `<section id="contact" class="contact section"><p class="eyebrow">LET’S CREATE SOMETHING / 合作邀約</p><h2>${lines('contactTitle')}</h2><div class="contact-links">${site.email ? `<a class="primary-link" href="mailto:${e(site.email)}">${lines('contactLink')} ↗</a>` : (external(site.line,platforms.line[1]) || external(site.instagram,platforms.instagram[1]) ? '' : '<p>聯絡方式尚未公開，你可以先整理並複製拍攝需求。</p>')}${site.instagram ? `<a href="${e(site.instagram)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>` : ''}</div>${inquiryForm(site)}</section>`;
  const sections = { work, about, contact };
  return page(
    site,
    `<section class="hero" data-hero="${site.heroLayout || 'split'}"><div class="hero-copy"><p class="eyebrow"><span class="status-dot"></span> ${e(site.subtitle)}</p><h1>${e(site.headline).replace(/\n/g, '<br>')}</h1><p class="hero-intro">${e(site.intro)}</p><a class="hero-link" href="${featureURL}">${featured ? '觀看 ' + e(featured.title) + ' · ' + featured.photos.length + ' 張' : lines('heroLink')} <span>↓</span></a><div class="hero-meta"><span>${lines('heroMeta')}</span><span>${lines('heroLabel')}</span></div></div><figure class="hero-photo">${featured ? `<a class="featured-hit" href="${featureURL}" aria-label="觀看 ${e(featured.title)}"></a>` : ''}${imageTag(useCover ? featured.cover : site.hero, base, `alt="${e(useCover ? featured.coverAlt : site.heroAlt)}" fetchpriority="high" width="1600" height="1100" style="--hero-zoom:${(site.heroZoom ?? 100) / 100};--hero-focus:${e((useCover ? featured.coverPosition : site.heroPosition) || '50% 50%')};object-position:${e((useCover ? featured.coverPosition : site.heroPosition) || '50% 50%')}"`, images)}<figcaption><span>${lines('heroCaption')}</span><span>↗</span></figcaption></figure></section>${[site.hero, ...albums.map((a) => a.cover)].some((p) => p.includes('assets/sample-')) ? '<div class="demo-note">示範作品集　/　插畫為版型示意</div>' : ''}${site.sections.map((s) => sections[s]).join('')}`,
    base,
  );
}
export function album(site, a, base, images = {}, editing = false, collection = []) {
  const options = galleryOptions(a);
  let photoIndex = 0;
  const figure = (p, i) =>
    `<figure class="photo span-${p.span}" style="${photoStyle(p)}"><button class="photo-open" type="button" data-photo="${i}" aria-label="放大照片：${e(p.alt)}">${photoMarkup(p, imageTag(p.image, base, `alt="${e(p.alt)}" loading="${i ? 'lazy' : 'eager'}" decoding="async" width="1600" height="1100"`, images))}</button>${p.caption ? `<figcaption style="white-space:pre-line;font-size:${[14,18,24,32].includes(p.captionSize) ? p.captionSize : 14}px">${e(p.caption)}</figcaption>` : ''}</figure>`;
  const units = blocks(a.photos);
  const slots = storyLayout(a, units.length);
  const inserts = pos => slots[pos].map(index => storyMarkup(a.storyBlocks[index], index, !editing)).join('');
  const photos = units
    .map((unit, position) => {
      const html = unit.map((p) => figure(p, photoIndex++)).join('');
      const pattern = unit[0].pattern;
      return inserts(position) + (unit[0].group &&
        ((pattern === 'pair' && unit.length === 2) || (pattern === 'story' && unit.length === 4))
        ? `<div class="photo-group" data-pattern="${pattern}">${html}</div>`
        : html);
    })
    .join('') + inserts(units.length);
  const visible = collection.filter(item => item.published);
  const index = visible.findIndex(item => item.slug === a.slug);
  const next = index >= 0 && visible.length > 1 ? visible[(index+1)%visible.length] : null;
  const nextProject = next ? `<a class="next-project" href="${albumURL(base,next.slug,images)}">${imageTag(next.cover,base,`alt="" loading="lazy" style="object-position:${e(next.coverPosition || '50% 50%')}"`,images)}<div><small>下一組作品</small><strong>${e(next.title)}</strong></div><span aria-hidden="true">→</span></a>` : '';
  const inquiryURL = base + '/?reference=' + encodeURIComponent(a.title) + '&amp;category=' + encodeURIComponent(a.category) + '#contact';
  const inquire = site.email || external(site.line,platforms.line[1]) || external(site.instagram,platforms.instagram[1]);
  return page(
    site,
    `<section class="album-intro section"><a class="back-link" href="${base}/index.html#work">← 返回作品</a><p class="eyebrow">${e(a.label || a.category)} · ${e(a.year || '')}</p><h1>${e(a.title)}</h1><p>${e(a.description)}</p></section><section class="photo-grid section gallery-layout" data-gallery-layout="${options.layout}" data-gallery-background="${options.background}" style="--gallery-columns:${options.columns};--gallery-gap:${options.gap}px" aria-label="${e(a.title)}相簿">${photos}</section>${a.drivePublic === true && driveURL(a.driveUrl) ? `<div class="section delivery"><a class="primary-link" href="${e(driveURL(a.driveUrl))}" target="_blank" rel="noopener noreferrer">${e(a.driveLabel || '查看完整相簿')} ↗</a></div>` : ''}<section class="album-end section">${nextProject}<div class="album-return"><a href="${base}/index.html#work">← 所有作品</a><a class="primary-link" href="${inquiryURL}">${inquire ? '詢問類似拍攝' : '整理類似拍攝需求'} ↗</a></div></section>`,
    base,
    { title: a.title + ' · ' + site.name, description: a.description },
  );
}

export function imageTag(path, base, attributes, manifest = {}) {
  if (typeof manifest === 'function')
    return `<img src="${e(manifest(path))}" ${attributes.replace(/\s?width="\d+"\s?height="\d+"/, '')}>`;
  const variants = manifest[path];
  if (!variants) return `<img src="${e(assetURL(path, base))}" ${attributes}>`;
  const largest = variants.at(-1);
  const srcset = variants.map((v) => `${assetURL(v.file, base)} ${v.width}w`).join(', ');
  return `<img src="${e(assetURL(largest.file, base))}" srcset="${e(srcset)}" sizes="(max-width:600px) 88vw, (max-width:1000px) 90vw, 65vw" ${attributes.replace(/\s?width="\d+"\s?height="\d+"/, '')} width="${largest.width}" height="${largest.height}">`;
}
