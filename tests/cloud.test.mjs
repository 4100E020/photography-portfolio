import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { imageList, publishable, checkImage } from '../backend/logic.mjs';
import { stamp } from '../public/admin/drafts.mjs';
const load = async (path) =>
  JSON.parse(await readFile(new URL('../content/' + path, import.meta.url), 'utf8'));
const site = await load('site.json'),
  album = await load('albums/01-live.json');
test('private albums and their photos are absent from the release and public image list', () => {
  const photo = { ...album.photos[0], image: 'uploads/private.webp' };
  const draft = {
    site,
    albums: [
      album,
      { ...album, published: false, slug: 'private', cover: photo.image, photos: [photo] },
    ],
  };
  assert.deepEqual(imageList(draft), [photo.image]);
  const data = publishable(draft);
  assert.deepEqual(imageList(data), []);
  assert.equal(data.albums.length, 1);
  assert.ok(!JSON.stringify(data).includes('uploads/private.webp'));
  assert.equal(draft.albums.length, 2);
});
test('a photo chosen explicitly as the hero is public even if its album stays private', () => {
  const data = publishable({
    site: { ...site, hero: 'uploads/hero.png' },
    albums: [{ ...album, published: false }],
  });
  assert.deepEqual(imageList(data), ['uploads/hero.png']);
});
test('public image references are deduplicated and unrelated asset paths are refused', () => {
  const photo = { ...album.photos[0], image: 'uploads/repeat.jpg' };
  const data = { site, albums: [{ ...album, cover: photo.image, photos: [photo, photo] }] };
  assert.deepEqual(imageList(data), [photo.image]);
  for (const hero of [
    'uploads/../bad.png',
    'uploads/a.svg',
    'assets/test.svg',
    'https://example.org/a.png',
  ]) {
    assert.throws(() => publishable({ site: { ...site, hero }, albums: [] }));
  }
});
test('upload signature must match its file extension', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d', 'hex');
  assert.equal(checkImage('uploads/test.png', png), 'image/png');
  assert.throws(() => checkImage('uploads/test.jpg', png));
  assert.throws(() => checkImage('uploads/test.webp', Buffer.alloc(4)));
});
test('optimistic locking reads legacy draft timestamps and new revision ids', () => {
  assert.equal(stamp(null), null);
  assert.equal(stamp({ savedAt: 'old' }), 'old');
  assert.equal(stamp({ savedAt: 'old', stamp: 'unique' }), 'unique');
});
