import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const load = (key) =>
  JSON.parse(readFileSync(new URL(`../workflows/${key}/workflow.json`, import.meta.url), 'utf8'));
const action = (node) => node.data.config.actionId;
const into = (workflow, id) => workflow.edges.filter((edge) => edge.target === id);
const template = (workflow, id) =>
  workflow.nodes.find((node) => node.id === id).data.config.parameters.template;

const demo = load('ugc-product-demo');
const hooks = load('ugc-hook-test');
const talking = load('ugc-talking-video');
const branchOf = (node) => node.data.config.variationIndex;
const BRANCHES = [1, 2, 3, 4, 5];

test('each start frame is drawn from the person first, then the product photo', () => {
  // The prompts call them image 1 and image 2. One edge alone would reach the action as a string, not a list.
  for (const [workflow, person] of [[demo, 'input-character'], [hooks, 'opening-frame']]) {
    assert.deepEqual(
      into(workflow, 'still').filter((edge) => edge.targetHandle !== 'prompt').map((edge) => [edge.targetHandle, edge.source]),
      [['references', person], ['references', 'input-productImage']],
    );
  }
  assert.match(template(demo, 'prompt-still'), /woman in image 1.*If there is an image 2, it shows the real product/s);
});

test('no UGC clip is asked for music', () => {
  assert.match(template(demo, 'prompt-script'), /No background music/);
  assert.match(template(talking, 'ai-prompt-constructor-ugc'), /No background music/);
  for (const i of BRANCHES) assert.match(template(hooks, `hook-${i}-clip-prompt`), /No background music/);
});

test('every hook differs in its spoken line only', () => {
  const strip = (i) =>
    hooks.nodes
      .filter((node) => branchOf(node) === i && !node.id.endsWith('-output'))
      .map((node) => [action(node), JSON.stringify(node.data.config.parameters).replace(`HOOK ${i},`, 'HOOK,')]);
  for (const i of BRANCHES) assert.deepEqual(strip(i), strip(1));
});

test('each version is its own hook followed by the same rest of the ad', () => {
  for (const i of BRANCHES) {
    assert.deepEqual(
      into(hooks, `hook-${i}-join`).map((edge) => [edge.targetHandle, edge.source]),
      [['videos', `hook-${i}-captions`], ['videos', 'body']],
    );
  }
  assert.deepEqual(
    into(hooks, 'body').map((edge) => [edge.targetHandle, edge.source]),
    [['video', 'input-video'], ['startTime', 'input-hookSeconds']],
  );
});

test('no hook depends on another, and nothing is filmed before the review', () => {
  const byId = new Map(hooks.nodes.map((node) => [node.id, node]));
  for (const { id, source, target } of hooks.edges) {
    const from = branchOf(byId.get(source));
    if (from) assert.equal(from, branchOf(byId.get(target)), id);
  }
  for (const i of BRANCHES) {
    const wired = Object.fromEntries(into(hooks, `hook-${i}-clip`).map((edge) => [edge.targetHandle, edge.source]));
    assert.equal(wired.image, 'review-hooks');
    assert.deepEqual(into(hooks, `hook-${i}-extract`).map((edge) => edge.source), ['review-hooks']);
  }
});

test('every placeholder is wired, and optional text has a default', () => {
  for (const workflow of [demo, hooks, talking]) {
    for (const node of workflow.nodes.filter((item) => action(item) === 'promptConstructor')) {
      const names = [...node.data.config.parameters.template.matchAll(/{{(\w+)}}/g)].map((match) => match[1]);
      assert.deepEqual([...new Set(names)].sort(), into(workflow, node.id).map((edge) => edge.targetHandle).sort(), node.id);
    }
    for (const input of workflow.inputVariables) {
      if (!input.required && input.type === 'text') assert.ok(input.defaultValue, input.key);
    }
  }
});

test('the talking video starts from the approved frame of the person in the setup', () => {
  const images = (id) => into(talking, id).filter((edge) => edge.targetHandle !== 'prompt').map((edge) => [edge.targetHandle, edge.source]);
  assert.deepEqual(images('opening-frame'), [['image', 'workflow-input-avatar']]);
  assert.deepEqual(images('review-frame'), [['media', 'opening-frame']]);
  assert.deepEqual(images('generate-ugc-video'), [['image', 'review-frame']]);
  assert.match(template(talking, 'frame-prompt'), /{{setup}}/);
});

test('the phone of the talking video stands on its own, so the hands are free to gesture', () => {
  for (const id of ['frame-prompt', 'ai-prompt-constructor-ugc']) {
    const prompt = template(talking, id);
    assert.match(prompt, /phone stands propped/, id);
    assert.match(prompt, /no arm reaches toward the lens/i, id);
    assert.doesNotMatch(prompt, /arm's length|handheld/, id);
  }
});

test('the talking video keeps the eye color and frames the head without empty space above it', () => {
  for (const id of ['frame-prompt', 'ai-prompt-constructor-ugc']) {
    assert.match(template(talking, id), /keep the face[^.]*eye color/i, id);
  }
  assert.match(template(talking, 'frame-prompt'), /only a little space above the head/);
});
