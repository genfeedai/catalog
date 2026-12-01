# Prompts

Reusable prompts, one folder each: `prompts/<key>/prompt.json`. This folder may be empty.

| Field | Rule |
| --- | --- |
| `key` | Equals the folder name. It never changes. |
| `label` | Non-empty string. It becomes the title and the address of the shop listing, so keep it unlike any preset's label. |
| `description` | Non-empty string |
| `text` | Non-empty string: the prompt itself. `{{name}}` marks a value the person fills in. |
| `cover` | Optional. The picture on the shop card: an unsigned `https://cdn.genfeed.ai/` image address (.webp, .png or .jpg). |
| `mediaType` | Optional. What the prompt makes: `video`, `image` or `image-edit`. The shop names it on the card. |
| `examples` | Optional. Real runs of the prompt, shown on its shop page. Each has `url` (an unsigned `https://cdn.genfeed.ai/` address), `alt` (one line saying what it shows), `aspectRatio` (like `9:16`) and `mediaType` (`image` or `video`). A video also needs `posterUrl`, the still that stands in for it. |

Run `node scripts/validate.mjs` from the repository root before you open a pull request.
