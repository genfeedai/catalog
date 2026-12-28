import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { nodes, edges, inputVariables } = JSON.parse(
  readFileSync(new URL('../workflows/micro-drama-season/workflow.json', import.meta.url), 'utf8'),
);
const byId = new Map(nodes.map((node) => [node.id, node]));
const episodeOf = (node) => node.data.config.variationIndex;
const action = (node) => node.data.config.actionId;
const into = (id) => edges.filter((edge) => edge.target === id);
const episodes = [1, 2, 3, 4, 5, 6];

test('the season is six episodes of 45 seconds that end on their output', () => {
  assert.deepEqual([...new Set(nodes.map(episodeOf).filter(Boolean))], episodes);
  for (const episode of episodes) {
    const branch = nodes.filter((node) => episodeOf(node) === episode);
    const clips = branch.filter((node) => action(node) === 'videoGen');
    assert.equal(clips.reduce((sum, clip) => sum + clip.data.config.parameters.duration, 0), 45);
    assert.equal(action(branch.at(-1)), 'workflow.collect-output');
    const stitch = branch.find((node) => action(node) === 'videoStitch');
    assert.deepEqual(
      into(stitch.id).map((edge) => [edge.targetHandle, edge.source]),
      clips.map((clip) => ['videos', clip.id]),
    );
  }
});

test('no episode depends on another, so any number of them can run', () => {
  for (const { id, source, target } of edges) {
    const from = episodeOf(byId.get(source));
    if (from) assert.equal(from, episodeOf(byId.get(target)), id);
  }
});

test('every first frame uses the same cast and location sheets', () => {
  for (const clip of nodes.filter((node) => action(node) === 'videoGen')) {
    const frame = into(clip.id).find((edge) => edge.targetHandle === 'image').source;
    const sheets = into(frame).filter((edge) => edge.targetHandle === 'references');
    // The prompt calls them image 1 and image 2. One edge alone would reach the action as a string, not a list.
    assert.deepEqual(sheets.map((edge) => edge.source), ['cast-sheet', 'location-sheet']);
    const { width, height } = byId.get(frame).data.config.parameters;
    assert.equal(width / height, 9 / 16);
  }
});

test('every placeholder in a prompt is wired, and optional text has a default', () => {
  for (const node of nodes.filter((item) => action(item) === 'promptConstructor')) {
    const names = [...node.data.config.parameters.template.matchAll(/{{(\w+)}}/g)].map((match) => match[1]);
    assert.deepEqual(
      [...new Set(names)].sort(),
      into(node.id).map((edge) => edge.targetHandle).sort(),
      node.id,
    );
  }
  for (const input of inputVariables) {
    if (!input.required && input.type === 'text') assert.ok(input.defaultValue, input.key);
  }
});

test('a shot prompt describes only the characters in that shot', () => {
  const castReaders = edges.filter((edge) => edge.source === 'cast-text').map((edge) => edge.target);
  const extracts = nodes.filter((node) => /-shot-\d-extract$/.test(node.id)).map((node) => node.id);
  assert.equal(extracts.length, 18);
  // The whole cast in a clip prompt made a character walk into a shot they are not in.
  assert.deepEqual(castReaders.sort(), ['prompt-cast-sheet', ...extracts].sort());
  for (const id of extracts) {
    assert.match(byId.get(id).data.config.parameters.template, /only the characters who are on screen in SHOT \d/);
  }
});

test('every shot is filmed from lines that a first-time viewer can follow', () => {
  const sourcesInto = (id) => Object.fromEntries(into(id).map((edge) => [edge.targetHandle, edge.source]));
  for (const episode of episodes.map((number) => `episode-${number}`)) {
    for (const shot of [1, 2, 3]) {
      assert.equal(sourcesInto(`${episode}-shot-${shot}-extract`).script, `${episode}-clear-script`);
    }
    // The viewer reads the script alone. With the season plan it would know the backstory and pass lines like
    // "Clara never touched bleach", which meant nothing to a viewer of the pilot.
    assert.deepEqual(sourcesInto(`${episode}-viewer-prompt`), { script: `${episode}-script` });
    // The rewrite needs the plan: without it there is no way to say who Clara is.
    assert.deepEqual(sourcesInto(`${episode}-clear-prompt`), {
      language: 'input-language',
      notes: `${episode}-viewer-notes`,
      script: `${episode}-script`,
      season: 'season',
    });
  }
});
