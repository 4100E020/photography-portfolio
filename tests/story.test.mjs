import test from 'node:test';
import assert from 'node:assert/strict';
import { storyMarkup, storyLayout, shiftStory, retainPositions } from '../public/assets/story.mjs';
test('legacy blocks, markup escaping and formatting', () => {
  const old = { text: '<script>作品</script>', position: 12, kind: 'heading' };
  assert.deepEqual(storyLayout({ storyBlocks: [old] }, 1), [[], [0]]);
  const markup = storyMarkup({ ...old, align: 'center', size: 'large' }, 0);
  assert.match(markup, /data-align="center"/);
  assert.match(markup, /&lt;script&gt;/);
  assert.doesNotMatch(storyMarkup({ ...old, kind: 'divider' }, 1), /作品/);
});
test('a single step swaps neighbors or moves across a photo group', () => {
  const a = { position: 0 },
    b = { position: 0 },
    c = { position: 1 },
    album = { storyBlocks: [a, b, c] };
  shiftStory(album, 0, 1, 1);
  assert.deepEqual(album.storyBlocks, [b, a, c]);
  shiftStory(album, 1, 1, 1);
  const order = storyLayout(album, 1).map((slot) => slot.map((i) => album.storyBlocks[i]));
  assert.deepEqual(order, [[b], [a, c]]);
});
test('blocks follow their photos through reordering, grouping and removal', () => {
  const items = [{ position: 0 }, { position: 1 }, { position: 2 }, { position: 3 }];
  retainPositions(items, ['a', 'b', 'c'], [[{ _id: 'c' }], [{ _id: 'a' }]]);
  assert.deepEqual(
    items.map((i) => i.position),
    [0, 2, 2, 1],
  );
});

import { dropStory } from '../public/assets/story.mjs';
test('moving between story peers keeps the requested insertion order', () => {
  const a = { position: 0 },
    b = { position: 1 },
    c = { position: 1 },
    album = { storyBlocks: [a, b, c] };
  dropStory(album, 0, 1, c);
  assert.deepEqual(
    album.storyBlocks.map((x) => (x === a ? 'a' : x === b ? 'b' : 'c')),
    ['b', 'a', 'c'],
  );
  dropStory(album, 2, 1);
  assert.equal(album.storyBlocks[0], c);
});
test('only complete HTTPS links render for visitors; incomplete links stay editable', () => {
  const block = { kind: 'link', url: 'javascript:alert(1)', text: '<作品>' };
  assert.equal(storyMarkup(block, 0), '');
  assert.match(storyMarkup(block, 0, false), /&lt;作品&gt;/);
  assert.match(
    storyMarkup({ ...block, url: 'https://example.com/gallery' }, 0),
    /href="https:\/\/example.com\/gallery"/,
  );
});
