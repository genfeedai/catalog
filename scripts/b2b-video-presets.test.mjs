import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const [key, ratio, seconds] of [
  ['b2b-ad-variation', '9:16', 8],
  ['b2b-founder-talking-clip', '9:16', 8],
  ['b2b-product-explainer-clip', '16:9', 10],
]) {
  test(`${key} keeps the first choice and offers a compatible video alternative`, () => {
    const file = new URL(`../presets/b2b/${key}/preset.json`, import.meta.url);
    const preset = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(preset.mediaType, 'video');
    assert.deepEqual(preset.allowedModels, ['bytedance/seedance-2.5', 'minimax/h3']);
    assert.equal(preset.aspectRatio, ratio);
    assert.equal(preset.shots.reduce((sum, shot) => sum + shot.durationSeconds, 0), seconds);
    assert.ok(preset.referenceSlots.some((slot) => slot.kind === 'image' && slot.isRequired));
  });
}
