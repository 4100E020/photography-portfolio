import { kinds, hasText, slot, storyLayout, storyMarkup, shiftStory, retainPositions, dropStory, storyLink } from '../assets/story.mjs';
import { blocks, groupPhotos, ungroup, moveBlock } from '../assets/groups.mjs';
import { setupDrive } from './drive-picker.mjs';
import { driveURL, platforms, external } from '../assets/links.mjs';
import { encodePhotoCanvas, imageExtension, uploadedImageType } from './photo-encoding.mjs';
import { readDraft, writeDraft, stamp } from './drafts.mjs?v=cloud1';
import * as cloud from './cloud.mjs?v=login5';
import { validate } from '../assets/content.mjs?v=design1';
import { createZip, readZip } from './zip.mjs';
import { galleryOptions, photoStyle, photoMarkup } from '../assets/gallery.mjs?v=design1';
import { home, album as albumPage } from '../assets/render.mjs?v=story4';
import { initDesigner } from './designer.mjs?v=cloud1';
import { setupHome, ordered } from './home-editor.mjs?v=story4';
const $ = (id) => document.getElementById(id);
const clone = (value) => structuredClone(value);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let remoteImages = {};
let localStamp = null,
  cloudRevision = 0,
  cloudSaved = -1,
  noticeTimer;
function flash(message, bad = false) {
  const node = $('notice');
  node.textContent = message;
  node.hidden = false;
  node.classList.toggle('failed', bad);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (node.hidden = true), bad ? 8500 : 3700);
}
function connection() {
  const signed = cloud.signedIn();
  $('account').textContent = signed ? '雲端管理' : '登入雲端';
  $('save').textContent = signed ? '儲存到雲端' : '儲存草稿';
  $('connection').textContent = signed
    ? cloudSaved === revision
      ? '已同步雲端 · 版本 ' + cloudRevision
      : syncIssue || '等待自動同步至雲端'
    : '本機自動儲存 · 登入後可跨裝置同步';
  $('signed-in').hidden = !signed;
  $('sign-in').hidden = signed;
}
let state,
  activeAlbumId,
  activePhotoId = null,
  selected = new Set(),
  mode = 'board',
  history = [],
  future = [],
  assets = new Map(),
  urls = new Map(),
  revision = 0,
  savedRevision = 0,
  saveTimer,
  saveChain = Promise.resolve(),
  lastGroup = '',
  lastEdit = 0,
  busy = false;
const album = () => state.albums.find((a) => a._id === activeAlbumId);
const activePhoto = () => album()?.photos.find((p) => p._id === activePhotoId);
function imageURL(path) {
  if (urls.has(path)) return urls.get(path);
  if (/^https?:\/\//.test(path)) return path;
  path = remoteImages[path]?.at(-1)?.file || path;
  return new URL('../' + String(path).replace(/^\/+/, ''), location.href).href;
}
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== null && value !== undefined) node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined)
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}
function status(message, failed = false) {
  $('save-status').textContent = message;
  $('save-dot').classList.toggle('failed', failed);
}
function error(message = '') {
  $('error').textContent = message;
  if (message) flash(message, true);
}
function friendly(e) {
  const names = {
    name: '網站名稱',
    headline: '首頁主標',
    intro: '首頁介紹',
    subtitle: '英文副標',
    heroAlt: '主圖描述',
    about: '自我介紹',
    email: 'Email',
    'Instagram URL': 'Instagram 個人頁網址',
    'album title': '相簿名稱',
    description: '專案介紹',
    category: '分類名稱',
    'category english': '分類英文',
  };
  const key = e.message.replace(/^Invalid /, '');
  return Object.hasOwn(names, key) ? '請檢查「' + names[key] + '」是否填寫完整、格式正確。' : e.message;
}
function ensureIds() {
  for (const a of state.albums) {
    a._id = crypto.randomUUID();
    for (const p of a.photos) p._id = crypto.randomUUID();
  }
}
let syncTimer, writing, syncIssue = '', paused = false, sessionLocked = false;
function lockStudio() {
  if (sessionLocked) return;
  sessionLocked = true;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  document.body.classList.add('locked');
  $('entry').hidden = false;
  $('entry').querySelector('[role=status]').textContent = '請重新登入以載入雲端草稿。';
  $('entry').dataset.reauthenticate = 'true';
}
function scheduleSync(delay = 1000) {
  clearTimeout(syncTimer);
  if (paused || sessionLocked) return;
  syncTimer = setTimeout(autoSync, delay);
}
async function autoSync() {
  if (paused || sessionLocked || cloudSaved === revision) return;
  if (!cloud.signedIn()) return lockStudio();
  if (writing || busy) return scheduleSync();
  const version = revision;
  writing = (async () => {
    try {
      const data = snapshot();
      validateDraft(data);
      const result = await cloud.saveCloud(data, new Map(assets), cloudRevision, message => status(message));
      cloudRevision = result.revision;
      cloudSaved = version;
      syncIssue = '';
      await flushLocal();
      if (revision !== version) scheduleSync();
    } catch (err) {
      if (!cloud.signedIn()) return lockStudio();
      if (err.status === 409) paused = true;
      syncIssue = paused ? '版本衝突 · 請開啟雲端管理選擇版本' : '尚未同步 · ' + friendly(err);
      if (!paused && (!navigator.onLine || !err.status || err.status >= 500)) scheduleSync(15000);
    } finally {
      writing = null;
      connection();
    }
  })();
  await writing;
}
window.addEventListener('online', () => scheduleSync(0));
window.addEventListener('pageshow', () => { if (state && !cloud.signedIn()) lockStudio(); });
setInterval(() => { if (state && !cloud.signedIn()) lockStudio(); }, 5000);
function queueSave() {
  scheduleSync();
  clearTimeout(saveTimer);
  connection();
  status('正在儲存…');
  saveTimer = setTimeout(() => void flushLocal(), 260);
}
function flushLocal() {
  clearTimeout(saveTimer);
  const version = revision,
    stamp = crypto.randomUUID(),
    savedAt = new Date().toISOString();
  const paths = cloud.references(state);
  const value = {
    version: 1,
    stamp,
    savedAt,
    state: clone(state),
    assets: [...assets].filter(([k]) => paths.has(k)),
    cloudRevision,
    cloudSynced: revision === cloudSaved,
    activeSlug: album()?.slug,
    mode,
  };
  saveChain = saveChain.then(async () => {
    try {
      await writeDraft(value, localStamp);
      localStamp = stamp;
      savedRevision = version;
      if (version === revision)
        status(
          '本機已儲存 ' +
            new Date(savedAt).toLocaleTimeString('zh-TW', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            }),
        );
      return true;
    } catch (e) {
      status('本機儲存失敗', true);
      error(e.message + ' 請下載 ZIP 備份，或登入後儲存到雲端。');
      return false;
    }
  });
  return saveChain;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state && savedRevision !== revision) void flushLocal();
});
function commit(change, group = '', inspect = true) {
  const now = Date.now();
  if (!group || group !== lastGroup || now - lastEdit > 650) {
    history.push(clone(state));
    if (history.length > 50) history.shift();
  }
  lastGroup = group;
  lastEdit = now;
  future = [];
  const owner = album();
  const oldEnds = owner?.storyBlocks?.length ? blocks(owner.photos).map(unit => unit.at(-1)._id) : [];
  change();
  if (oldEnds.length && owner === album()) {
    const next = blocks(owner.photos);
    if (next.length !== oldEnds.length || next.some((unit,i) => unit.at(-1)._id !== oldEnds[i]))
      retainPositions(owner.storyBlocks, oldEnds, next);
  }
  revision++;
  queueSave();
  render(inspect);
}
function undo(redo = false) {
  const source = redo ? future : history,
    target = redo ? history : future;
  if (!source.length) return;
  target.push(clone(state));
  state = source.pop();
  lastGroup = '';
  if (!album()) activeAlbumId = state.albums[0]?._id;
  selected = new Set([...selected].filter((id) => album()?.photos.some((p) => p._id === id)));
  if (!activePhoto()) activePhotoId = null;
  revision++;
  queueSave();
  render();
}
function updatePhoto(patch, group = '', inspect = false) {
  const a = album(),
    id = activePhotoId;
  if (!a || !id) return;
  commit(
    () =>
      Object.assign(
        a.photos.find((p) => p._id === id),
        patch,
      ),
    group ? id + '-' + group : '',
    inspect,
  );
}
new ResizeObserver(([entry]) =>
  document.documentElement.style.setProperty('--header-height', entry.target.offsetHeight + 'px'),
).observe(document.querySelector('.studio-header'));
const designer = initDesigner();

const homePanel = setupHome({
  get: () => state,
  edit: commit,
  upload: uploadHero,
  pick: setHero,
  openAlbum,
  imageURL,
});
function openAlbum(a) {
  if (busy) return;
  lastGroup = '';
  mode = 'board';
  activeAlbumId = a._id;
  activePhotoId = null;
  selected.clear();
  render();
  document.querySelector('.editor-main').scrollTop = 0;
}
function showHome() {
  if (!state || busy) return;
  mode = 'home';
  selected.clear();
  activePhotoId = null;
  render();
  document.querySelector('.editor-main').scrollTop = 0;
  document.querySelector('.inspector').scrollTop = 0;
}
$('home-mode').onclick = showHome;
$('back-board').onclick = () => {
  mode = 'board';
  render();
};
function setHero(p) {
  commit(() =>
    Object.assign(state.site, {
      hero: p.image,
      heroAlt: p.alt || state.site.name,
      heroPosition: p.position || '50% 50%',
      heroZoom: p.zoom || 100,
    }),
  );
}
async function uploadHero(file) {
  if (busy) return;
  busy = true;
  error();
  render(false);
  try {
    const blob = await preparePhoto(file),
      image = 'uploads/' + crypto.randomUUID() + '.' + imageExtension(blob.type);
    assets.set(image, blob);
    urls.set(image, URL.createObjectURL(blob));
    setHero({ image, alt: file.name.replace(/\.[^.]+$/, '') });
  } catch (e) {
    error('主圖上傳失敗 · ' + e.message);
  } finally {
    busy = false;
    render();
  }
}
function editPhoto(p, frameOnly = false) {
  if (!p || busy) return;
  if (!selected.has(p._id)) selected = new Set([p._id]);
  activePhotoId = p._id;
  render(true, false);
  const targets = album().photos.filter((item) => selected.has(item._id));
  designer({
    photo: p,
    url: imageURL(p.image),
    background: galleryOptions(album()).background,
    count: targets.length,
    frameOnly,
    save: (patch, all) =>
      commit(() => {
        for (const target of all ? targets : [p]) Object.assign(target, patch);
      }),
  });
}
$('batch-frame').onclick = () =>
  editPhoto(
    album().photos.find((p) => selected.has(p._id)),
    true,
  );
$('design-photo').onclick = () => editPhoto(activePhoto());
$('set-hero').onclick = () => {
  const p = activePhoto();
  if (p) {
    setHero(p);
    showHome();
  }
};
function render(inspect = true, updateFrame = true) {
  if (!state) return;
  renderAlbums();
  const a = album(),
    isHome = mode === 'home';
  document.body.dataset.mode = mode;
  $('home-mode').setAttribute('aria-pressed', isHome);
  $('home-inspector').hidden = !isHome;
  $('back-board').hidden = !isHome;
  for (const id of ['album-details', 'album-controls', 'upload', 'view-board', 'view-preview'])
    $(id).hidden = isHome;
  $('drive-import').hidden = isHome;
  $('drive-import').disabled = busy || !a;
  $('pair').disabled = selected.size !== 2;
  $('story').disabled = selected.size !== 4;
  $('ungroup').disabled = !a?.photos.some((p) => selected.has(p._id) && p.group);
  $('hero-upload').disabled = busy;
  $('context-title').textContent = isHome
    ? '首頁設計'
    : (state.site.categories.find((c) => c.id === a?.category)?.name || '攝影專案') +
      '　/　' +
      (a?.published ? '列入發佈' : '私人草稿');
  for (const key of ['save', 'account', 'backup', 'publish']) $(key).disabled = busy;
  connection();
  $('canvas-hint').textContent = isHome
    ? '點預覽中的文字或主圖即可編輯。點作品卡片進入相簿。'
    : mode === 'preview'
      ? '點預覽中的照片或文字區塊即可編輯。'
      : '拖曳 ⠿ 排序，按「編輯」調整裁切、尺寸與邊框。';
  $('album-title').textContent = isHome ? '首頁編輯' : a?.title || '建立你的第一本相簿';
  $('photo-count').textContent = isHome
    ? `發佈預覽 · ${state.albums.filter((a) => a.published).length} 本公開相簿`
    : `${a?.photos.length || 0} 張照片 · ${selected.size} 張選取`;
  $('undo').disabled = !history.length || busy;
  $('redo').disabled = !future.length || busy;
  for (const id of ['add-album', 'export', 'import', 'site-settings', 'home-mode'])
    $(id).disabled = busy;
  for (const id of [
    'upload',
    'block-open',
    'album-details',
    'gallery-layout',
    'gallery-columns',
    'gallery-gap',
    'gallery-background',
  ])
    $(id).disabled = !a || busy;
  const options = galleryOptions(a);
  $('grid-tip').hidden =
    isHome || options.layout !== 'grid' || !a?.photos.some((p) => p.span === 'wide');
  $('gallery-columns').disabled = !a || busy || options.layout === 'stack';
  $('gallery-layout').value = options.layout;
  $('gallery-columns').value = options.columns;
  $('gallery-gap').value = options.gap;
  $('gap-value').textContent = options.gap + 'px';
  $('gallery-background').value = options.background;
  $('photo-board').hidden = mode !== 'board';
  $('preview-wrap').hidden = mode === 'board';
  $('device-control').hidden = mode === 'board';
  $('empty-board').hidden = mode !== 'board' || !!a?.photos.length || !!a?.storyBlocks?.length;
  $('selection-bar').hidden = isHome || !selected.size;
  $('selected-count').textContent = `已選 ${selected.size} 張`;
  $('view-board').classList.toggle('selected', mode === 'board');
  $('view-preview').classList.toggle('selected', mode === 'preview');
  $('view-board').setAttribute('aria-pressed', mode === 'board');
  $('view-preview').setAttribute('aria-pressed', mode === 'preview');
  if (mode === 'board') renderBoard();
  else if (updateFrame) renderPreview();
  if (isHome) {
    $('inspector-empty').hidden = true;
    $('photo-inspector').hidden = true;
    if (inspect) homePanel.refresh();
  } else if (inspect) renderInspector();
}
function renderAlbums() {
  const query = $('album-search').value.trim().toLowerCase();
  const nav = $('album-list'),
    scroll = nav.scrollLeft;
  nav.replaceChildren();
  for (const a of ordered(state.albums)) {
    const category = state.site.categories.find((c) => c.id === a.category)?.name || '';
    if (query && !`${a.title} ${category}`.toLowerCase().includes(query)) continue;
    const button = el('button', {
      class: 'album-item' + (mode !== 'home' && a._id === activeAlbumId ? ' active' : ''),
      'aria-label': a.title,
      'aria-current': mode !== 'home' && a._id === activeAlbumId ? 'true' : 'false',
      onclick: () => openAlbum(a),
    });
    button.disabled = busy;
    if (a.cover) button.append(el('img', { src: imageURL(a.cover), alt: '', loading: 'lazy' }));
    button.append(
      el(
        'span',
        {},
        el('b', { text: a.title }),
        el('small', { text: `${category} · ${a.photos.length} 張${a.published ? '' : ' · 草稿'}` }),
      ),
    );
    nav.append(button);
  }
  nav.scrollLeft = scroll;
  if (!nav.children.length) nav.append(el('p', { text: '沒有符合的相簿', class: 'field-hint' }));
}
function selectPhoto(id, event = {}) {
  lastGroup = '';
  const photos = album()?.photos || [];
  if (event.shiftKey && activePhotoId) {
    const from = photos.findIndex((p) => p._id === activePhotoId),
      to = photos.findIndex((p) => p._id === id);
    for (const p of photos.slice(Math.min(from, to), Math.max(from, to) + 1)) selected.add(p._id);
  } else if (event.ctrlKey || event.metaKey) {
    selected.has(id) ? selected.delete(id) : selected.add(id);
  } else {
    selected = new Set([id]);
  }
  activePhotoId = selected.has(id) ? id : [...selected].at(-1) || null;
  render();
}
function movePhoto(id, target) {
  const a = album(),
    from = a.photos.findIndex((p) => p._id === id);
  if (from < 0 || target < 0 || target >= a.photos.length || from === target) return;
  commit(() => {
    a.photos = moveBlock(a.photos, from, target);
  });
}
function renderBoard() {
  const board = $('photo-board');
  board.replaceChildren();
  const a = album();
  if (!a) return;
  for (const [index, p] of a.photos.entries()) {
    const tile = el('article', {
      class: 'photo-tile' + (selected.has(p._id) ? ' active' : ''),
      tabindex: '0',
      draggable: 'true',
      'aria-label': `照片 ${index + 1}：${p.alt}`,
      'data-photo-id': p._id,
      onclick: (e) => {
        selectPhoto(p._id, e);
        if (matchMedia('(max-width:850px)').matches && !e.shiftKey && !e.metaKey && !e.ctrlKey)
          editPhoto(p);
      },
      onkeydown: (e) => {
        if (e.target === tile && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          selectPhoto(p._id, e);
        }
      },
      ondragstart: (e) => {
        e.dataTransfer.setData('text/x-frame-photo', p._id);
        e.dataTransfer.effectAllowed = 'move';
      },
      ondragover: (e) => {
        if (e.dataTransfer.types.includes('text/x-frame-photo')) {
          e.preventDefault();
          tile.classList.add('drag-target');
        }
      },
      ondragleave: () => tile.classList.remove('drag-target'),
      ondrop: (e) => {
        const id = e.dataTransfer.getData('text/x-frame-photo');
        if (id) {
          e.preventDefault();
          e.stopPropagation();
          movePhoto(id, index);
        }
      },
    });
    const checkbox = el('input', { type: 'checkbox', 'aria-label': `選取照片 ${index + 1}` });
    checkbox.checked = selected.has(p._id);
    checkbox.addEventListener('click', (e) => {
      e.stopPropagation();
      selected.has(p._id) ? selected.delete(p._id) : selected.add(p._id);
      activePhotoId = selected.has(p._id) ? p._id : [...selected].at(-1) || null;
      render();
    });
    const image = el('div', { class: 'tile-image', 'data-background': galleryOptions(a).background });
    const sample = el('div', { class: 'tile-sample', style: photoStyle(p) });
    sample.innerHTML = photoMarkup(
      p,
      `<img loading="lazy" alt="${esc(p.alt)}" src="${esc(imageURL(p.image))}">`,
    );
    image.append(
      sample,
      el('label', { class: 'tile-select', onclick: (e) => e.stopPropagation() }, checkbox),
    );
    if (a.cover === p.image) image.append(el('span', { class: 'tile-cover', text: '封面' }));
    const edit = el('button', {
      class: 'edit-tile',
      text: '編輯',
      'aria-label': '編輯照片 ' + (index + 1),
      onclick: (e) => {
        e.stopPropagation();
        editPhoto(p);
      },
    });
    const before = el('button', {
      'aria-label': `將照片 ${index + 1} 前移`,
      text: '←',
      onclick: (e) => {
        e.stopPropagation();
        movePhoto(p._id, index - 1);
      },
    });
    before.disabled = index === 0;
    const after = el('button', {
      'aria-label': `將照片 ${index + 1} 後移`,
      text: '→',
      onclick: (e) => {
        e.stopPropagation();
        movePhoto(p._id, index + 1);
      },
    });
    after.disabled = index === a.photos.length - 1;
    const handle = el('button', {
      class: 'drag-handle',
      text: '⠿',
      'aria-label': `拖曳移動照片 ${index + 1}`,
      onclick: (e) => e.stopPropagation(),
    });
    let destination = null;
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      destination = null;
      handle.setPointerCapture(e.pointerId);
      tile.classList.add('pointer-dragging');
    });
    handle.addEventListener('pointermove', (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.photo-tile');
      document.querySelectorAll('.pointer-target').forEach((n) => n.classList.remove('pointer-target'));
      if (target && target !== tile) {
        target.classList.add('pointer-target');
        destination = target.dataset.photoId;
      } else destination = null;
    });
    const endDrag = (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      handle.releasePointerCapture(e.pointerId);
      document
        .querySelectorAll('.pointer-target,.pointer-dragging')
        .forEach((n) => n.classList.remove('pointer-target', 'pointer-dragging'));
      if (destination && e.type === 'pointerup') {
        const target = a.photos.findIndex((x) => x._id === destination);
        movePhoto(p._id, target);
      }
      destination = null;
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    tile.append(
      image,
      el(
        'div',
        { class: 'tile-meta' },
        el('span', { text: p.alt || '未命名照片' }),
        el('small', {
          text:
            (p.width || 100) +
            '%' +
            (p.span === 'wide' && galleryOptions(a).layout === 'editorial' ? ' · 整列' : ''),
        }),
      ),
      el('button', {text: p.caption || '＋ 照片說明', onclick: event => {
        event.stopPropagation();
        activePhotoId = p._id;
        renderInspector();
        $('photo-caption').focus();
        $('photo-caption').scrollIntoView({block:'center'});
      }}),
      el('div', { class: 'tile-order' }, edit, el('div', {}, handle, before, after)),
    );
    if (p.group)
      tile.append(
        el('small', { class: 'group-tag', text: p.pattern === 'story' ? '1＋2＋1 群組' : '雙圖群組' }),
      );
    board.append(tile);
  }
  const units = blocks(a.photos);
  const slots = storyLayout(a, units.length);
  const tiles = Array.from(board.children);
  let photoCount = 0;
  units.forEach((unit, i) => {
    photoCount += unit.length;
    tiles[photoCount-1].append(el('button',{class:'insert-story', text:'＋ 在後方插入區塊',
      onclick:event => {event.stopPropagation(); openStory(undefined,i+1);}
    }));
  });
  let offset = 0;
  let tileIndex = 0;
  units.forEach((unit, i) => {
    for (const photo of unit) storyDropTarget(tiles[tileIndex++], a, i + 1);
  });
  for (const [position, indices] of slots.entries()) {
    for (const index of indices) board.insertBefore(storyCard(a, index, units.length), tiles[offset] || null);
    offset += units[position]?.length || 0;
  }
  if (a.photos.length)
    board.append(
      el(
        'button',
        { class: 'add-tile', onclick: () => $('upload').click() },
        el('b', { text: '＋' }),
        '加入更多照片',
        el('small', { text: '拖入或選擇檔案' }),
      ),
    );
}
function renderInspector() {
  const p = activePhoto();
  $('inspector-empty').hidden = !!p;
  $('photo-inspector').hidden = !p;
  if (!p) return;
  $('photo-index').textContent = `${album().photos.indexOf(p) + 1} / ${album().photos.length}`;
  $('photo-alt').value = p.alt || '';
  $('caption-size').value = p.captionSize || 14;
  $('photo-caption').value = p.caption || '';
  $('photo-span').value = p.span || 'normal';
  $('photo-summary').textContent =
    '寬度 ' +
    (p.width || 100) +
    '% · 放大 ' +
    (p.zoom || 100) +
    '% · ' +
    (!p.frame || p.frame === 'none'
      ? '無框'
      : (p.frame === 'white' ? '白框 ' : '黑框 ') + p.frameSize + 'px');
  const grid = galleryOptions(album()).layout === 'grid',
    wide = p.span === 'wide';
  $('span-tip').textContent =
    grid && wide
      ? '網格會等寬排列。切換「自由跨欄」即可顯示整列。'
      : grid
        ? '選擇整列時，相簿會切換為自由跨欄。'
        : '';
  $('set-cover').textContent = album().cover === p.image ? '更新封面焦點' : '設為相簿封面';
  $('move-before').disabled = album().photos.indexOf(p) === 0;
  $('move-after').disabled = album().photos.indexOf(p) === album().photos.length - 1;
}
let previewMode = '',
  pending;
const frame = $('preview');
const setDevice = () => {
  $('device').value =
    innerWidth <= 360 ? '344' : innerWidth <= 580 ? '375' : innerWidth <= 900 ? '768' : '1100';
};
setDevice();
let autoDevice = true;
window.addEventListener('resize', () => {
  if (autoDevice) {
    setDevice();
    scheduleFit();
  }
});

function renderPreview() {
  const base = new URL('../', location.href).href.replace(/\/$/, '');
  if (mode !== 'home' && !album()) {
    frame.srcdoc = '';
    previewMode = '';
    return;
  }
  const html = (
    mode === 'home'
      ? home(state.site, ordered(state.albums.filter((a) => a.published)), base, imageURL)
      : albumPage(state.site, album(), base, imageURL, true)
  )
    .replace(/<script[^>]*><\/script>/g, '')
    .replaceAll('loading="lazy"', 'loading="eager"')
    .replace(
      '</head>',
      '<style>body{overflow:hidden}html{scroll-behavior:auto}main :is(h1,h2,p,.hero-photo,.photo-open,.album-card):hover{outline:3px solid #86a579;cursor:pointer;outline-offset:3px}</style></head>',
    );
  const doc = frame.contentDocument;
  if (previewMode !== mode || !doc?.querySelector('#main')) {
    previewMode = mode;
    frame.srcdoc = html;
  } else {
    const next = new DOMParser().parseFromString(html, 'text/html');
    doc.documentElement.dataset.theme = state.site.theme;
    doc.body.style.cssText = next.body.style.cssText;
    doc.body.replaceChildren(...Array.from(next.body.childNodes, (node) => doc.importNode(node, true)));
    scheduleFit();
  }
}
function scheduleFit() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(fitPreview);
}
function fitPreview() {
  const width = Number($('device').value),
    available = $('preview-wrap').clientWidth;
  if (!available) return;
  const scale = Math.min(1, available / width);
  frame.style.width = width + 'px';
  frame.style.transform = `scale(${scale})`;
  const height = Math.max(520, frame.contentDocument?.body?.offsetHeight || 520);
  frame.style.height = height + 'px';
  $('preview-wrap').style.height = height * scale + 'px';
}
frame.addEventListener('load', () => {
  const doc = frame.contentDocument;
  if (!doc) return;
  scheduleFit();
  doc.addEventListener('load', scheduleFit, true);
  doc.addEventListener('click', (e) => {
    e.preventDefault();
    const target = e.target;
    if (mode === 'preview') {
      const story = target.closest('[data-story]');
      if (story) { openStory(Number(story.dataset.story)); return; }
      const btn = target.closest('[data-photo]');
      if (btn) {
        const photo = album()?.photos[Number(btn.dataset.photo)];
        requestAnimationFrame(() => {
          if (mode === 'preview' && album()?.photos.includes(photo)) editPhoto(photo);
        });
      }
      return;
    }
    const card = target.closest('[data-slug]');
    if (card) {
      const a = state.albums.find((a) => a.slug === card.dataset.slug);
      if (a) openAlbum(a);
      return;
    }
    const layout = target.closest('button[data-layout]');
    if (layout)
      commit(() => {
        state.site.layout = layout.dataset.layout;
      });
    if (target.closest('[data-filter],.services')) {
      $('site-settings').click();
      return;
    }
    const section = target.closest('section')?.id || 'hero';
    const controls = {
      h1: 'headline',
      '.hero-intro': 'intro',
      '.hero-link': 'heroLink',
      '.hero-photo': 'heroLayout',
      '.wordmark': 'name',
      '.hero-copy .eyebrow': 'subtitle',
      '#work h2': 'workTitle',
      '.section-note': 'workNote',
      '#about h2': 'aboutTitle',
      '.about-copy': 'about',
      '#contact h2': 'contactTitle',
      '.contact-links': 'email',
    };
    const focus = Object.entries(controls).find(([sel]) => target.closest(sel))?.[1];
    homePanel.showGroup(section, focus);
  });
});
new ResizeObserver(scheduleFit).observe($('preview-wrap'));
async function confirmRemove(title, copy, action = '確認移除') {
  $('confirm-accept').textContent = action;
  $('confirm-accept').className =
    action === '確認移除' || action === '以本機取代雲端' ? 'danger' : 'primary';
  $('confirm-title').textContent = title;
  $('confirm-copy').textContent = copy;
  return await new Promise((resolve) => {
    const dialog = $('confirm-dialog');
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}
async function removePhotos(ids) {
  if (!ids.size) return;
  if (
    !(await confirmRemove(
      `移除 ${ids.size} 張照片？`,
      '只會從目前相簿移除，原始檔案不受影響。移除後也可以按「復原」。',
    ))
  )
    return;
  commit(() => {
    const a = album();
    ungroup(a.photos, ids);
    a.photos = a.photos.filter((p) => !ids.has(p._id));
    if (!a.photos.length) a.published = false;
    if (!a.photos.some((p) => p.image === a.cover)) {
      a.cover = a.photos[0]?.image || 'assets/sample-city.svg';
      a.coverAlt = a.photos[0]?.alt || a.title;
    }
    activePhotoId = null;
    selected.clear();
  });
}
async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type))
    throw new Error(`${file.name}：請使用 JPG、PNG、WebP 或 AVIF。`);
  if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name}：檔案超過 12 MB。`);
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 100000000) throw new Error(`${file.name}：圖片超過一億像素。`);
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器無法處理圖片');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await encodePhotoCanvas(canvas, { preserveAlpha: file.type !== 'image/jpeg' });
    if (blob.size > 12 * 1024 * 1024) throw new Error('轉換後的圖片超過 12 MB，請先縮小圖片後重試。');
    return blob;
  } finally {
    bitmap.close();
  }
}
async function upload(files) {
  if (!album() || busy || mode === 'home') return;
  if (files.length > 50) {
    error('一次最多加入 50 張照片，請分批上傳。');
    return;
  }
  busy = true;
  error();
  render(false);
  const ready = [],
    failures = [],
    albumId = activeAlbumId;
  try {
    for (const [i, file] of [...files].entries()) {
      status(`正在處理照片 ${i + 1} / ${files.length}…`);
      try {
        const blob = await preparePhoto(file),
          path = 'uploads/' + crypto.randomUUID() + '.' + imageExtension(blob.type);
        assets.set(path, blob);
        urls.set(path, URL.createObjectURL(blob));
        ready.push({
          _id: crypto.randomUUID(),
          image: path,
          alt: file.name.replace(/\.[^.]+$/, ''),
          caption: '',
          span: 'normal',
          ratio: 'original',
          position: '50% 50%',
        });
      } catch (e) {
        failures.push(e.message.startsWith(file.name) ? e.message : file.name + '：' + e.message);
      }
    }
    if (ready.length)
      commit(() => {
        const a = state.albums.find((a) => a._id === albumId);
        if (a) {
          const empty = !a.photos.length;
          a.photos.push(...ready);
          if (empty) {
            a.cover = ready[0].image;
            a.coverAlt = ready[0].alt;
          }
          selected = new Set(ready.map((p) => p._id));
          activePhotoId = ready[0]._id;
        }
      });
    else status('沒有加入照片', true);
    if (failures.length) error(failures.join('\n'));
  } finally {
    busy = false;
    $('upload-input').value = '';
    render();
  }
}
$('upload').addEventListener('click', () => $('upload-input').click());
$('upload-input').addEventListener('change', (e) => upload([...e.target.files]));
const drop = $('drop-zone');
drop.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) {
    e.preventDefault();
    drop.classList.add('drag-over');
  }
});
drop.addEventListener('dragleave', (e) => {
  if (!drop.contains(e.relatedTarget)) drop.classList.remove('drag-over');
});
drop.addEventListener('drop', (e) => {
  drop.classList.remove('drag-over');
  if (e.dataTransfer.files.length) {
    e.preventDefault();
    if (mode === 'home') uploadHero(e.dataTransfer.files[0]);
    else upload([...e.dataTransfer.files]);
  }
});
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  if (e.dataTransfer.files.length) e.preventDefault();
});
$('undo').onclick = () => undo();
$('redo').onclick = () => undo(true);
$('view-board').onclick = () => {
  mode = 'board';
  render();
};
$('view-preview').onclick = () => {
  mode = 'preview';
  render();
};
$('device').onchange = () => {
  autoDevice = false;
  fitPreview();
};
$('album-search').oninput = renderAlbums;
for (const [id, key, type] of [
  ['gallery-layout', 'galleryLayout', 'string'],
  ['gallery-columns', 'galleryColumns', 'number'],
  ['gallery-gap', 'galleryGap', 'number'],
  ['gallery-background', 'galleryBackground', 'string'],
])
  $(id).addEventListener(id === 'gallery-gap' ? 'input' : 'change', () =>
    commit(() => {
      album()[key] = type === 'number' ? Number($(id).value) : $(id).value;
    }, id),
  );
$('photo-alt').oninput = () => updatePhoto({ alt: $('photo-alt').value }, 'alt');
$('caption-size').onchange = () => updatePhoto({ captionSize: Number($('caption-size').value) });
$('photo-caption').oninput = () => updatePhoto({ caption: $('photo-caption').value }, 'caption');
$('use-span').onclick = () =>
  commit(() => {
    album().galleryLayout = 'editorial';
  });
function setSpan(photos, span) {
  commit(() => {
    if (span === 'wide' && album().galleryLayout === 'grid') album().galleryLayout = 'editorial';
    for (const p of photos) p.span = span;
  });
}
$('photo-span').onchange = () => setSpan([activePhoto()], $('photo-span').value);
$('move-before').onclick = () => movePhoto(activePhotoId, album().photos.indexOf(activePhoto()) - 1);
$('move-after').onclick = () => movePhoto(activePhotoId, album().photos.indexOf(activePhoto()) + 1);
$('duplicate-photo').onclick = () => {
  if (!activePhoto()) return;
  commit(() => {
    const a = album(),
      index = a.photos.indexOf(activePhoto()),
      p = { ...clone(activePhoto()), _id: crypto.randomUUID() };
    delete p.group;
    delete p.pattern;
    let end = index;
    while (a.photos[index].group && a.photos[end + 1]?.group === a.photos[index].group) end++;
    a.photos.splice(end + 1, 0, p);
    activePhotoId = p._id;
    selected = new Set([p._id]);
  });
};
$('remove-photo').onclick = () => removePhotos(new Set([activePhotoId]));
$('remove-selected').onclick = () => removePhotos(new Set(selected));
$('set-cover').onclick = () => {
  const p = activePhoto();
  if (p)
    commit(() => {
      Object.assign(album(), {
        cover: p.image,
        coverAlt: p.alt,
        coverPosition: p.position || '50% 50%',
      });
    });
};
$('select-all').onclick = () => {
  selected = new Set(album().photos.map((p) => p._id));
  activePhotoId ||= [...selected][0];
  render();
};
$('clear-selection').onclick = () => {
  selected.clear();
  activePhotoId = null;
  render();
};
for (const [id, span] of [
  ['batch-wide', 'wide'],
  ['batch-normal', 'normal'],
])
  $(id).onclick = () =>
    setSpan(
      album().photos.filter((p) => selected.has(p._id)),
      span,
    );
$('add-album').onclick = () => {
  mode = 'board';
  const id = crypto.randomUUID();
  commit(() => {
    state.albums.push({
      _id: id,
      slug: 'project-' + id.slice(0, 8),
      title: '新的攝影專案',
      category: state.site.categories[0].id,
      label: 'PHOTOGRAPHY PROJECT',
      year: String(new Date().getFullYear()),
      description: '寫下這次拍攝的故事與概念。',
      cover: 'assets/sample-city.svg',
      coverAlt: '新的攝影專案封面',
      coverPosition: '50% 50%',
      span: 'normal',
      published: false,
      order: state.albums.length + 1,
      photos: [],
      galleryLayout: 'editorial',
      galleryColumns: 2,
      galleryGap: 24,
      galleryBackground: 'paper',
    });
    activeAlbumId = id;
    activePhotoId = null;
    selected.clear();
  });
  openDetails();
};
function openDetails() {
  const a = album();
  if (!a) return;
  const form = $('details-form');
  for (const key of ['title', 'slug', 'year', 'label', 'description', 'coverAlt', 'order', 'span'])
    form.elements[key].value = a[key] ?? '';
  const select = form.elements.category;
  select.replaceChildren(
    ...state.site.categories.map((c) => el('option', { value: c.id, text: c.name })),
  );
  select.value = a.category;
  form.elements.driveUrl.value = a.driveUrl || '';
  form.elements.driveLabel.value = a.driveLabel || '';
  form.elements.drivePublic.checked = a.drivePublic === true;
  form.elements.driveUrl.setCustomValidity('');
  form.elements.published.checked = a.published;
  form.elements.published.disabled = !a.photos.length;
  $('details-dialog').showModal();
}
$('details-form').elements.driveUrl.oninput = (e) => e.target.setCustomValidity('');
$('drive-test').onclick = () => {
  const input = $('details-form').elements.driveUrl,
    url = driveURL(input.value);
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
  else {
    input.setCustomValidity('請輸入 Google Drive 分享網址');
    input.reportValidity();
  }
};
$('album-details').onclick = openDetails;
$('details-form').onsubmit = (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    data = Object.fromEntries(new FormData(form));
  if (state.albums.some((a) => a._id !== activeAlbumId && a.slug === data.slug)) {
    form.elements.slug.setCustomValidity('另一個相簿已使用這個網址');
    form.elements.slug.reportValidity();
    return;
  }
  data.driveUrl = data.driveUrl.trim();
  data.drivePublic = form.elements.drivePublic.checked;
  if ((data.driveUrl || data.drivePublic) && !driveURL(data.driveUrl)) {
    form.elements.driveUrl.setCustomValidity('請輸入 https://drive.google.com 的分享網址');
    form.elements.driveUrl.reportValidity();
    return;
  }
  data.order = Number(data.order);
  data.published = form.elements.published.checked;
  commit(() => {
    if (state.site.featuredSlug === album().slug) state.site.featuredSlug = data.slug;
    Object.assign(album(), data);
  });
  $('details-dialog').close();
};
$('details-form').elements.slug.oninput = (e) => e.target.setCustomValidity('');
$('delete-album').onclick = async () => {
  const a = album();
  if (
    !(await confirmRemove(
      `刪除「${a.title}」？`,
      '相簿與其中的編排會從草稿移除。公開網站不受影響，也可以按復原。',
    ))
  )
    return;
  commit(() => {
    state.albums = state.albums.filter((x) => x._id !== a._id);
    activeAlbumId = state.albums[0]?._id;
    activePhotoId = null;
    selected.clear();
  });
  $('details-dialog').close();
};
let categoryDraft = [];
function renderCategories() {
  const root = $('category-editor');
  root.replaceChildren();
  for (const [i, c] of categoryDraft.entries()) {
    const name = el('input', {
      value: c.name,
      'aria-label': `分類 ${i + 1} 名稱`,
      required: 'required',
      maxlength: '80',
      oninput: (e) => {
        c.name = e.target.value;
      },
    });
    const english = el('input', {
      value: c.english,
      'aria-label': `分類 ${i + 1} 英文`,
      required: 'required',
      maxlength: '80',
      oninput: (e) => {
        c.english = e.target.value;
      },
    });
    root.append(
      el(
        'div',
        { class: 'category-row' },
        name,
        english,
        el('button', {
          type: 'button',
          text: '×',
          'aria-label': `移除分類 ${c.name}`,
          onclick: () => {
            if (state.albums.some((a) => a.category === c.id)) {
              $('category-error').textContent = '這個分類還有相簿，請先將相簿移到其他分類。';
              return;
            }
            if (categoryDraft.length === 1) {
              $('category-error').textContent = '至少保留一個攝影分類。';
              return;
            }
            categoryDraft.splice(i, 1);
            renderCategories();
          },
        }),
        el('small', { text: '分類代碼：' + c.id }),
      ),
    );
  }
}
$('site-settings').onclick = () => {
  categoryDraft = clone(state.site.categories);
  $('category-error').textContent = '';
  renderCategories();
  $('site-dialog').showModal();
};
$('add-category').onclick = () => {
  categoryDraft.push({
    id: 'category-' + crypto.randomUUID().slice(0, 8),
    name: '新攝影分類',
    english: 'New category',
  });
  renderCategories();
};
$('site-form').onsubmit = (e) => {
  e.preventDefault();
  commit(() => {
    state.site.categories = clone(categoryDraft);
  });
  $('site-dialog').close();
};
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => $(b.dataset.close).close()));
$('backup').onclick = () => $('backup-dialog').showModal();
$('import').onclick = () => {
  $('backup-dialog').close();
  $('import-input').click();
};
$('import-input').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file || busy) return;
  try {
    const entries = await readZip(file),
      decoder = new TextDecoder();
    const json = (name) => {
      const entry = entries.find((e) => e.name === name);
      if (!entry) throw new Error('備份缺少 ' + name);
      return JSON.parse(decoder.decode(entry.data));
    };
    const manifest = json('studio-manifest.json');
    if (
      manifest.version !== 1 ||
      !Array.isArray(manifest.albums) ||
      manifest.albums.some((s) => !/^[-a-z0-9]+$/.test(s))
    )
      throw new Error('無效的備份清單');
    const data = {
      site: json('content/site.json'),
      albums: manifest.albums.map((s) => json('content/albums/' + s + '.json')),
    };
    validateDraft(data);
    const newAssets = [];
    for (const entry of entries)
      if (entry.name.startsWith('public/uploads/')) {
        const type = uploadedImageType(entry.name);
        if (entry.data.length > 12 * 1024 * 1024) throw new Error('備份圖片超過 12 MB');
        newAssets.push([entry.name.slice(7), new Blob([entry.data], { type })]);
      }
    const included = new Set(newAssets.map(([path]) => path));
    for (const path of [
      data.site.hero,
      ...data.albums.flatMap((a) => [a.cover, ...a.photos.map((p) => p.image)]),
    ]) {
      if (path.startsWith('uploads/') && !included.has(path) && !remoteImages[path])
        throw new Error('備份缺少照片 ' + path);
    }
    if (
      !(await confirmRemove(
        '以備份還原工作室？',
        '目前編排會被備份取代。你仍可按「復原」回到原版本；建議先匯出目前內容。',
        '還原備份',
      ))
    )
      return;
    for (const [path, blob] of newAssets) {
      assets.set(path, blob);
      if (urls.has(path)) URL.revokeObjectURL(urls.get(path));
      urls.set(path, URL.createObjectURL(blob));
    }
    commit(() => {
      mode = 'board';
      state = data;
      ensureIds();
      activeAlbumId = (state.albums.find((a) => !a.published && a.photos.length) || state.albums[0])
        ?._id;
      activePhotoId = null;
      selected.clear();
    });
    error();
  } catch (err) {
    error('無法匯入備份：' + err.message);
  } finally {
    $('import-input').value = '';
  }
};
$('export').onclick = async () => {
  $('backup-dialog').close();
  if (!state || busy) return;
  const button = $('export');
  button.disabled = true;
  error();
  try {
    const entries = [],
      data = clone(state);
    for (const a of data.albums) {
      delete a._id;
      a.coverAlt = a.coverAlt?.trim() || a.title;
      for (const p of a.photos) {
        delete p._id;
        if (!p.alt.trim()) p.alt = a.title;
      }
      entries.push({
        name: 'content/albums/' + a.slug + '.json',
        data: JSON.stringify(a, null, 2) + '\n',
      });
    }
    entries.push({ name: 'content/site.json', data: JSON.stringify(data.site, null, 2) + '\n' });
    const used = new Set([
      data.site.hero,
      ...data.albums.flatMap((a) => [a.cover, ...a.photos.map((p) => p.image)]),
    ]);
    for (const path of used)
      if (assets.has(path)) entries.push({ name: 'public/' + path, data: assets.get(path) });
    entries.push({
      name: 'studio-manifest.json',
      data: JSON.stringify(
        {
          version: 1,
          exportedAt: new Date().toISOString(),
          albums: data.albums.map((a) => a.slug),
          source: '4100E020/photography-portfolio',
          note: 'This is a draft content backup. Replace the content/albums directory as a set to preserve deletions; it is not a published website.',
        },
        null,
        2,
      ),
    });
    entries.push({
      name: '如何使用.txt',
      data: '這是視覺工作室的草稿備份，不是公開網站。\n在作品工作室匯入後，使用管理金鑰登入雲端即可發佈。\n相簿資料夾應以此匯出的完整清單取代，才能套用刪除相簿的操作。\n新照片位於 public/uploads；既有圖片仍引用原儲存庫。\n',
    });
    const zip = await createZip(entries);
    if (zip.size > 250 * 1024 * 1024 || entries.length > 5000)
      error('備份超過工作室匯入上限。請保留 ZIP，需手動還原。');
    const url = URL.createObjectURL(zip),
      a = el('a', {
        href: url,
        download: 'photography-content-' + new Intl.DateTimeFormat('sv-SE').format(new Date()) + '.zip',
      });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('export-dialog').showModal();
  } catch (e) {
    error('匯出失敗 · ' + friendly(e));
  } finally {
    button.disabled = false;
  }
};
window.addEventListener('keydown', (e) => {
  if (sessionLocked) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if ($('design-dialog').open) $('design-apply').click();
    else if ($('details-dialog').open) $('details-form').requestSubmit();
    else if ($('site-dialog').open) $('site-form').requestSubmit();
    if (!document.querySelector('dialog[open]')) $('save').click();
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  const input = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
  if (!input && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo(e.shiftKey);
  }
});
window.addEventListener('beforeunload', (e) => {
  if (sessionLocked && revision === savedRevision) return;
  if (
    busy ||
    revision !== savedRevision ||
    (!sessionLocked && cloudSaved !== revision && revision > 0) ||
    $('design-dialog').open ||
    $('details-dialog').open ||
    $('site-dialog').open
  ) {
    e.preventDefault();
    e.returnValue = '';
  }
});
export async function startStudio(remoteStatus) {
  try {
    try {
      remoteImages = await fetch('./image-manifest.json').then((r) => (r.ok ? r.json() : {}));
    } catch {}
    let draft;
    try {
      draft = await readDraft();
    } catch (e) {
      error('無法開啟本機草稿儲存空間。編輯後請匯出備份：' + e.message);
    }
    if (draft?.version === 1 && draft.state?.site && Array.isArray(draft.state.albums)) {
      state = draft.state;
      localStamp = stamp(draft);
      cloudRevision = draft.cloudRevision || 0;
      cloudSaved = draft.cloudSynced ? 0 : -1;
      assets = new Map(draft.assets || []);
      for (const [path, blob] of assets) urls.set(path, URL.createObjectURL(blob));
      status('已還原此裝置草稿');
    } else {
      const r = await fetch('./demo.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('無法載入網站資料');
      state = await r.json();
      status('已載入示範內容');
    }
    if (remoteStatus.revision && (!draft?.state || draft.cloudSynced)) {
      const remote = await cloud.loadCloud(status);
      state = remote.data;
      assets = remote.assets;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      for (const [path, blob] of assets) urls.set(path, URL.createObjectURL(blob));
      cloudRevision = remote.revision;
      cloudSaved = revision;
      status('已載入雲端草稿');
    } else if (draft?.state && remoteStatus.revision !== cloudRevision) {
      paused = true;
      syncIssue = '此裝置有未同步草稿 · 請在雲端管理選擇版本';
    }
    ensureIds();
    mode = draft?.mode === 'home' ? 'home' : 'board';
    activeAlbumId = (
      state.albums.find((a) => a.slug === draft?.activeSlug) ||
      state.albums.find((a) => !a.published && a.photos.length) ||
      state.albums[0]
    )?._id;
    render();
    if (paused) { $('account').click(); } else if (cloudSaved === revision) await flushLocal(); else if (draft?.state) scheduleSync();
  } catch (e) {
    throw e;
  }
}
function validateDraft(data) {
  // Allow unfinished homepage text without relaxing checks on links, layout or image references.
  const copy = clone(data);
  for (const key of ['name', 'headline', 'intro', 'subtitle', 'about', 'heroAlt'])
    if (!copy.site[key]?.trim()) copy.site[key] = '草稿';
  copy.site.instagram = '';
  copy.site.email = '';
  for (const a of copy.albums) {
    for (const key of ['title', 'coverAlt', 'description']) if (!a[key]?.trim()) a[key] = '草稿';
    for (const p of a.photos) if (!p.alt?.trim()) p.alt = a.title;
  }
  validate(copy.site, copy.albums);
}
function snapshot() {
  const result = clone(state);
  for (const a of result.albums) {
    delete a._id;
    a.coverAlt = a.coverAlt?.trim() || a.title;
    for (const p of a.photos) {
      delete p._id;
      if (!p.alt?.trim()) p.alt = a.title;
    }
  }
  return result;
}
const progress = (msg) => ($('progress-label').textContent = msg);
$('waiting').oncancel = (e) => e.preventDefault();
async function runCloud(action) {
  if (busy) return;
  busy = true;
  error();
  $('cloud-error').textContent = '';
  progress('正在連線…');
  $('waiting').showModal();
  try {
    await writing;
    await action();
  } catch (e) {
    if ($('cloud-dialog').open) $('cloud-error').textContent = friendly(e);
    else error(friendly(e));
  } finally {
    busy = false;
    $('waiting').close();
    if (!cloud.signedIn()) lockStudio();
    connection();
    if (state) render(false, false);
  }
}
async function refreshAccount() {
  const info = await cloud.info();
  const list = $('release-history');
  list.replaceChildren();
  for (const r of await cloud.history()) {
    list.append(
      el('button', {
        text:
          '版本 ' +
          r.revision +
          ' · ' +
          new Date(r.released_at).toLocaleString('zh-TW') +
          ' · ' +
          r.albums +
          ' 本',
        onclick: () => restoreRelease(r.revision),
      }),
    );
  }
  $('remote-status').textContent = info.revision
    ? '雲端版本 ' +
      info.revision +
      ' · ' +
      new Date(info.saved_at).toLocaleString('zh-TW') +
      '。' +
      (info.published_revision ? '目前公開版本 ' + info.published_revision + '。' : '尚未從工作室發佈。')
    : '還沒有雲端草稿。按「儲存到雲端」上傳這台裝置的編輯內容。';
  $('load-cloud').disabled = !info.revision;
  if (info.revision !== cloudRevision) cloudSaved = -1;
  if (info.revision && cloudRevision === 0) $('remote-status').textContent += ' 這個瀏覽器尚未同步。';
}
$('account').onclick = () => {
  $('cloud-error').textContent = '';
  connection();
  $('cloud-dialog').showModal();
  if (cloud.signedIn()) runCloud(refreshAccount);
};
$('login').onclick = () => $('key-file').click();
$('key-file').onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  runCloud(async () => {
    await cloud.login(file, $('remember').checked);
    connection();
    await refreshAccount();
  });
};
$('logout').onclick = () =>
  runCloud(async () => {
    await cloud.logout();
    $('cloud-dialog').close();
    flash('已登出，這個瀏覽器仍保有本機草稿。');
  });
$('load-cloud').onclick = async () => {
  if (
    !(await confirmRemove(
      '載入雲端草稿？',
      '目前編輯內容會被雲端版本取代。你可先下載 ZIP，或載入後按復原。',
      '載入雲端',
    ))
  )
    return;
  runCloud(async () => {
    const remote = await cloud.loadCloud(progress);
    validateDraft(remote.data);
    for (const [path, blob] of remote.assets) {
      assets.set(path, blob);
      if (urls.has(path)) URL.revokeObjectURL(urls.get(path));
      urls.set(path, URL.createObjectURL(blob));
    }
    commit(() => {
      state = remote.data;
      cloudRevision = remote.revision;
      ensureIds();
      activeAlbumId = (state.albums.find((a) => !a.published && a.photos.length) || state.albums[0])
        ?._id;
      activePhotoId = null;
      selected.clear();
      mode = 'board';
    });
    cloudSaved = revision;
    paused = false; syncIssue = '';
    $('cloud-dialog').close();
    const ok = await flushLocal();
    if (ok) flash('雲端版本 ' + cloudRevision + ' 已載入並存至本機');
  });
};
async function restoreRelease(version) {
  if (
    !(await confirmRemove(
      '將版本 ' + version + ' 載入本機草稿？',
      '目前公開內容會繼續顯示，直到你確認發佈。本機既有私人相簿會一起保留，可按復原。',
      '載入版本',
    ))
  )
    return;
  runCloud(async () => {
    const remote = await cloud.loadCloud(progress, version);
    const data = remote.data;
    const privateAlbums = state.albums.filter((a) => !a.published);
    const slugs = new Set(data.albums.map((a) => a.slug));
    for (const a of privateAlbums) {
      const copy = clone(a);
      while (slugs.has(copy.slug)) copy.slug += '-private';
      slugs.add(copy.slug);
      data.albums.push(copy);
      if (!data.site.categories.some((c) => c.id === a.category))
        data.site.categories.push(clone(state.site.categories.find((c) => c.id === a.category)));
    }
    validateDraft(data);
    for (const [path, blob] of remote.assets) {
      assets.set(path, blob);
      if (urls.has(path)) URL.revokeObjectURL(urls.get(path));
      urls.set(path, URL.createObjectURL(blob));
    }
    commit(() => {
      state = data;
      ensureIds();
      activeAlbumId = data.albums[0]?._id;
      activePhotoId = null;
      selected.clear();
      mode = 'board';
    });
    $('cloud-dialog').close();
    await flushLocal();
    flash('已載入版本 ' + version + '，確認後可重新發佈');
  });
}
function showLinks(data) {
  const select = $('share-page');
  const root = 'https://4100e020.github.io/photography-portfolio/';
  select.replaceChildren(
    new Option('首頁', root),
    ...ordered(data.albums.filter((a) => a.published)).map(
      (a) => new Option(a.title, root + '?album=' + encodeURIComponent(a.slug)),
    ),
  );
  if (mode !== 'home' && album()?.published)
    select.value = root + '?album=' + encodeURIComponent(album().slug);
  select.onchange = () => {
    $('share-url').value = select.value;
    $('visit-release').href = select.value;
    $('copy-status').textContent = '';
  };
  select.onchange();
  $('share-dialog').showModal();
}
$('copy-release').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('share-url').value);
    $('copy-status').textContent = '已複製公開網址';
  } catch {
    $('share-url').select();
    $('copy-status').textContent = '已選取網址，可使用系統複製功能';
  }
};
async function syncCloud(release = false) {
  const data = snapshot(),
    version = revision;
  if (release) validate(data.site, data.albums);
  else validateDraft(data);
  const localOK = await flushLocal();
  const remote = await cloud.info();
  if (remote.revision !== cloudRevision) {
    cloudSaved = -1;
    if (
      !(await confirmRemove(
        '雲端已有不同版本',
        '雲端版本 ' +
          remote.revision +
          ' 儲存於 ' +
          new Date(remote.saved_at).toLocaleString('zh-TW') +
          '。如要保留它，請取消並從「雲端管理」載入。繼續會用本機內容取代雲端草稿。',
        '以本機取代雲端',
      ))
    )
      return;
  }
  if (cloudSaved !== version || !cloudRevision) {
    const result = await cloud.saveCloud(data, assets, remote.revision, progress);
    cloudRevision = result.revision;
    cloudSaved = version;
    paused = false; syncIssue = '';
    await flushLocal();
  }
  if (release) {
    progress('正在發佈作品…');
    for (const key of ['line', 'behance', 'threads'])
      if (data.site[key] && !external(data.site[key], platforms[key][1]))
        throw Error('請檢查 ' + platforms[key][0] + ' 的個人頁網址');
    await cloud.publish(cloudRevision);
    showLinks(data);
    flash('已發佈版本 ' + cloudRevision + ' · 重新整理公開網站即可查看');
  } else flash('雲端已儲存 · 版本 ' + cloudRevision + (localOK ? '' : ' · 本機儲存仍有問題'));
}
$('save').onclick = async () => {
  if (!state || busy) return;
  if (cloud.signedIn()) return runCloud(() => syncCloud());
  error();
  if (await flushLocal()) flash('已儲存到這個瀏覽器。登入雲端後可跨裝置編輯。');
};
$('push-cloud').onclick = () => {
  $('cloud-dialog').close();
  $('save').click();
};
$('publish').onclick = () => {
  if (!cloud.signedIn()) {
    $('account').click();
    $('cloud-error').textContent = '請先登入，完成後再按「發佈」。';
    return;
  }
  error();
  const list = $('release-list');
  list.replaceChildren();
  for (const a of ordered(state.albums)) {
    const box = el('input', { type: 'checkbox' });
    box.checked = a.published;
    box.disabled = !a.photos.length;
    box.value = a._id;
    list.append(
      el(
        'label',
        { class: 'check-label' },
        box,
        el('span', { text: a.title + ' · ' + a.photos.length + ' 張' }),
      ),
    );
  }
  const hero = state.albums.flatMap((a) => a.photos).find((p) => p.image === state.site.hero);
  $('release-note').textContent =
    '首頁主圖會獨立公開 · ' + (hero?.alt || state.site.heroAlt) + '。取消勾選會從網站下架相簿。';
  $('publish-dialog').showModal();
};
$('confirm-publish').onclick = () => {
  const ids = new Set([...$('release-list').querySelectorAll('input:checked')].map((box) => box.value));
  if (state.albums.some((a) => a.published !== ids.has(a._id)))
    commit(() => {
      for (const a of state.albums) a.published = ids.has(a._id);
    });
  $('publish-dialog').close();
  runCloud(() => syncCloud(true));
};
for (const [id, pattern] of [
  ['pair', 'pair'],
  ['story', 'story'],
])
  $(id).onclick = () =>
    commit(() => {
      album().photos = groupPhotos(album().photos, selected, pattern);
    });
$('ungroup').onclick = () => commit(() => ungroup(album().photos, selected));
setupDrive({ upload, openFiles: () => $('upload-input').click() });
const storyDragType = 'application/x-frame-story';
function storyDropTarget(target, a, position, before) {
  target.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes(storyDragType)) return;
    event.preventDefault();
    target.classList.add('story-target');
  });
  target.addEventListener('dragleave', event => {
    if (!target.contains(event.relatedTarget)) target.classList.remove('story-target');
  });
  target.addEventListener('drop', event => {
    target.classList.remove('story-target');
    if (!event.dataTransfer.types.includes(storyDragType)) return;
    event.preventDefault();
    const payload = event.dataTransfer.getData(storyDragType);
    if (!/^\d+$/.test(payload)) return;
    const index = Number(payload), block = a.storyBlocks?.[index];
    if (!block || block === before) return;
    commit(() => dropStory(a,index,position,before));
    focusStory(block);
  });
}
function storyCard(a, index, count) {
  const block = a.storyBlocks[index], position = slot(block,count);
  const card = el('article', {class:'story-card', 'aria-label':kinds[block.kind] || '內文'});
  const edit = el('button', {class:'story-surface', 'aria-label':'編輯區塊內容', onclick:() => openStory(index)});
  edit.innerHTML = storyMarkup(block,index,false);
  if (hasText(block.kind) && !block.text) edit.append('輸入區塊文字…');
  const peers = storyLayout(a,count)[position];
  const controls = el('div', {class:'story-tools'}, el('strong',{text:kinds[block.kind] || '內文'}));
  for (const [direction,label] of [[-1,'上移'],[1,'下移']]) {
    const button = el('button',{text:label, onclick:() => {
      commit(() => shiftStory(a,index,direction,count));
      focusStory(block);
    }});
    button.disabled = direction < 0 ? !position && peers[0] === index : position === count && peers.at(-1) === index;
    controls.append(button);
  }
  controls.append(el('button',{text:'複製', onclick:() => {
    const copy = clone(block);
    commit(() => a.storyBlocks.splice(index+1,0,copy));
    focusStory(copy);
  }}),el('button',{text:'移除', onclick:() => commit(() => a.storyBlocks.splice(index,1))}));
  const handle = el('span',{class:'story-handle',draggable:'true',title:'拖到其他區塊前，或拖到照片群組後',text:'⠿ 拖曳'});
  handle.ondragstart = event => {
    event.dataTransfer.setData(storyDragType,String(index));
    event.dataTransfer.effectAllowed = 'move';
  };
  handle.ondragend = () => document.querySelectorAll('.story-target').forEach(n=>n.classList.remove('story-target'));
  controls.prepend(handle);
  storyDropTarget(card,a,position,block);
  card.append(edit,controls);
  return card;
}
function focusStory(block) {
  const index = album().storyBlocks.indexOf(block);
  $('photo-board').querySelector('[data-story="'+index+'"]')?.closest('button')?.focus();
}
function openStory(index, position) {
  const a = album();
  if (!a) return;
  const units = blocks(a.photos);
  if (index === undefined) {
    commit(() => (a.storyBlocks ||= []).push({kind:'text',text:'',position:position ?? units.length}));
    index = a.storyBlocks.length - 1;
  }
  const block = a.storyBlocks[index];
  if (!block) return;
  const panel = $('block-list');
  const preview = el('div',{class:'story-sample'});
  const body = el('textarea', {rows:5,maxlength:5000,placeholder:'輸入在相簿中顯示的內容'});
  body.value = block.text || '';
  const textLabel = el('label',{class:'field'},'區塊文字',body);
  const url = el('input',{type:'url',placeholder:'https://',maxlength:2048});
  url.value = block.url || '';
  const urlLabel = el('label',{class:'field story-url'},'連結網址',url);
  const urlError = el('small', {class:'error'});
  urlLabel.append(urlError);
  url.oninput = () => {commit(() => block.url = url.value,'story-url-'+index); refresh();};
  const refresh = () => {
    preview.innerHTML = storyMarkup(block,index,false);
    urlLabel.hidden = block.kind !== 'link';
    urlError.textContent = block.kind === 'link' && !storyLink(block.url) ? '請填入完整 HTTPS 網址，訪客才能看到按鈕。' : '';
    textLabel.hidden = !hasText(block.kind);
    align.hidden = textLabel.hidden;
  };
  function setting(label, options, selected, apply) {
    const select = el('select');
    for (const [value,text] of Object.entries(options)) select.append(el('option',{value,text}));
    select.value = selected;
    select.onchange = () => {commit(() => apply(select.value)); refresh();};
    return el('label',{class:'field'},label,select);
  }
  const kind = setting('區塊類型',kinds,block.kind,value => block.kind = value);
  const locations = {0:'相簿開頭'};
  units.forEach((unit,i) => locations[i+1] = '接在「' + unit.at(-1).alt + '」之後');
  const location = setting('插入位置', locations, slot(block,units.length),value => block.position = Number(value));
  const size = setting('尺寸',{small:'小',normal:'標準',large:'大'},block.size || 'normal',value => block.size = value);
  const align = setting('文字對齊',{left:'靠左',center:'置中',right:'靠右'},block.align || 'left',value => block.align = value);
  body.oninput = () => {commit(() => block.text = body.value,'story-'+index); refresh();};
  const tools = el('details',{class:'story-options'},el('summary',{text:'章節組合與跨相簿複製'}));
  const addChapter = el('button',{text:'在此區塊後加入標題＋內文',onclick:() => {
    const additions = [{kind:'heading',text:'章節標題'}, {kind:'text',text:''}]
      .map(item => ({...item,position:slot(block,units.length)}));
    commit(() => a.storyBlocks.splice(index+1,0,...additions));
    $('block-dialog').close();
    openStory(index+1);
  }});
  tools.append(addChapter);
  const destinations = state.albums.filter(other => other !== a);
  if (destinations.length) {
    const destination = el('select',{'aria-label':'目的相簿'});
    for (const other of destinations) destination.append(el('option',{value:other._id,text:other.title}));
    const where = el('select',{'aria-label':'目的相簿位置'},el('option',{value:'end',text:'相簿末尾'}),el('option',{value:'start',text:'相簿開頭'}));
    const feedback = el('p',{role:'status'});
    const copy = el('button',{text:'複製到目的相簿',onclick:() => {
      const target = state.albums.find(item => item._id === destination.value);
      if (!target) return;
      const copy = clone(block);
      copy.position = where.value === 'start' ? 0 : blocks(target.photos).length;
      commit(() => {
        const items = target.storyBlocks ||= [];
        if (where.value === 'start') items.unshift(copy);
        else items.push(copy);
      });
      feedback.textContent = '已複製到「' + target.title + '」';
    }});
    tools.append(el('label',{class:'field'},'目的相簿',destination),where,copy,feedback);
  }
  panel.replaceChildren(kind,location,textLabel,urlLabel,size,align,preview,tools);
  refresh();
  $('block-dialog').showModal();
  if (!textLabel.hidden) body.focus();
}
$('block-open').onclick = () => openStory();
