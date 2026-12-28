#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const topFolders = ['presets', 'prompts', 'workflows', 'scripts'];
const errors = [];
const COVER_PREFIX = 'https://cdn.genfeed.ai/';

const isFolder = (relative) => statSync(path.join(root, relative)).isDirectory();

function entries(relative) {
  if (!existsSync(path.join(root, relative))) {
    errors.push(`${relative}: folder is missing`);
    return [];
  }
  return readdirSync(path.join(root, relative));
}

const subfolders = (relative) => entries(relative).filter((name) => isFolder(`${relative}/${name}`));

function readObject(relative) {
  try {
    const value = JSON.parse(readFileSync(path.join(root, relative), 'utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    errors.push(`${relative}: must hold a JSON object`);
  } catch (error) {
    errors.push(`${relative}: is missing or is not valid JSON (${error.message})`);
  }
  return null;
}

// Checks one <folder>/<file> item: key matches the folder, fields are filled, key is used once.
function checkItem(folder, file, fields, keys) {
  const item = readObject(`${folder}/${file}`);
  if (!item) return 0;
  const name = path.basename(folder);
  if (item.key !== name) errors.push(`${folder}: key "${item.key}" must match the folder name`);
  for (const field of fields) {
    if (typeof item[field] !== 'string' || !item[field].trim()) {
      errors.push(`${folder}: ${field} must be a non-empty string`);
    }
  }
  if (keys.has(item.key)) errors.push(`${folder}: key "${item.key}" is used twice`);
  keys.add(item.key);
  return 1;
}

// The cover is the picture on the shop card. It must sit on the public CDN, unsigned.
function checkCover(folder, file = 'preset.json') {
  const cover = readObject(`${folder}/${file}`)?.cover;
  if (typeof cover !== 'string') return;
  if (file === 'preset.json') {
    const prefix = `${COVER_PREFIX}assets/cards/presets/${path.basename(folder)}`;
    if (!cover.startsWith(prefix) || !/^(?:-[1-9]\d*)?\.webp$/.test(cover.slice(prefix.length))) {
      errors.push(`${folder}: cover must be ${prefix}.webp or a numbered -N.webp revision`);
    }
    return;
  }
  let url;
  try {
    url = new URL(cover);
  } catch {
    errors.push(`${folder}: cover must be a URL`);
    return;
  }
  if (!cover.startsWith(COVER_PREFIX) || url.search || url.hash || !/\.(webp|png|jpe?g)$/.test(url.pathname)) {
    errors.push(`${folder}: cover must be an unsigned ${COVER_PREFIX} image address (.webp, .png or .jpg)`);
  }
}

function checkPresets() {
  const groups = readObject('presets/catalog.json')?.groups ?? {};
  const keys = new Set();
  let count = 0;
  for (const [group, listed] of Object.entries(groups)) {
    const folders = subfolders(`presets/${group}`);
    for (const key of listed) {
      if (!folders.includes(key)) {
        errors.push(`presets/${group}/${key}: listed in catalog.json but has no folder`);
      }
    }
    for (const folder of folders) {
      if (!listed.includes(folder)) {
        errors.push(`presets/${group}/${folder}: has a folder but is not listed in catalog.json`);
      }
      count += checkItem(`presets/${group}/${folder}`, 'preset.json', ['label', 'description', 'cover'], keys);
      checkCover(`presets/${group}/${folder}`);
    }
  }
  for (const folder of subfolders('presets')) {
    if (!folder.startsWith('.') && !Object.hasOwn(groups, folder)) {
      errors.push(`presets/${folder}: not a group listed in catalog.json`);
    }
  }
  return count;
}

// A flat folder of <key>/<file> items, with a README.md beside them.
function checkFlat(top, file, fields, extra, skip = []) {
  const keys = new Set();
  let count = 0;
  for (const name of entries(top)) {
    if (name.startsWith('.') || name === 'README.md' || skip.includes(name)) continue;
    if (!isFolder(`${top}/${name}`)) {
      errors.push(`${top}/${name}: expected a <key>/${file} folder`);
      continue;
    }
    count += checkItem(`${top}/${name}`, file, fields, keys);
    extra?.(`${top}/${name}`);
  }
  return count;
}

const MEDIA_TYPES = ['video', 'image', 'image-edit'];
const EXAMPLES_MAX = 3;
const ALT_MAX = 160;
const EXAMPLE_FIELDS = ['alt', 'aspectRatio', 'mediaType', 'posterUrl', 'sourceUrl', 'url'];
const PROMPT_FIELDS = ['key', 'label', 'description', 'text', 'cover', 'mediaType', 'examples'];

const cdnProblem = (value) => {
  try {
    const url = new URL(value);
    if (value.startsWith(COVER_PREFIX) && !url.search && !url.hash) return undefined;
  } catch {
    // Falls through to the message below.
  }
  return `must be an unsigned ${COVER_PREFIX} address`;
};

// A prompt may carry a cover, the kind of media it makes and up to three real runs of it.
// The example rules are the ones the Genfeed app applies to a preset's examples.
function checkPrompt(folder) {
  const prompt = readObject(`${folder}/prompt.json`);
  if (!prompt) return;
  const fail = (message) => errors.push(`${folder}: ${message}`);
  for (const field of Object.keys(prompt)) {
    if (!PROMPT_FIELDS.includes(field)) fail(`unknown field "${field}"`);
  }
  if ('cover' in prompt) {
    if (typeof prompt.cover === 'string') checkCover(folder, 'prompt.json');
    else fail('cover must be a URL');
  }
  if ('mediaType' in prompt && !MEDIA_TYPES.includes(prompt.mediaType)) {
    fail(`mediaType must be one of ${MEDIA_TYPES.join(', ')}`);
  }
  if (!('examples' in prompt)) return;
  if (!MEDIA_TYPES.includes(prompt.mediaType)) fail('examples need a mediaType on the prompt');
  if (!Array.isArray(prompt.examples)) return fail('examples must be an array');
  if (prompt.examples.length > EXAMPLES_MAX) return fail(`examples holds at most ${EXAMPLES_MAX} entries`);
  const expected = prompt.mediaType === 'video' ? 'video' : 'image';
  for (const [index, example] of prompt.examples.entries()) {
    const name = `examples[${index}]`;
    if (!isObject(example)) {
      fail(`${name} must be an object`);
      continue;
    }
    for (const field of Object.keys(example)) {
      if (!EXAMPLE_FIELDS.includes(field)) fail(`${name}.${field} is not a known field`);
    }
    if (example.mediaType !== expected) fail(`${name}.mediaType must be ${expected} on a prompt that makes ${prompt.mediaType}`);
    if (!isText(example.alt) || example.alt.length > ALT_MAX || example.alt.includes('\n')) {
      fail(`${name}.alt must be one line of up to ${ALT_MAX} characters`);
    }
    if (!isText(example.aspectRatio) || !/^[1-9]\d*:[1-9]\d*$/.test(example.aspectRatio)) {
      fail(`${name}.aspectRatio must look like 9:16`);
    }
    const urlProblem = cdnProblem(example.url);
    if (urlProblem) fail(`${name}.url ${urlProblem}`);
    if (expected === 'video') {
      const posterProblem = cdnProblem(example.posterUrl);
      if (posterProblem) fail(`${name}.posterUrl ${posterProblem}`);
    } else if (example.posterUrl !== undefined) fail(`${name}.posterUrl belongs to a video example`);
    if (prompt.mediaType === 'image-edit') {
      const sourceProblem = cdnProblem(example.sourceUrl);
      if (sourceProblem) fail(`${name}.sourceUrl ${sourceProblem}`);
    } else if (example.sourceUrl !== undefined) fail(`${name}.sourceUrl belongs to a photo edit example`);
  }
}

const WORKFLOW_FIELDS = new Set([
  'key', 'label', 'description', 'category', 'icon', 'version', 'changeSummary',
  'isScheduleEnabled', 'schedule', 'timezone', 'routine', 'inputVariables', 'nodes', 'edges',
]);
const NODE_TYPES = ['genfeedAction', 'reviewGate', 'workflowInput'];
const INPUT_TYPES = ['audio', 'image', 'json', 'number', 'select', 'text', 'video'];
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim().length > 0;

// The rules of workflows/workflow.schema.json, checked without a dependency.
function checkWorkflow(folder) {
  const workflow = readObject(`${folder}/workflow.json`);
  if (!workflow) return;
  const fail = (message) => errors.push(`${folder}: ${message}`);
  for (const field of Object.keys(workflow)) {
    if (!WORKFLOW_FIELDS.has(field)) fail(`unknown field "${field}"`);
  }
  for (const field of ['description', 'category']) {
    if (!isText(workflow[field])) fail(`${field} must be a non-empty string`);
  }
  for (const field of ['icon', 'schedule', 'timezone', 'changeSummary']) {
    if (field in workflow && !isText(workflow[field])) fail(`${field} must be a non-empty string`);
  }
  if ('isScheduleEnabled' in workflow && typeof workflow.isScheduleEnabled !== 'boolean') {
    fail('isScheduleEnabled must be a boolean');
  }
  if ('version' in workflow && !(Number.isInteger(workflow.version) && workflow.version >= 1)) {
    fail('version must be a positive integer');
  }
  if ('routine' in workflow && !isObject(workflow.routine)) fail('routine must be an object');

  const variables = workflow.inputVariables ?? [];
  if (!Array.isArray(variables)) fail('inputVariables must be an array');
  else {
    const variableKeys = new Set();
    for (const variable of variables) {
      if (!isObject(variable) || !isText(variable.key) || !isText(variable.label)) {
        fail('every input variable needs a key and a label');
        continue;
      }
      if (variableKeys.has(variable.key)) fail(`input variable "${variable.key}" is used twice`);
      variableKeys.add(variable.key);
      if (!INPUT_TYPES.includes(variable.type)) fail(`input variable "${variable.key}" has an unknown type`);
      if (typeof variable.required !== 'boolean') fail(`input variable "${variable.key}" needs required true or false`);
    }
  }

  if (!Array.isArray(workflow.nodes) || workflow.nodes.length === 0) {
    fail('nodes must be a non-empty array');
    return;
  }
  const nodeIds = new Set();
  for (const node of workflow.nodes) {
    if (!isObject(node) || !isText(node.id)) {
      fail('every node needs an id');
      continue;
    }
    if (nodeIds.has(node.id)) fail(`node id "${node.id}" is used twice`);
    nodeIds.add(node.id);
    if (!NODE_TYPES.includes(node.type)) fail(`node "${node.id}" has an unknown type "${node.type}"`);
    if (!isObject(node.position) || typeof node.position.x !== 'number' || typeof node.position.y !== 'number') {
      fail(`node "${node.id}" needs a position with numeric x and y`);
    }
    if (!isObject(node.data) || !isText(node.data.label) || !isObject(node.data.config)) {
      fail(`node "${node.id}" needs data with a label and a config object`);
    } else if (node.type === 'genfeedAction' && !isText(node.data.config.actionId)) {
      fail(`node "${node.id}" is an action and needs config.actionId`);
    } else {
      // A short key like "veo-3.1" matches no model row, so the app's retired-model check skips it.
      const model = node.data.config.parameters?.model ?? node.data.config.model;
      if (model !== undefined && (!isText(model) || !model.includes('/'))) {
        fail(`node "${node.id}" model "${model}" must be a full model key such as owner/name`);
      }
    }
  }
  const edges = workflow.edges ?? [];
  if (!Array.isArray(edges)) fail('edges must be an array');
  else {
    const edgeIds = new Set();
    for (const edge of edges) {
      if (!isObject(edge) || !isText(edge.id) || !isText(edge.source) || !isText(edge.target)) {
        fail('every edge needs an id, a source and a target');
        continue;
      }
      if (edgeIds.has(edge.id)) fail(`edge id "${edge.id}" is used twice`);
      edgeIds.add(edge.id);
      for (const end of [edge.source, edge.target]) {
        if (!nodeIds.has(end)) fail(`edge "${edge.id}" points at the missing node "${end}"`);
      }
      // The app refuses an input an action does not declare, after the clips before it are paid for.
      const target = workflow.nodes.find((node) => node?.id === edge.target);
      const source = workflow.nodes.find((node) => node?.id === edge.source);
      const action = target?.data?.config?.actionId;
      if (action === 'videoStitch' && edge.targetHandle !== 'videos') {
        fail(`edge "${edge.id}" must use the target handle "videos"; a stitch node takes its clips in edge order`);
      }
      // "avoid" and "hooks" are lists in the prompt constructor, so a text input needs another name.
      if (action === 'promptConstructor' && source?.type === 'workflowInput' && ['avoid', 'hooks'].includes(edge.targetHandle)) {
        fail(`edge "${edge.id}" sends text to "${edge.targetHandle}", which the prompt constructor takes as a list`);
      }
    }
  }
}

const counts = {
  presets: checkPresets(),
  prompts: checkFlat('prompts', 'prompt.json', ['label', 'description', 'text'], checkPrompt),
  workflows: checkFlat('workflows', 'workflow.json', ['label'], checkWorkflow, ['workflow.schema.json']),
};

for (const entry of readdirSync(root)) {
  if (isFolder(entry) && !entry.startsWith('.') && !topFolders.includes(entry)) {
    errors.push(`${entry}: not a catalog folder (expected ${topFolders.join(', ')})`);
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
for (const [folder, count] of Object.entries(counts)) {
  console.log(`${folder}: ${count} valid`);
}
