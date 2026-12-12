import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { photoStyle, panPosition } from '../public/assets/gallery.mjs';
import { validate } from '../src/model.mjs';
import { album, home } from '../src/templates.mjs';
import { createZip, readZip } from '../public/admin/zip.mjs';

const load = async (name) =>
  JSON.parse(await readFile(new URL('../content/' + name + '.json', import.meta.url), 'utf8'));
const site = await load('site'),
  base = await load('albums/01-live');
const withPhoto = (patch) => ({ ...base, photos: [{ ...base.photos[0], ...patch }] });
test('legacy album defaults preserve the entire image and no frame', () => {
  const style = photoStyle(base.photos[0]);
  assert.match(style, /--photo-width:100%;--indent:0%;--offset:0px;--frame:transparent;--edge:0px/);
  assert.match(style, /--photo-ratio:auto;--photo-position:50% 50%;--zoom:1;/);
});
test('pan converts screen travel to bounded object position on each axis', () => {
  assert.deepEqual(panPosition([50, 50], [50, 70], [200, 200], [800, 400], 100), [25, 50]);
  assert.deepEqual(panPosition([50, 50], [-400, 60], [200, 200], [400, 400], 200), [100, 20]);
  assert.deepEqual(panPosition([50, 30], [1000, -400], [100, 100], [400, 400], 400), [0, 100]);
});
test('custom crop, alignment and mat survive ZIP round trip and both renderers', async () => {
  const a = withPhoto({
    ratio: 'custom',
    ratioW: 7,
    ratioH: 8,
    zoom: 175,
    position: '50% 63%',
    width: 75,
    align: 80,
    offset: 20,
    frame: 'black',
    frameSize: 6,
  });
  const entries = await readZip(await createZip([{ name: 'album.json', data: JSON.stringify(a) }]));
  const restored = JSON.parse(new TextDecoder().decode(entries[0].data));
  validate(site, [restored]);
  for (const images of [{}, () => 'blob:local-image']) {
    const html = album(site, restored, '/portfolio', images);
    assert.match(
      html,
      /--photo-ratio:7 \/ 8;--photo-position:50% 63%;--zoom:1.75;--photo-width:75%;--indent:20%;--offset:20px;--frame:black;--edge:6px/,
    );
    assert.match(html, /class="photo-window" data-cropped="true"/);
  }
});
test('layout bounds and malicious CSS values are rejected on restore and build', () => {
  for (const patch of [
    { width: 101 },
    { width: 19 },
    { frame: 'blue' },
    { frameSize: 81 },
    { zoom: 500 },
    { align: '0%' },
    { offset: -1 },
    { ratio: 'custom', ratioW: 100, ratioH: 1 },
    { ratioW: '1;bad' },
  ])
    assert.throws(() => validate(site, [withPhoto(patch)]));
  for (const patch of [
    { heroPosition: '112% 15%' },
    { heroLayout: 'invalid' },
    { heroZoom: 0 },
    { workTitle: [] },
  ])
    assert.throws(() => validate({ ...site, ...patch }, []));
});
test('home preview honors custom labels, hero, theme, order and visibility', () => {
  const config = {
    ...site,
    heroLayout: 'banner',
    theme: 'dark',
    heroZoom: 125,
    heroPosition: '10% 90%',
    workTitle: '作品\n<測試>',
    sections: ['contact', 'work', 'about'],
  };
  const { albums } = validate(config, [{ ...base, published: false }]);
  for (const images of [{}, () => 'blob:photo']) {
    const html = home(config, albums, '/portfolio', images);
    assert.match(html, /data-hero="banner"/);
    assert.match(html, /--hero-zoom:1.25;--hero-focus:10% 90%/);
    assert.match(html, /作品<br>&lt;測試&gt;/);
    assert.match(html, /data-theme="dark"/);
    assert.ok(html.indexOf('id="contact"') < html.indexOf('id="work"'));
    assert.ok(!html.includes(base.title));
  }
});
