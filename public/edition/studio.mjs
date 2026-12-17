import { readLayout, saveLayout, getImage } from './sync.mjs';
import { featureHTML } from './feature.mjs';
import * as cloud from '../admin/cloud.mjs?v=google6';
import { googleClientId } from '../admin/google-client.mjs';
import { esc, source, original, sequence, rowHTML } from './layout.mjs';
import { kinds, hasText } from '../assets/story.mjs';
const $ = (id) => document.getElementById(id),
  status = (s) => ($('sync').textContent = s);
let site,
  home,
  homeMode = false;
let db,
  albums = [],
  revision,
  active,
  rows = [],
  images = new Map(),
  urls = new Map(),
  selected = -1,
  member = 0,
  reading = false,
  history = [],
  save = Promise.resolve(),
  switching = 0;
const openDB = () =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open('frame-edition-preview-v1', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('layouts');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
function read(key) {
  return new Promise((resolve, reject) => {
    const r = db.transaction('layouts').objectStore('layouts').get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const states = new Map();
const generations = new Map();
const currentKey = () => (homeMode ? 'home' : 'album/' + active?.slug);
function report(key, message, issue = '') {
  const state = states.get(key);
  if (state) Object.assign(state, { message, issue });
  if (key !== currentKey()) return;
  if (key === 'home') $('home-status').textContent = message;
  else status(message);
  $('sync-tools').hidden = !issue;
  $('sync-detail').textContent =
    issue === 'conflict' ? '兩份試排有差異，請選擇要接著編輯的版本。' : message;
  $('retry-sync').hidden = issue === 'conflict';
  $('use-local').hidden = $('use-remote').hidden = issue !== 'conflict';
}
function cache(key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('layouts', 'readwrite');
    tx.objectStore('layouts').put(value, 'cloud/' + key);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}
async function prepare(key, legacy) {
  const local = await read('cloud/' + key);
  const remote = await readLayout(key);
  const state = { revision: remote.revision, record: remote.document, dirty: false };
  if (local?.dirty || (!local && legacy)) {
    Object.assign(state, {
      record: local?.record || legacy,
      revision: local?.revision || 0,
      dirty: true,
    });
  }
  states.set(key, state);
  if (state.dirty && state.revision !== remote.revision) state.issue = 'conflict';
  return state;
}
function queueSave(key, record) {
  const state = states.get(key);
  const generation = (generations.get(key) || 0) + 1;
  generations.set(key, generation);
  state.record = record;
  state.dirty = true;
  report(
    key,
    state.issue === 'conflict' ? '已保留本機修改，雲端另有新版。' : '正在同步試排…',
    state.issue === 'conflict' ? 'conflict' : '',
  );
  save = save
    .then(async () => {
      if (generations.get(key) !== generation) return;
      const snapshot = () => ({ revision: state.revision, record, dirty: state.dirty });
      await cache(key, snapshot());
      if (state.issue === 'conflict') return;
      try {
        const saved = await saveLayout(key, state.revision, record);
        state.revision = saved.revision;
        state.dirty = generations.get(key) !== generation;
        await cache(key, snapshot());
        if (!state.dirty) report(key, '試排已存到雲端 · 版本 ' + saved.revision);
      } catch (error) {
        report(
          key,
          error.status === 409 ? '雲端已有其他裝置的修改。' : '已保留本機修改。' + error.message,
          error.status === 409 ? 'conflict' : 'retry',
        );
      }
    })
    .catch(() => report(key, '無法儲存本機副本，請保留分頁並重試。', 'retry'));
}
function ready(key, state) {
  if (state.dirty) queueSave(key, state.record);
  else
    report(
      key,
      state.revision ? '已載入雲端試排 · 版本 ' + state.revision : '已載入正式草稿副本，可開始試排。',
    );
}
function persist() {
  queueSave('album/' + active.slug, structuredClone({ rows, images }));
}
function change(fn) {
  history.push(structuredClone(rows));
  if (history.length > 35) history.shift();
  fn();
  draw();
  persist();
}
function pathURL(path) {
  return urls.get(path) || source(path);
}
async function pick(slug) {
  $('desk').inert = true;
  try {
    await loadAlbum(slug);
  } finally {
    $('desk').inert = false;
    if (active) $('albums').value = active.slug;
  }
}
async function loadAlbum(slug) {
  const turn = ++switching;
  await save;
  const a = albums.find((item) => item.slug === slug);
  if (!a) return;
  const key = 'album/' + slug;
  const state = await prepare(key, await read(revision + '/' + slug));
  const saved = state.record;
  for (const row of saved?.rows || [])
    for (const p of row.photos || [])
      if (p.image.startsWith('uploads/') && !urls.has(p.image))
        urls.set(p.image, URL.createObjectURL(await getImage(p.image)));
  if (turn !== switching) return;
  active = a;
  rows = saved?.rows || sequence(a);
  images = saved?.images || new Map();
  for (const [key, url] of urls)
    if (key.startsWith('preview:')) {
      URL.revokeObjectURL(url);
      urls.delete(key);
    }
  for (const [key, blob] of images) urls.set(key, URL.createObjectURL(blob));
  selected = -1;
  history = [];
  $('albums').value = slug;
  $('album-title').textContent = a.title;
  draw();
  ready(key, state);
}
function draw() {
  $('desk').classList.toggle('reading', reading);
  $('undo').disabled = reading || !history.length;
  $('read').textContent = reading ? '返回編輯' : '閱讀預覽';
  $('canvas').innerHTML =
    rows
      .map(
        (r, i) =>
          `<section class="row ${selected === i && !reading ? 'chosen' : ''}" data-row="${i}">${r.type === 'photos' ? rowHTML(r, pathURL, true) : reading ? rowHTML(r, pathURL) : `<button class="story-edit" data-edit>${rowHTML(r, pathURL, true) || '編輯區塊'}</button>`}</section>`,
      )
      .join('') || '<p>從「插入區塊」開始編排這本相簿。</p>';
  if (reading) {
    $('canvas')
      .querySelectorAll('.plate')
      .forEach((p) => (p.disabled = true));
    return;
  }
  $('canvas')
    .querySelectorAll('[data-image],[data-edit]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          selected = Number(b.closest('[data-row]').dataset.row);
          member = Number(b.dataset.image || 0);
          draw();
          inspector();
          $('inspect').showModal();
        }),
    );
}
function insert(row) {
  change(() => {
    selected = selected < 0 ? rows.length : selected + 1;
    rows.splice(selected, 0, row);
    member = 0;
  });
  inspector();
  $('inspect').showModal();
}
function inspector() {
  const row = rows[selected],
    p = row.photos?.[member],
    b = row.block;
  $('inspect-title').textContent = p ? '照片設定' : '文字與區塊';
  const input = (title, key, val, max = 1200) =>
    `<label>${title}<textarea rows="2" maxlength="${max}" data-key="${key}">${esc(val || '')}</textarea></label>`;
  const select = (title, key, val, opts) =>
    `<label>${title}<select data-key="${key}">${opts.map(([v, label]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
  const range = (title, key, val, min, max) =>
    `<label>${title}<input type="range" min="${min}" max="${max}" value="${val}" data-key="${key}"></label>`;
  $('fields').innerHTML = p
    ? input('照片說明', 'caption', p.caption) +
      select(
        '說明字級',
        'captionSize',
        p.captionSize || 14,
        [14, 18, 24, 32].map((v) => [v, v + ' px']),
      ) +
      range('照片寬度', 'width', p.width ?? 100, 20, 100) +
      select('裁切比例', 'ratio', p.ratio || 'original', [
        ['original', '原始比例'],
        ['square', '正方形'],
        ['landscape', '橫幅 3:2'],
        ['portrait', '直幅 2:3'],
        ...(p.ratio && !['original', 'square', 'landscape', 'portrait'].includes(p.ratio)
          ? [[esc(p.ratio), '目前比例']]
          : []),
      ]) +
      select('邊框', 'frame', p.frame || 'none', [
        ['none', '無'],
        ['white', '白框'],
        ['black', '黑框'],
      ]) +
      range('邊框粗細', 'frameSize', p.frameSize ?? 12, 0, 80)
    : select('區塊類型', 'kind', b.kind, Object.entries(kinds)) +
      (hasText(b.kind)
        ? input('內容', 'text', b.text, 5000) +
          select('文字對齊', 'align', b.align || 'left', [
            ['left', '靠左'],
            ['center', '置中'],
            ['right', '靠右'],
          ])
        : '') +
      (b.kind === 'link' ? input('HTTPS 網址', 'url', b.url) : '') +
      select('尺寸', 'size', b.size || 'normal', [
        ['small', '小'],
        ['normal', '中'],
        ['large', '大'],
      ]);
  $('fields')
    .querySelectorAll('[data-key]')
    .forEach((el) => {
      el.oninput = () => {
        const key = el.dataset.key;
        change(() => {
          (p || b)[key] = el.type === 'range' || key === 'captionSize' ? Number(el.value) : el.value;
        });
        if (key === 'kind') inspector();
      };
    });
  if (p) {
    const actions = document.createElement('div');
    actions.className = 'group-actions';
    for (const [count, label] of [
      [2, '雙圖並排'],
      [4, '1＋2＋1'],
    ]) {
      const next = rows.slice(selected, selected + count),
        button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = next.length !== count || next.some((r) => r.photos?.length !== 1);
      button.onclick = () => {
        change(() =>
          rows.splice(selected, count, { type: 'photos', photos: next.flatMap((r) => r.photos) }),
        );
        inspector();
      };
      actions.append(button);
    }
    if (row.photos.length > 1) {
      const split = document.createElement('button');
      split.type = 'button';
      split.textContent = '拆開群組';
      split.onclick = () => {
        change(() =>
          rows.splice(selected, 1, ...row.photos.map((photo) => ({ type: 'photos', photos: [photo] }))),
        );
        member = 0;
        inspector();
      };
      actions.append(split);
    }
    $('fields').append(actions);
  }
  $('up').disabled = selected === 0;
  $('down').disabled = selected === rows.length - 1;
}
function move(d) {
  change(() => {
    const [r] = rows.splice(selected, 1);
    selected += d;
    rows.splice(selected, 0, r);
  });
  inspector();
}
$('up').onclick = () => move(-1);
$('down').onclick = () => move(1);
$('remove').onclick = () => {
  change(() => {
    rows.splice(selected, 1);
    selected = -1;
  });
  $('inspect').close();
};
$('undo').onclick = () => {
  rows = history.pop();
  selected = -1;
  draw();
  persist();
};
$('add-text').onclick = () =>
  insert({ type: 'story', block: { kind: 'text', text: '', size: 'normal' } });
$('add-line').onclick = () => insert({ type: 'story', block: { kind: 'divider' } });
$('add-photo').onclick = () => $('files').click();
$('files').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  if (
    files.some(
      (f) => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 12 * 1024 * 1024,
    )
  ) {
    status('請選擇 12 MB 以內的 JPEG、PNG 或 WebP 照片。');
    return;
  }
  change(() => {
    const additions = files.map((f) => {
      const key = 'preview:' + crypto.randomUUID();
      images.set(key, f);
      urls.set(key, URL.createObjectURL(f));
      return { type: 'photos', photos: [{ image: key, alt: f.name, span: 'wide' }] };
    });
    selected = selected < 0 ? rows.length : selected + 1;
    rows.splice(selected, 0, ...additions);
  });
};
$('read').onclick = () => {
  reading = !reading;
  draw();
};
$('albums').onchange = (e) => pick(e.target.value).catch(() => status('無法讀取試排，請重新載入。'));
async function openStudio(credential) {
  try {
    if (credential) await cloud.login(credential, false);
    const remote = await cloud.loadCloud((msg) => ($('login-status').textContent = msg));
    db = await openDB();
    revision = remote.revision;
    albums = remote.data.albums;
    site = remote.data.site;
    const homeState = await prepare('home', await read('home/' + revision));
    home = structuredClone(homeState.record || {});
    ready('home', homeState);
    for (const [key, blob] of remote.assets) urls.set(key, URL.createObjectURL(blob));
    $('albums').replaceChildren(...albums.map((a) => new Option(a.title, a.slug)));
    if (albums.length) await pick((albums.find(original) || albums[0]).slug);
    else throw Error('雲端草稿目前沒有相簿可供試排。');
    $('gate').hidden = true;
    $('desk').hidden = false;
    $('logout').hidden = false;
  } catch (e) {
    $('login-status').textContent = e.message;
  }
}
$('logout').onclick = async () => {
  await save;
  try {
    await cloud.logout();
  } finally {
    location.reload();
  }
};
function initGoogle() {
  google.accounts.id.initialize({
    client_id: googleClientId,
    callback: (r) => openStudio(r.credential),
    auto_select: false,
  });
  google.accounts.id.renderButton($('signin'), { type: 'standard', size: 'large', locale: 'zh_TW' });
}
const gis = document.createElement('script');
gis.src = 'https://accounts.google.com/gsi/client';
gis.onload = initGoogle;
gis.onerror = () => ($('login-status').textContent = '無法連線到 Google，請重新整理。');
document.head.append(gis);
if (cloud.signedIn()) openStudio();
setInterval(() => {
  if (!$('desk').hidden && !cloud.signedIn()) location.reload();
}, 5000);

function drawHome() {
  const draft = { ...site, ...home },
    publicAlbums = albums.filter((a) => a.published);
  const featured =
    publicAlbums.find((a) => a.slug === draft.featuredSlug) ||
    publicAlbums.find(original) ||
    publicAlbums[0];
  const category = (a) => site.categories.find((c) => c.id === a.category)?.name || '攝影系列';
  const img = (path, alt = '') => `<img src="${esc(pathURL(path))}" alt="${esc(alt)}">`;
  $('home-canvas').innerHTML = featureHTML(draft, featured, category, img, () => '#');
  $('home-about').textContent = draft.about;
  $('home-canvas').onclick = (e) => {
    e.preventDefault();
    if (e.target.closest('[data-frame]') && featured) {
      const list = [
        { image: featured.cover, alt: featured.coverAlt },
        ...featured.photos.filter((p) => p.image !== featured.cover),
      ];
      const selected = e.target.closest('[data-frame]'),
        item = list[Number(selected.dataset.frame)];
      $('hero-image').innerHTML = img(item.image, item.alt);
      $('home-canvas')
        .querySelectorAll('[data-frame]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === selected)));
    } else editHome();
  };
}
function editHome() {
  const current = { ...site, ...home },
    fields = $('fields');
  $('inspect-title').textContent = '首頁內容';
  for (const id of ['up', 'down', 'remove']) $(id).hidden = true;
  fields.innerHTML =
    `<label>精選系列<select id="home-series"><option value="">自動選擇實拍系列</option>${albums
      .filter((a) => a.published)
      .map((a) => `<option value="${esc(a.slug)}">${esc(a.title)}</option>`)
      .join('')}</select></label>` +
    [
      ['subtitle', '副標'],
      ['intro', '首頁介紹'],
      ['about', '關於攝影師'],
    ]
      .map(
        ([key, label]) =>
          `<label>${label}<textarea maxlength="5000" data-home="${key}">${esc(current[key] || '')}</textarea></label>`,
      )
      .join('');
  const saveHome = () => {
    drawHome();
    queueSave('home', structuredClone(home));
  };
  $('home-series').value = current.featuredSlug || '';
  $('home-series').onchange = (e) => {
    home.featuredSlug = e.target.value;
    saveHome();
  };
  fields.querySelectorAll('[data-home]').forEach(
    (el) =>
      (el.oninput = () => {
        home[el.dataset.home] = el.value;
        saveHome();
      }),
  );
  $('inspect').showModal();
}
$('mode').onclick = () => {
  homeMode = !homeMode;
  $('album-desk').hidden = homeMode;
  $('home-desk').hidden = !homeMode;
  $('read').hidden = $('undo').hidden = homeMode;
  $('mode-title').textContent = homeMode ? '首頁編排' : '相簿編排';
  $('mode').textContent = homeMode ? '編輯相簿' : '編輯首頁';
  const current = states.get(currentKey());
  if (current) report(currentKey(), current.message || '可開始試排。', current.issue);
  if (homeMode) drawHome();
  else draw();
};
$('home-edit').onclick = editHome;
$('inspect').addEventListener('close', () => {
  for (const id of ['up', 'down', 'remove']) $(id).hidden = false;
});

$('retry-sync').onclick = () => {
  const key = currentKey();
  queueSave(key, states.get(key).record);
};
async function resolveConflict(local) {
  const key = currentKey(),
    state = states.get(key);
  if (
    !confirm(
      local ? '要用這台裝置的試排取代此項目的雲端版本嗎？' : '要用雲端版本取代此項目的本機試排嗎？',
    )
  )
    return;
  try {
    await save;
    const remote = await readLayout(key);
    if (local) {
      state.revision = remote.revision;
      state.issue = '';
      queueSave(key, state.record);
    } else {
      await cache(key, { revision: remote.revision, record: remote.document, dirty: false });
      if (key === 'home') {
        home = structuredClone(remote.document || {});
        states.set(key, { revision: remote.revision, record: home });
        drawHome();
        report(key, '已載入雲端試排 · 版本 ' + remote.revision);
      } else await pick(active.slug);
    }
  } catch {
    report(key, '暫時無法連線，請稍後再試。', 'conflict');
  }
}
$('use-local').onclick = () => resolveConflict(true);
$('use-remote').onclick = () => resolveConflict(false);
window.addEventListener('online', () => {
  for (const [key, state] of states) if (state.issue === 'retry') queueSave(key, state.record);
});

window.addEventListener('beforeunload', (event) => {
  if ([...states.values()].some((state) => state.dirty)) {
    event.preventDefault();
    event.returnValue = '';
  }
});
