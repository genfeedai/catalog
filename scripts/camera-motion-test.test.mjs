import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { inputVariables, nodes } = JSON.parse(
  readFileSync(new URL('../workflows/camera-motion-test/workflow.json', import.meta.url), 'utf8'),
);

test('both clips are made in the format the person chose', () => {
  const format = inputVariables.find((input) => input.key === 'aspectRatio');
  assert.ok(format.validation.options.includes('9:16'));
  const clips = nodes.filter((node) => node.data.config.actionId === 'videoGen');
  assert.equal(clips.length, 2);
  for (const clip of clips) {
    assert.ok(clip.data.inputVariableKeys.includes('aspectRatio'));
    assert.equal(clip.data.config.parameters.aspectRatio, format.defaultValue);
  }
});
