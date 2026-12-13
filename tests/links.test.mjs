import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chosenAlbum, driveURL, external } from '../public/assets/links.mjs';
import { home, album } from '../public/assets/render.mjs';
import { publishable } from '../backend/logic.mjs';
const load = async (name) => JSON.parse(await readFile(new URL('../content/' + name, import.meta.url)));
const site = await load('site.json'),
  a = await load('albums/01-live.json');
test('feature selection respects visibility and custom hero on legacy sites', () => {
  const photo = { ...a, cover: 'uploads/sample.png' };
  assert.equal(chosenAlbum(site, [photo]), photo);
  assert.equal(chosenAlbum({ ...site, featuredSlug: '' }, [photo]), undefined);
  assert.equal(chosenAlbum(site, [{ ...photo, published: false }]), undefined);
  const html = home({ ...site, featuredSlug: a.slug }, [photo], '/portfolio');
  assert.ok(html.includes('?album=' + a.slug));
  assert.ok(html.includes('/portfolio/uploads/sample.png'));
});
test('private delivery URL never enters release JSON or markup', () => {
  const draft = {
    ...a,
    driveUrl: 'https://drive.google.com/drive/folders/example',
    driveLabel: '交付照片',
  };
  assert.ok(!JSON.stringify(publishable({ site, albums: [draft] })).includes(draft.driveUrl));
  assert.ok(!album(site, draft, '').includes(draft.driveUrl));
  assert.ok(album(site, { ...draft, drivePublic: true }, '').includes(draft.driveUrl));
  assert.equal(driveURL('https://drive.google.com.other.test/file'), '');
});
test('footer icon links respect configured order, escape labels and reject unrelated hosts', () => {
  const html = home(
    {
      ...site,
      line: 'https://lin.ee/share',
      behance: 'https://behance.net/test',
      socialOrder: ['line', 'behance'],
    },
    [a],
    '',
  );
  assert.ok(html.indexOf('aria-label="LINE"') < html.indexOf('aria-label="Behance"'));
  assert.equal(external('javascript:example', ['threads.net']), '');
});
