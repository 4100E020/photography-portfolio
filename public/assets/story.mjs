import { escapeHTML } from './content.mjs?v=design1';

export const kinds = {
  text: '內文',
  heading: '標題',
  quote: '引言',
  link: '連結按鈕',
  divider: '分隔線',
  space: '留白',
};
export const hasText = (kind) => !['divider', 'space'].includes(kind);
export function slot(block, length) {
  return Math.min(length, Math.max(0, Number.isInteger(block.position) ? block.position : 0));
}
export function storyLayout(album, length) {
  const slots = Array.from({ length: length + 1 }, () => []);
  for (const [index, block] of (Array.isArray(album.storyBlocks) ? album.storyBlocks : []).entries()) {
    if (block && typeof block === 'object') slots[slot(block, length)].push(index);
  }
  return slots;
}
export function storyLink(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}
export function storyMarkup(block, index, interactive = true) {
  const kind = Object.hasOwn(kinds, block.kind) ? block.kind : 'text';
  const align = ['left', 'center', 'right'].includes(block.align) ? block.align : 'left';
  const size = ['small', 'large'].includes(block.size) ? block.size : 'normal';
  const tag = {
    text: 'p',
    heading: 'h2',
    quote: 'blockquote',
    divider: 'hr',
    space: 'div',
    link: 'div',
  }[kind];
  const attrs = `class="story-piece" data-story="${index}" data-kind="${kind}" data-size="${size}" data-align="${align}"`;
  if (kind === 'link') {
    const href = storyLink(block.url);
    const label = escapeHTML(block.text || '開啟連結');
    const button =
      href && interactive
        ? `<a class="story-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
        : `<span class="story-link">${label} ↗</span>`;
    return href || !interactive ? `<div ${attrs}>${button}</div>` : '';
  }
  return kind === 'divider'
    ? `<hr ${attrs}>`
    : `<${tag} ${attrs}>${hasText(kind) ? escapeHTML(block.text || '') : ''}</${tag}>`;
}
// Move one reading-order step, including steps across an entire photo group.
export function shiftStory(album, index, direction, length) {
  const items = album.storyBlocks,
    block = items[index],
    pos = slot(block, length);
  const peers = storyLayout(album, length)[pos];
  const neighbor = peers[peers.indexOf(index) + direction];
  if (neighbor !== undefined) {
    [items[index], items[neighbor]] = [items[neighbor], items[index]];
  } else if (pos + direction >= 0 && pos + direction <= length) {
    block.position = pos + direction;
    items.splice(index, 1);
    if (direction > 0) items.unshift(block);
    else items.push(block);
  }
}

// Position zero stays at the start. Other slots follow the preceding photo as
// groups are reordered, split or merged; deletion falls back to the nearest survivor.
export function retainPositions(items, previousEnds, currentUnits) {
  const positions = new Map();
  currentUnits.forEach((unit, i) => unit.forEach((photo) => positions.set(photo._id, i + 1)));
  const translated = [0];
  for (const id of previousEnds) translated.push(positions.get(id) ?? translated.at(-1));
  for (const item of items) item.position = translated[slot(item, previousEnds.length)];
}

// Drop before a story card, or at the start of a slot directly after a photo group.
export function dropStory(album, index, position, before) {
  const items = album.storyBlocks;
  const block = items[index];
  if (!block || block === before) return;
  items.splice(index, 1);
  block.position = position;
  const target = before ? items.indexOf(before) : items.findIndex((item) => item.position === position);
  items.splice(target < 0 ? items.length : target, 0, block);
}
