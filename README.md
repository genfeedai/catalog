# Genfeed catalog

The public catalog of the data the Genfeed app builds on: presets, prompts and workflows.

| Folder | What it holds |
| --- | --- |
| `presets/` | The starting points the Genfeed app offers for generating images and video, and the free listings in the Genfeed shop |
| `prompts/` | Reusable prompts. Format in [`prompts/README.md`](prompts/README.md) |
| `workflows/` | Workflows kept as data. Format in [`workflows/README.md`](workflows/README.md) |

Skills are not kept here. They live in [genfeedai/skills](https://github.com/genfeedai/skills).

## Presets

Each preset lives in `presets/<group>/<key>/preset.json`. Its required shop card
`cover` must be `https://cdn.genfeed.ai/assets/cards/presets/<key>.webp`.
Numbered revisions such as `<key>-3.webp` are also accepted. Use only artwork
for that preset.

| Group | What it holds |
| --- | --- |
| `studio` | Studio starting points: profile picture, banner, thumbnail, meme, animation, edits |
| `ad` | Video ad presets with their prompt sections |
| `cinematic` | Cinematic short presets with shot plans |
| `b2b` | B2B playbooks with reference slots and allowed models |
| `seasonal` | Event photo looks for `single-image` and occasion-specific story films |
| `story-film` | Reusable questionnaires, scene templates, illustration styles and narrator settings |

`presets/catalog.json` lists the groups and the order the app shows the presets in.

### Editor settings

Three editors offer shortcuts that fill an editable form. Their defaults live
with the editor because they depend on its controls and limits.

- Storyboard fills the brief, aspect ratio, shot count and runtime budget.
- Clipper sets the cut mode, maximum clip count and score threshold. The creator supplies the recording.
- Motion fills the animation prompt, frame count and canvas dimensions within the renderer limits.

These shortcuts have local IDs and translated labels. They have no standalone
generation or shop listing. MCP lists the preset rows available to the caller
and uses the same rows for lookup. An editor shortcut ID alone cannot resolve
a preset.

## Keys

In every folder the item's folder name is its `key`, and a key never changes: the app database and the shop identify a preset by it.

## Changes

Run `node scripts/validate.mjs` and `node --test scripts/*.test.mjs` before opening a pull request. The Genfeed app pins this repository at a commit and loads the pinned copy into its database, and the shop sync reads the same files, so a merged change reaches both when the pin moves.

Licensed MIT, like [genfeedai/skills](https://github.com/genfeedai/skills).
