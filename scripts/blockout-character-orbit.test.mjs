import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { nodes, edges, inputVariables } = JSON.parse(
  readFileSync(
    new URL('../workflows/blockout-character-orbit/workflow.json', import.meta.url),
    'utf8',
  ),
);
const byId = new Map(nodes.map((node) => [node.id, node]));
const only = (matches) => {
  const found = nodes.filter(matches);
  assert.equal(found.length, 1);
  return found[0];
};
const action = (actionId) => only((node) => node.data.config.actionId === actionId);
const gate = only((node) => node.type === 'reviewGate');
const into = (id) =>
  Object.fromEntries(edges.filter((edge) => edge.target === id).map((edge) => [edge.targetHandle, edge]));
const inputOf = (edge) => byId.get(edge.source).data.config.inputName;

test('the paid video reads the guide and the scene only from the review gate', () => {
  const video = into(action('videoGen').id);
  assert.deepEqual([video.videoReference.source, video.videoReference.sourceHandle], [gate.id, 'media']);
  assert.equal(inputOf(video.image), 'castImage');
  assert.equal(video.prompt.source, action('promptConstructor').id);
  const { scene } = into(action('promptConstructor').id);
  assert.deepEqual([scene.source, scene.sourceHandle], [gate.id, 'caption']);
});

test('the gate shows the blockout made from the chosen camera move and cast size', () => {
  const blockout = action('orbitBlockout');
  assert.equal(into(gate.id).media.source, blockout.id);
  assert.equal(inputOf(into(gate.id).caption), 'scene');
  assert.equal(inputOf(into(blockout.id).move), 'cameraMove');
  assert.equal(inputOf(into(blockout.id).characters), 'characters');
  assert.equal(gate.data.config.autoApproveIfNoResponse, false);
});

test('the guide covers the whole clip at the same shape', () => {
  const guide = action('orbitBlockout').data.config.parameters;
  const video = action('videoGen').data.config.parameters;
  for (const key of ['duration', 'width', 'height']) assert.equal(guide[key], video[key], key);
});

test('the prompt matches figures to characters by order, never by a color that may not be there', () => {
  const { template } = action('promptConstructor').data.config.parameters;
  for (const text of ['@Video1', '@Image1', 'same left-to-right order', '{{scene}}'])
    assert.ok(template.includes(text), text);
  assert.doesNotMatch(template, /\b(red|blue|yellow)\b/i);
  assert.deepEqual(
    inputVariables.find(({ key }) => key === 'characters').validation.options,
    ['1', '2', '3'],
  );
});
