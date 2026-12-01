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
const EXAMPLE_MEDIA_TYPES = ['image', 'video'];
const PROMPT_FIELDS = new Set(['key', 'label', 'description', 'text', 'cover', 'mediaType', 'examples']);

function isCdnAddress(value, folder, name) {
  try {
    const url = new URL(value);
    if (value.startsWith(COVER_PREFIX) && !url.search && !url.hash && /\.(webp|png|jpe?g|mp4|webm)$/.test(url.pathname)) return true;
  } catch {
    // Falls through to the error below.
  }
  errors.push(`${folder}: ${name} must be an unsigned ${COVER_PREFIX} address (.webp, .png, .jpg, .mp4 or .webm)`);
  return false;
}

// A prompt may carry a cover, the kind of media it makes and real example runs of it.
function checkPrompt(folder) {
  const prompt = readObject(`${folder}/prompt.json`);
  if (!prompt) return;
  for (const field of Object.keys(prompt)) {
    if (!PROMPT_FIELDS.has(field)) errors.push(`${folder}: unknown field "${field}"`);
  }
  if ('cover' in prompt) {
    if (typeof prompt.cover === 'string') checkCover(folder, 'prompt.json');
    else errors.push(`${folder}: cover must be a URL`);
  }
  if ('mediaType' in prompt && !MEDIA_TYPES.includes(prompt.mediaType)) {
    errors.push(`${folder}: mediaType must be one of ${MEDIA_TYPES.join(', ')}`);
  }
  if (!('examples' in prompt)) return;
  if (!Array.isArray(prompt.examples)) {
    errors.push(`${folder}: examples must be an array`);
    return;
  }
  for (const [index, example] of prompt.examples.entries()) {
    const name = `examples[${index}]`;
    if (!isObject(example)) {
      errors.push(`${folder}: ${name} must be an object`);
      continue;
    }
    for (const field of ['url', 'alt', 'aspectRatio']) {
      if (!isText(example[field])) errors.push(`${folder}: ${name}.${field} must be a non-empty string`);
    }
    if (isText(example.url)) isCdnAddress(example.url, folder, `${name}.url`);
    if (isText(example.aspectRatio) && !/^[1-9]\d*:[1-9]\d*$/.test(example.aspectRatio)) {
      errors.push(`${folder}: ${name}.aspectRatio must look like 9:16`);
    }
    if (!EXAMPLE_MEDIA_TYPES.includes(example.mediaType)) {
      errors.push(`${folder}: ${name}.mediaType must be image or video`);
    }
    if (example.mediaType === 'video') {
      if (isText(example.posterUrl)) isCdnAddress(example.posterUrl, folder, `${name}.posterUrl`);
      else errors.push(`${folder}: ${name} is a video and needs a posterUrl`);
    }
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
