import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPhotos, moveBlock, ungroup, blocks } from '../public/assets/groups.mjs';
import { fetchPhotos } from '../public/admin/drive-picker.mjs';
test('grouping selected photos preserves relative order, moves as a block and ungroups intact', () => {
  const photos = Array.from({ length: 6 }, (_, i) => ({ _id: i }));
  let grouped = groupPhotos(photos, new Set([0, 2, 3, 5]), 'story');
  assert.deepEqual(
    grouped.map((p) => p._id),
    [0, 2, 3, 5, 1, 4],
  );
  grouped = moveBlock(grouped, 2, 5);
  assert.deepEqual(
    blocks(grouped).map((x) => x.length),
    [1, 1, 4],
  );
  ungroup(grouped, new Set([3]));
  assert.equal(blocks(grouped).length, 6);
  assert.throws(() => groupPhotos(grouped, new Set([0]), 'pair'));
});
test('Drive import keeps successful downloads and reports inaccessible selections', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.includes('/bad?') ? new Response('', { status: 403 }) : new Response(new Uint8Array([1, 2, 3])),
  );
  const docs = ['good', 'bad'].map((id) => ({ id, name: id + '.png', mimeType: 'image/png' }));
  const result = await fetchPhotos(docs, 'fixture', () => {});
  assert.equal(result.files[0].name, 'good.png');
  assert.equal(result.errors.length, 1);
});
