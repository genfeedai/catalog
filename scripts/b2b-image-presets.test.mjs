import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const key of ['b2b-case-study-slide', 'b2b-customer-quote-card', 'b2b-stat-insight-card']) {
  test(`${key} keeps its first image choice and offers a current reference-capable alternative`, () => {
    const file = new URL(`../presets/b2b/${key}/preset.json`, import.meta.url);
    const preset = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(preset.mediaType, 'image');
    assert.deepEqual(preset.allowedModels, ['google/nano-banana-2', 'google/nano-banana-2.1']);
  });
}
