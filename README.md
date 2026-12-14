# Genfeed catalog

The public catalog of the data the Genfeed app builds on: presets, prompts and workflows.

| Folder | What it holds |
| --- | --- |
| `presets/` | The starting points the Genfeed app offers for generating images and video, and the free listings in the Genfeed shop |
| `prompts/` | Reusable prompts. Format in [`prompts/README.md`](prompts/README.md) |
| `workflows/` | Workflows kept as data. Format in [`workflows/README.md`](workflows/README.md) |

Skills are not kept here. They live in [genfeedai/skills](https://github.com/genfeedai/skills).

## Presets

Each preset is a folder, `presets/<group>/<key>/preset.json`, with a `cover`: the picture on its shop card, an image on `https://cdn.genfeed.ai/`. Groups:

| Group | What it holds |
| --- | --- |
| `studio` | Studio starting points: profile picture, banner, thumbnail, meme, animation, edits |
| `ad` | Video ad presets with their prompt sections |
| `cinematic` | Cinematic short presets with shot plans |
| `b2b` | B2B playbooks with reference slots and allowed models |
| `seasonal` | Event photo looks for `single-image` and occasion-specific story films |
| `story-film` | Reusable questionnaires, scene templates, illustration styles and narrator settings |

`presets/catalog.json` lists the groups and the order the app shows the presets in.

## Keys

In every folder the item's folder name is its `key`, and a key never changes: the app database and the shop identify a preset by it.

## Changes

Change the catalog by pull request, then run `node scripts/validate.mjs`. The Genfeed app pins this repository at a commit and loads the pinned copy into its database, and the shop sync reads the same files, so a merged change reaches both when the pin moves.

Licensed MIT, like [genfeedai/skills](https://github.com/genfeedai/skills).

### Gift stories

For a non-Christmas event, select `<event>-film-<filmType>` in `seasonal`.
Read its `values` for the event, localized title and sample, layout directions,
questionnaire, scene, style, music and narrator keys. Photo looks are the
`image-edit` entries with the same `values.event`. Keep the Canadian
`thanksgiving-ca` and US `thanksgiving` selections independent of language.
Pass the film prompt as the occasion and the referenced scene prompt as the
scene template. Keep pronunciation hints out of visible copy. Preserve the
bidirectional isolates around names in Hebrew and Arabic display strings.

These presets are creative drafts. The shared style covers illustrate the
medium. They are not sample outputs. Require native and cultural review of
copy, artwork, name pronunciation and rendered output before launch.
Resolve narration by exact requested locale independently of display language.
An absent key, empty voice list or `available: false` disables that selection.
Confirm configured voices with the provider before offering them. Empty score
lists mean narration alone. Never substitute a different language or Christmas
music. Add recordings only after reviewing their rights and attribution.

Run `node --test scripts/*.test.mjs` to check the film contracts.
