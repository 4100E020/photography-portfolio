import assert from 'node:assert/strict';
import test from 'node:test';
import { parseManagementKey } from '../public/admin/cloud.mjs';
test('login accepts a raw key, pasted JSON or file text including surrounding whitespace', () => {
  const key = 'a'.repeat(43);
  for (const raw of [key, JSON.stringify({key}), '\uFEFF  '+JSON.stringify({key})+'\n'])
    assert.equal(parseManagementKey(raw),key);
  for (const raw of ['', '{', '{}', 'x'.repeat(44), '{"key":123}'])
    assert.throws(()=>parseManagementKey(raw),/金鑰格式/);
});
