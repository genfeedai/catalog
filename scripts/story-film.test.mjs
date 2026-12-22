import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const { groups } = read('presets/catalog.json');
const locales = ['en', 'de', 'fr', 'es'];

function preset(group, key) {
  assert.ok(groups[group].includes(key), `Missing ${group} preset ${key}`);
  return read(`presets/${group}/${key}/preset.json`);
}

function localized(label) {
  for (const locale of locales) assert.ok(label[locale]?.trim(), `Missing ${locale} copy`);
}

for (const filmType of ['couple', 'two-adults', 'kids']) {
  test(`${filmType} resolves a complete localized questionnaire for each photo choice`, () => {
    const { values } = preset('seasonal', `christmas-film-${filmType}`);
    assert.equal(values.filmType, filmType);
    localized(values.title);
    localized(values.sample);
    assert.ok(preset('story-film', values.styleKey).prompt);
    assert.equal(preset('story-film', values.scenesKey).values.filmType, filmType);
    const set = preset('story-film', values.questionsKey).values;
    assert.equal(set.filmType, filmType);
    const questions = new Map(set.questions.map(q => [q.key, q]));
    assert.equal(questions.size, set.questions.length);
    for (const q of questions.values()) {
      localized(q.label);
      for (const option of q.options ?? []) localized(option.label);
    }
    for (const { value } of questions.get('photoMode').options) {
      const shown = set.questions.filter(q => !q.when || (q.when.key === 'photoMode' && q.when.equals === value));
      assert.ok(shown.length >= 15 && shown.length <= 20);
      assert.deepEqual(shown.filter(q => ['photos', 'descriptions'].includes(q.type)).map(q => q.key),
        [{ together: 'groupPhoto', separate: 'portraits', describe: 'descriptions' }[value]]);
    }
    if (filmType === 'kids') {
      assert.ok(!questions.has('letter'));
      assert.deepEqual(questions.get('world').options.map(o => o.value), ['dragon-castle', 'pirates', 'animal-forest', 'space']);
    } else {
      assert.equal(questions.get('letter').maxLength, 400);
      assert.equal(questions.get('letter').required, false);
    }
  });
}

test('each locale uses the speech workflow model', () => {
  const speech = read('workflows/story-film-speech/workflow.json');
  const { model } = speech.nodes.find(n => n.data.config.actionId === 'textToSpeech').data.config.parameters;
  for (const locale of locales) {
    const { values } = preset('story-film', `story-film-narrator-${locale}`);
    assert.equal(values.language, locale);
    assert.equal(values.model, model);
    // Buyers choose between these; the first is the default.
    assert.ok(values.voices.length >= 2 && values.voices.length <= 3);
    for (const field of ['id', 'slug']) {
      assert.equal(new Set(values.voices.map(voice => voice[field])).size, values.voices.length);
    }
    for (const voice of values.voices) {
      for (const field of ['id', 'slug', 'name', 'description']) assert.ok(voice[field]?.trim(), `${locale} voice needs ${field}`);
    }
  }
});

for (const key of ['story-film-script', 'story-film-widescreen', 'story-film-illustration', 'story-film-poster', 'story-radio-play', 'story-credits-song']) {
  test(`${key} binds every variable in its published prompt`, () => {
    const { nodes, edges } = read(`workflows/${key}/workflow.json`);
    const prompt = key === 'story-film-poster' ? 'story-film-illustration' : key;
    const { text } = read(`prompts/${prompt}/prompt.json`);
    const brief = nodes.find(n => n.data.config.actionId === 'promptConstructor');
    assert.equal(brief.data.config.parameters.template, text);
    const handles = edges.filter(e => e.target === brief.id).map(e => e.targetHandle);
    assert.deepEqual(new Set(handles), new Set([...text.matchAll(/{{(\w+)}}/g)].map(m => m[1])));
  });
}

test('the TV film gets a widescreen picture of every scene', () => {
  const { nodes, edges } = read('workflows/story-film-render/workflow.json');
  const widen = nodes.find(n => n.data.config.parameters?.childWorkflowId === 'story-film-widescreen');
  assert.ok(edges.some(e => e.source === 'scenes' && e.target === widen.id && e.targetHandle === 'items'));
  assert.ok(edges.some(e => e.source === widen.id && e.target === 'compose' && e.targetHandle === 'wideScenes'));
  const draw = read('workflows/story-film-widescreen/workflow.json').nodes.find(n => n.data.config.actionId === 'imageGen');
  const { width, height } = draw.data.config.parameters;
  assert.equal(width / height, 16 / 9);
});
