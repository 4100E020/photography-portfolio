import { bindInquiry } from './inquiry.mjs';
import { API } from './api.mjs';
import { home, album } from './render.mjs?v=portfolio7';
import { validate } from './content.mjs?v=design1';
const base = new URL('../', import.meta.url).pathname.replace(/\/$/, '');
async function showRelease() {
  const response = await fetch(API + '/public', {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('無法取得發佈版本');
  const { data, revision } = await response.json();
  if (!data) return;
  const { site, albums } = validate(data.site, data.albums);
  const id =
    new URL(location.href).searchParams.get('album') ||
    location.pathname.match(/\/albums\/([-a-z0-9]+)\//)?.[1];
  const item = albums.find((a) => a.slug === id);
  const src = (path) =>
    path.startsWith('uploads/') ? API + '/image?path=' + encodeURIComponent(path) : base + '/' + path;
  const html = item ? album(site, item, base, src, false, albums) : home(site, albums, base, src);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const card of doc.querySelectorAll('[data-slug]'))
    card.querySelector('a').href = base + '/?album=' + encodeURIComponent(card.dataset.slug);
  document.title = doc.title;
  document.documentElement.dataset.theme = site.theme;
  document.documentElement.dataset.release = revision;
  document.body.replaceWith(doc.body);
  const description = doc.querySelector('meta[name="description"]')?.content;
  if (description) document.querySelector('meta[name=description]').content = description;
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
try {
  await showRelease();
} catch {
  const note = document.createElement('p');
  note.className = 'offline-note';
  note.textContent = '目前無法讀取最新作品，暫時顯示示範版。';
  document.body.prepend(note);
} finally {
  document.documentElement.classList.remove('loading-release');
}
bindInquiry(document, new URLSearchParams(location.search));
const grid = document.querySelector('#album-grid');
if (grid) {
  const filters = [...document.querySelectorAll('[data-filter]')];
  filters.forEach((button) =>
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;
      let count = 0;
      document.querySelectorAll('.album-card').forEach((card) => {
        card.hidden = filter !== 'all' && card.dataset.category !== filter;
        if (!card.hidden) count++;
      });
      filters.forEach((b) => {
        b.classList.toggle('active', b === button);
        b.setAttribute('aria-pressed', String(b === button));
      });
      document.querySelector('#filter-status').textContent = `顯示 ${count} 個相簿`;
      document.querySelector('.empty').hidden = count > 0;
    }),
  );
  document.querySelectorAll('[data-layout]').forEach((b) => {
    if (b.tagName !== 'BUTTON') return;
    b.addEventListener('click', () => {
      grid.dataset.layout = b.dataset.layout;
      document
        .querySelectorAll('button[data-layout]')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
  });
}
const viewer = document.querySelector('#viewer');
const photos = [...document.querySelectorAll('[data-photo]')];
if (photos.length && viewer) {
  let current = 0,
    trigger = null,
    touchX = null;
  const image = document.querySelector('#viewer-image');
  function render() {
    const source = photos[current].querySelector('img');
    image.src = source.currentSrc || source.src;
    image.alt = source.alt;
    document.querySelector('#viewer-caption').textContent =
      photos[current].closest('figure').querySelector('figcaption')?.textContent || '';
    document.querySelector('#viewer-count').textContent = `${current + 1} / ${photos.length}`;
    document.querySelector('#viewer-status').textContent =
      `第 ${current + 1} 張，共 ${photos.length} 張。${source.alt}`;
  }
  function close() {
    viewer.hidden = true;
    document.body.classList.remove('viewer-open');
    image.removeAttribute('src');
    trigger?.focus();
  }
  function next(step) {
    current = (current + step + photos.length) % photos.length;
    render();
  }
  photos.forEach((button, i) =>
    button.addEventListener('click', () => {
      trigger = button;
      current = i;
      render();
      viewer.hidden = false;
      document.body.classList.add('viewer-open');
      document.querySelector('#viewer-close').focus();
    }),
  );
  document.querySelector('#viewer-close').addEventListener('click', close);
  document.querySelector('#viewer-prev').addEventListener('click', () => next(-1));
  document.querySelector('#viewer-next').addEventListener('click', () => next(1));
  viewer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowRight') next(1);
    if (event.key === 'ArrowLeft') next(-1);
    if (event.key === 'Tab') {
      const buttons = [...viewer.querySelectorAll('button')];
      const first = buttons[0],
        last = buttons.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  viewer.addEventListener(
    'touchstart',
    (e) => {
      touchX = e.changedTouches[0].clientX;
    },
    { passive: true },
  );
  viewer.addEventListener(
    'touchend',
    (e) => {
      if (touchX !== null) {
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 60) next(dx < 0 ? 1 : -1);
        touchX = null;
      }
    },
    { passive: true },
  );
}
