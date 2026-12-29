import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = JSON.parse(
  readFileSync(new URL('../workflows/character-sheet-activity-video/workflow.json', import.meta.url), 'utf8'),
);
const into = (id) => workflow.edges.filter((edge) => edge.target === id);
const imageOf = (id) => into(id).filter((edge) => edge.targetHandle === 'image').map((edge) => edge.source);

test('each paid step reads its picture from the review before it', () => {
  assert.deepEqual(imageOf('sheet'), ['photo']);
  assert.deepEqual(into('review-sheet').map((edge) => edge.source), ['sheet']);
  assert.deepEqual(imageOf('frame'), ['review-sheet']);
  assert.deepEqual(into('review-frame').map((edge) => edge.source), ['frame']);
  assert.deepEqual(imageOf('video'), ['review-frame']);
  for (const id of ['review-sheet', 'review-frame']) {
    const { config } = workflow.nodes.find((node) => node.id === id).data;
    assert.equal(config.requireApproval, true);
    assert.equal(config.autoApproveIfNoResponse, false);
  }
});

test('the opening frame has the shape of the video', () => {
  const size = (id) => workflow.nodes.find((node) => node.id === id).data.config.parameters;
  assert.equal(size('frame').width / size('frame').height, size('video').width / size('video').height);
  assert.equal(size('video').aspectRatio, '9:16');
});

test('every placeholder is wired, and only the photo is required', () => {
  for (const node of workflow.nodes.filter((item) => item.data.config.actionId === 'promptConstructor')) {
    const names = [...node.data.config.parameters.template.matchAll(/{{(\w+)}}/g)].map((match) => match[1]);
    assert.deepEqual([...new Set(names)].sort(), into(node.id).map((edge) => edge.targetHandle).sort(), node.id);
  }
  for (const input of workflow.inputVariables) {
    assert.equal(input.required, input.key === 'photo', input.key);
    if (!input.required) assert.ok(input.defaultValue, input.key);
  }
});

test('the default outfit suits the default workout', () => {
  const input = workflow.inputVariables.find((item) => item.key === 'outfit');
  assert.match(input.defaultValue, /training/i);
  assert.doesNotMatch(input.defaultValue, /as in the photo/i);
  const node = workflow.nodes.find((item) => item.id === into('sheet-prompt').find((edge) => edge.targetHandle === 'outfit').source);
  assert.equal(node.data.config.defaultValue, input.defaultValue);
});

test('every step keeps the eye color', () => {
  for (const id of ['sheet-prompt', 'frame-prompt', 'video-prompt']) {
    const { template } = workflow.nodes.find((node) => node.id === id).data.config.parameters;
    assert.match(template, /keep the face[^.]*eye color/i, id);
  }
});
