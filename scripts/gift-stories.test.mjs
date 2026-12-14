import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const { groups } = read('presets/catalog.json');

function preset(group, key) {
  assert.ok(groups[group].includes(key), key);
  const item = read(`presets/${group}/${key}/preset.json`);
  assert.equal(item.key, key);
  assert.ok(item.prompt.trim());
  return item;
}

const seasonal = groups.seasonal.map(key => preset('seasonal', key));
const story = key => preset('story-film', key).values;
for (const photo of seasonal.filter(item => item.type === 'image-edit')) {
  test(`${photo.key} has a generation prompt`, () => {
    assert.ok(photo.prompt.trim());
    if (photo.values.event) assert.equal(photo.key, photo.values.event + '-' + photo.values.look);
  });
}

const films = seasonal.filter(item => item.type === 'video');
const events = new Set(films.map(film => film.values.event).filter(Boolean));
for (const event of events) {
  test(`${event} has dedicated photos and a silent-by-default score`, () => {
    const photos = seasonal.filter(p => p.type === 'image-edit' && p.values.event === event);
    assert.ok(photos.length);
    assert.deepEqual(films.filter(f => f.values.event === event).map(f => f.values.filmType).sort(),
      ['couple', 'kids', 'two-adults']);
    for (const p of photos) {
      assert.equal(p.key, event + '-' + p.values.look);
      assert.doesNotMatch(p.prompt, /christmas|santa/i);
    }
    const music = story('story-film-music-' + event);
    assert.equal(music.event, event);
    assert.equal(music.default, 'none');
    if (music.rightsReview === 'pending') assert.deepEqual(music.tracks, []);
  });
}

for (const { key, values: v } of films) {
  test(`${key} resolves localized cast, artwork and audio references`, () => {
    const { event, filmType: type } = v;
    assert.ok(key.endsWith(`-film-${type}`));
    if (event) {
      assert.equal(v.musicKey, 'story-film-music-' + event);
      assert.equal(v.questionsKey, `story-film-questions-${event}-${type}`);
    }
    assert.equal(story(v.scenesKey).filmType, type);
    assert.equal(story(v.scenesKey).beats.length, 6);
    story(v.styleKey);
    const set = story(v.questionsKey);
    assert.equal(set.filmType, type);
    const qs = new Map(set.questions.map(q => [q.key, q]));
    assert.equal(qs.size, set.questions.length);
    if (event) {
      assert.ok(qs.has('pronunciation'));
      assert.doesNotMatch(JSON.stringify([v, set]), /christmas|noël|weihnacht|navidad/i);
    }
    for (const key of ['people', 'extraPeople', 'pets', 'tradition', 'dedication']) {
      assert.ok(qs.has(key), key);
    }
    for (const { value } of qs.get('photoMode').options) {
      const shown = set.questions.filter(q => !q.when || (q.when.key === 'photoMode' && q.when.equals === value));
      assert.deepEqual(shown.filter(q => ['photos', 'descriptions'].includes(q.type)).map(q => q.key),
        [{ together: 'groupPhoto', separate: 'portraits', describe: 'descriptions' }[value]]);
    }
    for (const lang of new Set(['en', 'fr', 'de', 'es', ...Object.keys(v.title)])) {
      const rtl = ['he', 'ar'].includes(lang);
      if (event || rtl) assert.equal(v.directions[lang], rtl ? 'rtl' : 'ltr');
      for (const text of [v.title[lang], v.sample[lang]]) {
        assert.ok(text.includes(rtl ? '\u2068{{names}}\u2069' : '{{names}}'), lang);
      }
      for (const q of qs.values()) {
        for (const field of [q, ...q.options ?? []]) assert.ok(field.label[lang]?.trim(), q.key + '/' + lang);
      }
      const narrator = story(event ? v.narratorKeys[lang] : 'story-film-narrator-' + lang);
      assert.equal(narrator.language, lang);
      if (!narrator.voices.length) assert.equal(narrator.available, false);
    }
  });
}
