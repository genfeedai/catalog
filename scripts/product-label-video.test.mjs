import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { nodes, edges, inputVariables } = JSON.parse(
  readFileSync(new URL('../workflows/product-label-video/workflow.json', import.meta.url), 'utf8'),
);
const byId = new Map(nodes.map((node) => [node.id, node]));
const action = (node) => node.data.config.actionId;
const only = (actionId) => {
  const found = nodes.filter((node) => action(node) === actionId);
  assert.equal(found.length, 1, actionId);
  return found[0];
};
const into = (id) =>
  Object.fromEntries(edges.filter((edge) => edge.target === id).map((edge) => [edge.targetHandle, edge]));
const inputOf = (edge) => byId.get(edge.source).data.config.inputName;

test('the clip is animated from the product still and the motion prompt', () => {
  const clip = only('videoGen');
  const wired = into(clip.id);
  assert.equal(inputOf(wired.image), 'productImage');
  assert.equal(inputOf(wired.prompt), 'motionPrompt');
  // The model whose clips were tested with this compositor: rigid product, locked camera.
  assert.equal(clip.data.config.parameters.model, 'wan-video/wan-2.2-i2v-fast');
});

test('the label artwork is painted over the marker in the generated clip', () => {
  const clip = only('videoGen');
  const composite = only('effect-label-composite');
  const wired = into(composite.id);
  assert.deepEqual([wired.video.source, wired.video.sourceHandle], [clip.id, 'videoUrl']);
  assert.equal(inputOf(wired.label), 'labelImage');
  assert.equal(inputOf(wired.marker), 'markerImage');
  assert.equal(inputOf(wired.shape), 'shape');
});

test('the run ends on the composited video, not the raw clip', () => {
  const composite = only('effect-label-composite');
  const output = only('workflow.collect-output');
  assert.deepEqual(
    [into(output.id).video.source, into(output.id).video.sourceHandle],
    [composite.id, 'videoUrl'],
  );
});

test('the shape choice offers exactly the shapes the compositor tracks', () => {
  const shape = inputVariables.find((input) => input.key === 'shape');
  assert.deepEqual(shape.validation.options, ['can', 'box']);
  assert.ok(shape.validation.options.includes(shape.defaultValue));
});
