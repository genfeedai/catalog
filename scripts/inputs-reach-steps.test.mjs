import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const WORKFLOWS = new URL('../workflows/', import.meta.url);

for (const { name: key } of readdirSync(WORKFLOWS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const workflow = JSON.parse(readFileSync(new URL(`${key}/workflow.json`, WORKFLOWS), 'utf8'));
  const { edges = [], inputVariables = [], nodes } = workflow;

  test(`${key}: every input the customer fills in reaches a step`, () => {
    const isUsed = (name) =>
      nodes.some(
        (node) =>
          node.data.inputVariableKeys?.includes(name) ||
          JSON.stringify(node.data.config).includes(`\${${name}}`) ||
          (node.type === 'workflowInput' &&
            (node.data.config.inputName ?? node.id) === name &&
            edges.some((edge) => edge.source === node.id)),
      );
    assert.deepEqual(inputVariables.map((variable) => variable.key).filter((name) => !isUsed(name)), []);
  });

  test(`${key}: every output is fed by a step`, () => {
    const isOutput = (node) => node.data.config?.actionId === 'workflow.collect-output';
    assert.deepEqual(
      nodes.filter((node) => isOutput(node) && !edges.some((edge) => edge.target === node.id)).map((node) => node.id),
      [],
    );
  });
}

const load = (key) => JSON.parse(readFileSync(new URL(`${key}/workflow.json`, WORKFLOWS), 'utf8'));
const step = (key, id) => load(key).nodes.find((node) => node.id === id).data;

test('the scheduled image, video and Instagram prompts come from the customer', () => {
  for (const [key, id] of [
    ['daily-image-generation', 'generate-image'],
    ['scheduled-video-creation', 'generate-video'],
    ['instagram-remix-review', 'generate-instagram-remix'],
  ]) {
    assert.equal(step(key, id).config.parameters.prompt, undefined);
    assert.deepEqual(step(key, id).inputVariableKeys, ['prompt']);
  }
});

test('every image and video step names its model', () => {
  for (const { name: key } of readdirSync(WORKFLOWS, { withFileTypes: true }).filter((entry) => entry.isDirectory()))
    for (const node of load(key).nodes)
      if (['imageGen', 'videoGen', 'motionControl'].includes(node.data.config?.actionId))
        assert.ok(node.data.config.parameters.model, `${key}: ${node.id}`);
});

test('a finished image or video reaches its output by the name the step gives it', () => {
  for (const { name: key } of readdirSync(WORKFLOWS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const { edges = [], nodes } = load(key);
    for (const edge of edges) {
      const { actionId } = nodes.find((node) => node.id === edge.source).data.config ?? {};
      if (actionId === 'imageGen') assert.notEqual(edge.sourceHandle, 'image', `${key}: ${edge.id}`);
      if (actionId === 'videoGen') assert.notEqual(edge.sourceHandle, 'video', `${key}: ${edge.id}`);
    }
  }
});

test('an optional input left out of a run leaves no placeholder in a prompt', () => {
  for (const { name: key } of readdirSync(WORKFLOWS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const { edges = [], inputVariables = [], nodes } = load(key);
    for (const { source, target, targetHandle } of edges) {
      const name = nodes.find((node) => node.id === source).data.config?.inputName;
      const input = inputVariables.find((variable) => variable.key === name);
      const template = nodes.find((node) => node.id === target).data.config?.parameters?.template;
      if (!input || input.required || !template?.includes(`{{${targetHandle}}}`)) continue;
      assert.notEqual(input.defaultValue ?? undefined, undefined, `${key}: ${name}`);
    }
  }
});

test('every value a step takes from the run is an input of the workflow', () => {
  for (const { name: key } of readdirSync(WORKFLOWS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const { inputVariables = [], nodes } = load(key);
    const declared = new Set(inputVariables.map((variable) => variable.key));
    for (const { data, id } of nodes)
      for (const name of [
        ...(data.inputVariableKeys ?? []),
        ...[...JSON.stringify(data.config ?? {}).matchAll(/\$\{([^}]+)\}/g)].map(([, match]) => match),
      ])
        assert.ok(declared.has(name), `${key}: ${id} takes ${name}`);
  }
});
