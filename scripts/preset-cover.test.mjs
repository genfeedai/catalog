import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('a preset cannot borrow another shop card, even on the approved CDN', t => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-cover-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'presets/studio/portrait', 'prompts', 'workflows']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  copyFileSync(new URL('./validate.mjs', import.meta.url), join(root, 'scripts/validate.mjs'));
  writeFileSync(join(root, 'presets/catalog.json'), JSON.stringify({ groups: { studio: ['portrait'] } }));
  function validate(cover) {
    writeFileSync(join(root, 'presets/studio/portrait/preset.json'), JSON.stringify({
      key: 'portrait', label: 'Portrait', description: 'Studio portrait', cover,
    }));
    return spawnSync(process.execPath, ['scripts/validate.mjs'], { cwd: root, encoding: 'utf8' });
  }
  const cdn = 'https://cdn.genfeed.ai/assets/cards/presets/';
  for (const name of ['portrait.webp', 'portrait-3.webp']) {
    const result = validate(cdn + name);
    assert.equal(result.status, 0, result.stderr);
  }
  for (const name of ['landscape.webp', 'portrait-other.webp', 'portrait-0.webp', 'portrait.jpg', 'portrait.webp?token=abc']) {
    assert.match(validate(cdn + name).stderr, /portrait: cover/);
  }
  assert.match(validate(undefined).stderr, /portrait: cover/);
  assert.match(validate('https://cdn.genfeed.ai/portrait.webp').stderr, /portrait: cover/);
  assert.match(validate(null).stderr, /portrait: cover/);
});
