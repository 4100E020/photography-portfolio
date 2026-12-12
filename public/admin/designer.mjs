import {
  PHOTO_DEFAULTS,
  LIMITS,
  photoMarkup,
  photoStyle,
  panPosition,
} from '../assets/gallery.mjs?v=design1';
const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const positions = (p) => p.position.split(' ').map(parseFloat);
const ratios = {
  original: '原比例',
  square: '1:1',
  social: '4:5',
  landscape: '3:2',
  portrait: '2:3',
  classic: '4:3',
  cinema: '16:9',
  vertical: '9:16',
  custom: '自訂',
};
const frameOptions = { none: '無框', white: '白框', black: '黑框' };
const labels = {
  zoom: '裁切放大',
  width: '版面寬度',
  align: '左右位置',
  offset: '頂部留白',
  frameSize: '邊框粗細',
  x: '水平焦點',
  y: '垂直焦點',
};
function range(key) {
  const [min, max] = LIMITS[key] || [0, 100];
  const unit = ['offset', 'frameSize'].includes(key) ? 'px' : '%';
  return `<label class="tune"><span>${labels[key]}</span><input type="range" data-key="${key}" min="${min}" max="${max}"><output></output><small>${unit}</small></label>`;
}
function options(name, values) {
  return `<div class="choices ${name}" role="group" aria-label="${name === 'frame' ? '邊框顏色' : '照片比例'}">${Object.entries(
    values,
  )
    .map(([value, label]) => `<button data-choice="${name}" data-value="${value}">${label}</button>`)
    .join('')}</div>`;
}
function reflect(root, p) {
  const [x, y] = positions(p);
  for (const input of root.querySelectorAll('[data-key]')) {
    const key = input.dataset.key,
      value = { x, y }[key] ?? p[key];
    input.value = value;
    if (input.type === 'range') input.nextElementSibling.textContent = value;
    input.disabled = (key === 'frameSize' && p.frame === 'none') || (key === 'align' && p.width === 100);
  }
  for (const btn of root.querySelectorAll('[data-choice]'))
    btn.setAttribute('aria-pressed', btn.dataset.value === p[btn.dataset.choice]);
  const custom = root.querySelector('.custom-ratio');
  if (custom) custom.hidden = p.ratio !== 'custom';
}
function bind(root, get, set) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-choice]');
    if (!btn) return;
    const { choice, value } = btn.dataset;
    set({
      [choice]: value,
      ...(choice === 'frame' && value !== 'none' && !get().frameSize ? { frameSize: 12 } : {}),
    });
  });
  root.addEventListener('input', (e) => {
    const key = e.target.dataset.key;
    if (!key || e.target.type === 'number') return;
    const v = Number(e.target.value);
    if (key === 'x' || key === 'y') {
      const [x, y] = positions(get());
      set({ position: (key === 'x' ? v : x) + '% ' + (key === 'y' ? v : y) + '%' });
    } else set({ [key]: v });
  });
}
const frameControls = options('frame', frameOptions) + range('frameSize');
export function quickControls(get, change) {
  const root = $('quick-photo');
  root.innerHTML = range('width') + range('align') + frameControls;
  const refresh = () => reflect(root, { ...PHOTO_DEFAULTS, ...get() });
  bind(
    root,
    () => ({ ...PHOTO_DEFAULTS, ...get() }),
    (patch) => {
      change(patch);
      refresh();
    },
  );
  return refresh;
}
export function initDesigner() {
  const dialog = $('design-dialog'),
    root = $('design-fields'),
    area = $('stage-area'),
    cell = $('stage-cell'),
    sample = $('design-sample');
  root.innerHTML = `<div class="design-group"><h3>裁切比例</h3>${options('ratio', ratios)}
 <div class="custom-ratio"><label>寬 <input type="number" data-key="ratioW" min="1" max="100"></label> × <label>高 <input type="number" data-key="ratioH" min="1" max="100"></label></div>
 ${range('zoom')}<details><summary>精確調整焦點</summary>${range('x')}${range('y')}</details>
 <p class="field-hint">雙指縮放或拖曳滑桿。相簿縮圖套用裁切，訪客點開可看完整照片。</p><button id="center-crop">焦點置中</button><button id="reset-crop">還原裁切</button></div>
 <div class="design-group"><h3>邊框</h3>${frameControls}</div>
 <div class="design-group"><h3>欄內位置</h3>${range('width')}${range('align')}
 <div class="choices"><button data-align="0">靠左</button><button data-align="50">置中</button><button data-align="100">靠右</button></div>
 ${range('offset')}<p class="field-hint">按「移動位置」可拖曳排版，滿寬時會先縮至 80%。窄欄會限制邊框厚度。</p></div>`;
  let p,
    onApply,
    img,
    windowBox,
    drag,
    comparing = false,
    batch = false,
    moving = false;
  const fingers = new Map();
  const distance = () => {
    const [a, b] = [...fingers.values()];
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  function paint() {
    if (!dialog.open) return;
    const v = comparing ? PHOTO_DEFAULTS : p;
    sample.setAttribute('style', photoStyle(v));
    windowBox.dataset.cropped = v.ratio !== 'original';
    reflect(root, p);
    $('pan-mode').setAttribute('aria-pressed', moving);
    $('pan-mode').textContent = moving ? '回到裁切' : '移動位置';
    const movable = v.ratio !== 'original' || v.zoom > 100;
    $('drag-tip').textContent = comparing
      ? '原始構圖'
      : moving
        ? '拖曳調位置'
        : movable
          ? '拖曳調構圖'
          : '先放大再拖曳';
    sample.classList.toggle(
      'show-grid',
      !comparing && !moving && $('grid-toggle').getAttribute('aria-pressed') === 'true',
    );
    $('compare').textContent = comparing ? '回到編輯' : '看原圖';
    $('compare').setAttribute('aria-pressed', comparing);
    for (const b of root.querySelectorAll('[data-align]')) {
      b.disabled = p.width === 100;
      b.setAttribute('aria-pressed', p.align === Number(b.dataset.align));
    }
    // Scale the whole virtual column uniformly, including the mat and the top margin.
    const w = area.clientWidth - 32,
      h = area.clientHeight - 32;
    cell.style.width = Math.max(280, Math.min(820, w)) + 'px';
    const fullHeight = (sample.offsetHeight * 100) / v.width;
    const scale = Math.min(w / cell.offsetWidth, h / Math.max(1, fullHeight, cell.offsetHeight), 1);
    cell.style.transform = 'scale(' + scale + ')';
  }
  function patch(data) {
    comparing = false;
    if ('ratio' in data || 'zoom' in data || 'position' in data) moving = false;
    Object.assign(p, data);
    $('design-notice').textContent = '';
    paint();
  }
  bind(root, () => p, patch);
  root.onchange = (e) => {
    if (e.target.type !== 'number') return;
    const key = e.target.dataset.key;
    const value = clamp(Math.round(Number(e.target.value)), 1, 100);
    const next = { ...p, [key]: value };
    if (next.ratioW / next.ratioH < 0.2 || next.ratioW / next.ratioH > 5) {
      $('design-notice').textContent = '比例須介於 1:5 與 5:1 之間。';
      paint();
      return;
    }
    patch({ [key]: value });
  };
  for (const b of root.querySelectorAll('[data-align]'))
    b.onclick = () => patch({ align: Number(b.dataset.align) });
  $('center-crop').onclick = () => patch({ position: '50% 50%' });
  $('reset-crop').onclick = () => patch({ position: '50% 50%', ratio: 'original', zoom: 100 });
  $('pan-mode').onclick = () => {
    moving = !moving;
    if (moving && p.width === 100) patch({ width: 80 });
    else patch({});
  };
  $('compare').onclick = () => {
    comparing = !comparing;
    paint();
  };
  $('grid-toggle').onclick = (e) => {
    e.currentTarget.setAttribute(
      'aria-pressed',
      e.currentTarget.getAttribute('aria-pressed') !== 'true',
    );
    paint();
  };
  sample.onpointerdown = (e) => {
    if (comparing || batch || !img.naturalWidth || e.button !== 0 || fingers.size >= 2) return;
    e.preventDefault();
    sample.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      drag = { distance: distance(), zoom: p.zoom };
      return;
    }
    const r = windowBox.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      start: positions(p),
      point: [e.clientX, e.clientY],
      size: [r.width, r.height],
      width: cell.getBoundingClientRect().width,
      align: p.align,
      offset: p.offset,
    };
  };
  sample.onpointermove = (e) => {
    if (!fingers.has(e.pointerId) || !drag) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      patch({ zoom: clamp(Math.round((drag.zoom * distance()) / drag.distance), 100, 400) });
      return;
    }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.point[0],
      dy = e.clientY - drag.point[1];
    if (moving) {
      patch({
        align: clamp(
          Math.round(drag.align + (dx * 10000) / Math.max(1, drag.width * (100 - p.width))),
          0,
          100,
        ),
        offset: clamp(Math.round(drag.offset + (dy * cell.offsetWidth) / drag.width), 0, 240),
      });
      return;
    }
    const [x, y] = panPosition(
      drag.start,
      [dx, dy],
      drag.size,
      [img.naturalWidth, img.naturalHeight],
      p.zoom,
    );
    patch({ position: x + '% ' + y + '%' });
  };
  sample.onpointerup =
    sample.onpointercancel =
    sample.onlostpointercapture =
      (e) => {
        fingers.delete(e.pointerId);
        drag = null;
      };
  sample.onkeydown = (e) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!delta) return;
    e.preventDefault();
    if (moving) {
      patch({ align: clamp(p.align + delta[0], 0, 100), offset: clamp(p.offset + delta[1], 0, 240) });
      return;
    }
    patch({
      position: positions(p)
        .map((v, i) => clamp(v + delta[i] * (e.shiftKey ? 10 : 1), 0, 100) + '%')
        .join(' '),
    });
  };
  new ResizeObserver(paint).observe(area);
  $('design-cancel').onclick = () => dialog.close();
  function apply(all) {
    const edits = all === 'frame' ? { frame: p.frame, frameSize: p.frameSize } : p;
    dialog.close();
    onApply(edits, all);
  }
  $('design-apply').onclick = () => apply(batch ? 'frame' : false);
  $('copy-design').onclick = () => apply(true);
  return ({ photo, url, background, count, frameOnly = false, save }) => {
    batch = frameOnly;
    onApply = save;
    moving = false;
    fingers.clear();
    const original = { ...PHOTO_DEFAULTS, ...photo };
    p = Object.fromEntries(Object.keys(PHOTO_DEFAULTS).map((k) => [k, original[k]]));
    comparing = false;
    drag = null;
    $('design-notice').textContent = '';
    $('design-title').textContent = batch ? '批次加框 · ' + count + ' 張' : '編輯照片';
    $('copy-design').hidden = batch || count < 2;
    $('copy-design').textContent = '套用全部設定到 ' + count + ' 張';
    $('design-apply').textContent = batch ? '套用到 ' + count + ' 張' : '套用';
    $('reset-design').textContent = batch ? '移除邊框' : '全部重設';
    $('reset-design').onclick = () => patch(batch ? { frame: 'none', frameSize: 12 } : PHOTO_DEFAULTS);
    dialog.classList.toggle('framing', batch);
    sample.innerHTML = photoMarkup(p, '<img alt="裁切預覽" draggable="false">');
    windowBox = sample.querySelector('.photo-window');
    img = sample.querySelector('img');
    img.onload = paint;
    img.src = url;
    cell.dataset.background = background;
    dialog.showModal();
    root.parentElement.scrollTop = 0;
    paint();
  };
}
