import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const { groups } = read('presets/catalog.json');
const events = [
  'valentines', 'birthday', 'anniversary', 'wedding', 'new-baby', 'pet-memorial',
  'retirement', 'mothers-day', 'fathers-day', 'easter', 'hanukkah', 'diwali',
  'eid-al-fitr', 'eid-al-adha', 'thanksgiving-ca', 'thanksgiving',
];
const extra = {
  hanukkah: ['he'], diwali: ['hi', 'ta'], 'eid-al-fitr': ['ar'], 'eid-al-adha': ['ar'],
  'thanksgiving-ca': ['en-CA', 'fr-CA'], thanksgiving: ['en-US', 'es-US'],
};

function preset(group, key) {
  assert.ok(groups[group].includes(key), key);
  const item = read(`presets/${group}/${key}/preset.json`);
  assert.equal(item.key, key);
  assert.ok(item.prompt.trim());
  return item;
}

const seasonal = groups.seasonal.map(key => preset('seasonal', key));
const story = key => preset('story-film', key).values;
for (const event of events) {
  test(`${event} has dedicated photos and a silent-by-default score`, () => {
    const photos = seasonal.filter(p => p.type === 'image-edit' && p.values.event === event);
    assert.equal(photos.length, event === 'diwali' ? 8 : 6);
    for (const p of photos) {
      assert.equal(p.key, event + '-' + p.values.look);
      assert.doesNotMatch(p.prompt, /christmas|santa/i);
    }
    const music = story('story-film-music-' + event);
    assert.equal(music.event, event);
    assert.equal(music.default, 'none');
    if (music.rightsReview === 'pending') assert.deepEqual(music.tracks, []);
  });

  for (const type of ['couple', 'two-adults', 'kids']) {
    test(`${event} / ${type} resolves localized cast, artwork and audio references`, () => {
      const film = preset('seasonal', `${event}-film-${type}`);
      const v = film.values;
      assert.equal(v.event, event);
      assert.equal(v.filmType, type);
      assert.equal(v.musicKey, 'story-film-music-' + event);
      assert.equal(v.questionsKey, `story-film-questions-${event}-${type}`);
      assert.equal(story(v.scenesKey).filmType, type);
      assert.equal(story(v.scenesKey).beats.length, 6);
      story(v.styleKey);
      const set = story(v.questionsKey);
      assert.equal(set.filmType, type);
      assert.doesNotMatch(JSON.stringify([film, set]), /christmas|noël|weihnacht|navidad/i);
      const qs = new Map(set.questions.map(q => [q.key, q]));
      assert.equal(qs.size, set.questions.length);
      for (const key of ['people', 'extraPeople', 'pets', 'tradition', 'pronunciation', 'dedication']) {
        assert.ok(qs.has(key), key);
      }
      for (const { value } of qs.get('photoMode').options) {
        const shown = set.questions.filter(q => !q.when || (q.when.key === 'photoMode' && q.when.equals === value));
        assert.deepEqual(shown.filter(q => ['photos', 'descriptions'].includes(q.type)).map(q => q.key),
          [{ together: 'groupPhoto', separate: 'portraits', describe: 'descriptions' }[value]]);
      }
      for (const lang of ['en', 'fr', 'de', 'es', ...extra[event] ?? []]) {
        const rtl = ['he', 'ar'].includes(lang);
        assert.equal(v.directions[lang], rtl ? 'rtl' : 'ltr');
        for (const text of [v.title[lang], v.sample[lang]]) {
          assert.ok(text.includes(rtl ? '\u2068{{names}}\u2069' : '{{names}}'), lang);
        }
        for (const q of qs.values()) {
          for (const field of [q, ...q.options ?? []]) assert.ok(field.label[lang]?.trim(), q.key + '/' + lang);
        }
        const narrator = story(v.narratorKeys[lang]);
        assert.equal(narrator.language, lang);
        if (!narrator.voices.length) assert.equal(narrator.available, false);
      }
    });
  }
}
