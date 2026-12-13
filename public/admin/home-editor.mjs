import { platforms, socialKeys } from '../assets/links.mjs';
import { COPY } from '../assets/render.mjs?v=round1';
import { escapeHTML as esc } from '../assets/content.mjs?v=design1';
const $ = (id) => document.getElementById(id);
const sectionNames = { work: '精選作品', about: '關於我', contact: '聯絡合作' };
export const ordered = (albums) =>
  [...albums].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
function field(key, label, max = 300, rows = 0) {
  const attrs = `data-site="${key}" maxlength="${max}"`;
  return `<label class="field">${label}${rows ? `<textarea ${attrs} rows="${rows}"></textarea>` : `<input ${attrs}>`}</label>`;
}
function choices(key, label, options) {
  return `<label class="field">${label}<select data-site="${key}">${Object.entries(options)
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join('')}</select></label>`;
}
function range(key, label, min, max, unit = '%') {
  return `<label class="tune">${label}<input type="range" data-site="${key}" min="${min}" max="${max}"><output></output><small>${unit}</small></label>`;
}
function group(id, name, content) {
  return `<details id="group-${id}"><summary>${name}</summary><div>${content}</div></details>`;
}
export function setupHome({ get, edit, upload, pick, openAlbum, imageURL }) {
  const root = $('home-fields');
  root.innerHTML = [
    group(
      'hero',
      '主視覺與品牌',
      choices('heroLayout', '主圖版型', { split: '左文右圖', reverse: '左圖右文', banner: '滿版橫幅' }) +
        '<button class="wide-button" id="hero-upload">＋ 上傳首頁主圖</button><input type="file" id="hero-file" accept="image/jpeg,image/png,image/webp,image/avif" hidden><p class="field-hint">或從相簿選圖。主圖會獨立顯示在首頁，即使來源相簿未公開。</p><div id="hero-choices"></div>' +
        range('heroZoom', '主圖放大', 100, 400) +
        range('heroX', '水平焦點', 0, 100) +
        range('heroY', '垂直焦點', 0, 100) +
        field('heroAlt', '主圖描述') +
        field('name', '網站名稱', 80) +
        field('subtitle', '英文副標', 150) +
        field('headline', '首頁主標', 150, 2) +
        field('intro', '首頁介紹', 5000, 3) +
        field('heroLink', '作品按鈕') +
        field('heroCaption', '主圖圖說') +
        field('heroMeta', '左下角文字', 300, 2) +
        field('heroLabel', '右下角文字', 300, 2),
    ),
    group(
      'style',
      '色調與區塊順序',
      choices('theme', '整站色調', { paper: '暖白', dark: '深色', sand: '暖沙' }) +
        '<div id="section-order"></div>',
    ),
    group(
      'work',
      '精選作品與相簿順序',
      '<label class="field">首屏精選作品<select id="featured-slug"></select></label>' +
        choices('layout', '作品排列', { editorial: '編輯式跨欄', grid: '等寬網格', list: '單欄' }) +
        choices('columns', '桌機欄數', { 2: '2 欄', 3: '3 欄', 4: '4 欄' }) +
        range('gap', '卡片間距', 8, 64, 'px') +
        field('workTitle', '作品標題', 300, 2) +
        field('workNote', '作品簡介', 300, 3) +
        '<p class="field-hint">勾選要在發佈時公開的相簿。點名稱可編輯照片。</p><div id="album-order"></div>',
    ),
    group(
      'about',
      '關於我',
      field('aboutTitle', '關於標題', 300, 2) + field('about', '自我介紹', 5000, 6),
    ),
    group(
      'contact',
      '聯絡合作',
      field('contactTitle', '合作標題', 300, 2) +
        field('contactLink', '聯絡按鈕') +
        field('email', 'Email（可留空）') +
        field('instagram', 'Instagram 個人頁網址（可留空）') +
        field('threads', 'Threads 網址') +
        field('behance', 'Behance 網址') +
        field('line', 'LINE 網址') +
        '<p>頁尾圖示順序</p><div id="social-order"></div>',
    ),
  ].join('');
  function showGroup(key, focus) {
    const d = $('group-' + key);
    if (!d) return;
    d.open = true;
    const target = root.querySelector('[data-site="' + focus + '"]');
    (target || d).scrollIntoView({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  }
  $('group-hero').open = true;
  $('hero-upload').onclick = () => $('hero-file').click();
  $('hero-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (file) await upload(file);
    e.target.value = '';
  };
  $('home-categories').onclick = () => $('site-settings').click();
  root.oninput = (e) => {
    const key = e.target.dataset.site;
    if (!key) return;
    const value =
      e.target.type === 'range' || key === 'columns' ? Number(e.target.value) : e.target.value;
    if (e.target.type === 'range') e.target.nextElementSibling.textContent = value;
    const data =
      key === 'heroX' || key === 'heroY'
        ? {
            heroPosition: ['heroX', 'heroY']
              .map((k) => root.querySelector('[data-site="' + k + '"]').value + '%')
              .join(' '),
          }
        : { [key]: value };
    edit(() => Object.assign(get().site, data), 'home-' + key, false);
  };
  function rows(container, items, section) {
    const target = $(container);
    target.replaceChildren();
    items.forEach((item, index) => {
      const name = section ? sectionNames[item] : item.title;
      const row = document.createElement('div');
      row.className = 'order-row';
      if (section) row.innerHTML = '<span>' + name + '</span>';
      else {
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = item.published;
        check.disabled = !item.photos.length;
        check.setAttribute('aria-label', '發佈時公開 ' + name);
        check.onchange = () =>
          edit(() => {
            item.published = check.checked;
          });
        const link = document.createElement('button');
        link.textContent = name;
        link.onclick = () => openAlbum(item);
        row.append(check, link);
      }
      for (const step of [-1, 1]) {
        const button = document.createElement('button');
        button.textContent = step < 0 ? '↑' : '↓';
        button.setAttribute('aria-label', name + (step < 0 ? ' 上移' : ' 下移'));
        button.disabled = index + step < 0 || index + step >= items.length;
        button.onclick = () =>
          edit(() => {
            const next = [...items];
            next.splice(index, 1);
            next.splice(index + step, 0, item);
            if (section) get().site.sections = next;
            else next.forEach((a, i) => (a.order = i + 1));
          });
        row.append(button);
      }
      target.append(row);
    });
  }
  function refresh() {
    const { site, albums } = get();
    const [heroX, heroY] = (site.heroPosition || '50% 50%').split(' ').map(parseFloat);
    const values = { ...COPY, heroLayout: 'split', heroZoom: 100, ...site, heroX, heroY };
    for (const input of root.querySelectorAll('[data-site]')) {
      input.value = values[input.dataset.site] ?? '';
      if (input.type === 'range') input.nextElementSibling.textContent = input.value;
    }
    const featured = $('featured-slug');
    featured.replaceChildren(
      new Option('自動選取實拍作品', '@auto'),
      new Option('連到全部作品', ''),
      ...ordered(albums.filter((a) => a.published)).map((a) => new Option(a.title, a.slug)),
    );
    featured.value = site.featuredSlug ?? '@auto';
    featured.onchange = () =>
      edit(() => {
        if (featured.value === '@auto') delete site.featuredSlug;
        else site.featuredSlug = featured.value;
      });
    const order = socialKeys(site),
      controls = $('social-order');
    controls.replaceChildren();
    for (const [index, key] of order.entries()) {
      const row = document.createElement('div');
      row.className = 'order-row';
      const label = document.createElement('span');
      label.textContent = platforms[key][0];
      row.append(label);
      for (const delta of [-1, 1]) {
        const b = document.createElement('button');
        b.textContent = delta < 0 ? '↑' : '↓';
        b.setAttribute('aria-label', label.textContent + (delta < 0 ? ' 上移' : ' 下移'));
        b.disabled = !order[index + delta];
        b.onclick = () =>
          edit(() => {
            const next = [...order];
            next.splice(index, 1);
            next.splice(index + delta, 0, key);
            site.socialOrder = next;
          });
        row.append(b);
      }
      controls.append(row);
    }
    rows('section-order', site.sections, true);
    rows('album-order', ordered(albums), false);
    const list = $('hero-choices'),
      scroll = list.scrollTop;
    const photos = new Map();
    for (const a of albums)
      for (const p of a.photos) if (!photos.has(p.image)) photos.set(p.image, { ...p, title: a.title });
    if (!photos.has(site.hero))
      photos.set(site.hero, { image: site.hero, alt: site.heroAlt, title: '目前主圖' });
    list.innerHTML = [...photos.values()]
      .map(
        (p, i) =>
          `<button title="${esc(p.title + ' · ' + p.alt)}" aria-pressed="${p.image === site.hero}" data-index="${i}"><img src="${esc(imageURL(p.image))}" loading="lazy" alt="${esc(p.alt)}"></button>`,
      )
      .join('');
    list.scrollTop = scroll;
    list.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) pick([...photos.values()][Number(b.dataset.index)]);
    };
  }
  return { refresh, showGroup };
}
