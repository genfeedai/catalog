# Workflows

Workflows kept as data, one folder each: `workflows/<key>/workflow.json`. The format is [`workflow.schema.json`](workflow.schema.json); `node scripts/validate.mjs` enforces the same rules.

| Field | Rule |
| --- | --- |
| `key` | Equals the folder name. It never changes. |
| `label`, `description`, `category` | Non-empty strings |
| `icon` | Optional icon name |
| `inputVariables` | Optional. Each has a `key`, a `label`, a `type` (`text`, `number`, `select`, `image`, `video`, `audio` or `json`) and `required`; optional `description`, `defaultValue`, `validation` |
| `nodes` | At least one. Each has a unique `id`, a `type` (`workflowInput`, `genfeedAction` or `reviewGate`), a numeric `position` and `data` with a `label` and a `config` object. An action node names its `config.actionId` |
| `config.variationIndex` | Optional on a node. Marks the node as one variation branch: one-based, consecutive across the workflow, shared by every node of the same branch. A run takes a `variations` input from 1 to the number of branches (all by default); the branches above the count are skipped and not billed |
| `edges` | Optional. Each has a unique `id` and a `source` and `target` that are node ids; optional `sourceHandle` and `targetHandle` |
| `schedule`, `timezone`, `isScheduleEnabled` | Optional cron schedule (UTC unless `timezone` says otherwise) |
| `routine`, `version`, `changeSummary` | Optional metadata the app shows with the workflow |

Values are final: a model name or a prompt is written out, not looked up in code. A model is its full key (`owner/name`, as in the model list); a short key such as `veo-3.1` matches no model row and skips the retired-model check, so the validator refuses it.

The Genfeed app pins this folder at a commit and loads the pinned copy. If a pinned workflow names a node type or an action the running app does not know, the app refuses that workflow and keeps the version it already has.

Code-owned system workflows (agent turns, Clipper, publishing, maintenance, the scheduled platform automations) are not catalog items and do not belong here.

## Story films

Choose an occasion preset such as `christmas-film-kids`. Its `values` link the questionnaire, scene template and illustration style. Resolve title and sample text in the chosen language and replace `{{names}}` with the display names. Show the sample before offering the book. When the film type changes, switch questionnaires. Ask only questions whose `when` condition matches, and discard hidden answers. The three photo modes accept a group photo, individual portraits or descriptions alone.

- Pass a single authorized cast reference in `art.referenceImage` when available. Combine separate portraits into one cast sheet first. After the poster is drawn, pass the poster art as the reference of every scene, so the film shows the characters the buyer has already seen. Otherwise omit the field. Reuse the same cast description and style prompt for the poster and every scene. Set the poster's top-level `brandId` to the same house brand as `art.brandId`. Only paid orders may request a printable poster.
- Pass story details alone in `answersJson`. Exclude contact details, uploads, letter and payment data. Use the scene preset prompt as `sceneTemplate` and the occasion prompt as `occasion`. Validate the returned `scriptJson` before generating media. Require 12, 16 or 24 scenes, each with a motion prompt.
- Send that same JSON text and its parsed `scenes` to `story-film-scenes`. The review gate holds the script in `caption` and indexed drawing results in `media`. Match each `result.imageUrl` to its scene by index. Apply approved changes before deriving the render inputs.
- The pictures are the storyboard, never the film. `story-film-render` films every approved scene as its own seven-second shot and joins the shots; a film holds no still.
- Pass all approved scenes and the ordered spoken lines. Append a purchased adult letter as one final line, up to 400 characters. Add an approved voice ID and house brand ID to the locale narrator preset values. Supply a licensed music URL. The composer plays the shots in scene order and lays the measured recordings over them.
- Run only purchased add-ons. The book uses illustrated scenes. The children's radio play and closing song use the approved script. Pass the finished song URL to the film render for the credits.
- A film has one format: `aspectRatio` is `9:16` for phones or `16:9` for TV. Draw the scenes in that shape (`width` and `height` in `art`), so each picture opens its shot at full size and nothing is cropped. To film the same story in the other format, run `story-film-render` again with the same scenes and the other `aspectRatio`. A video model takes the shape of a first frame, so an app must pass the pictures as references for that second film.
- The video model is set on the `animate` node of `story-film-motion`. To try the workflow cheaply, set it to `prunaai/p-video` and pass two or three scenes.

Register `story-film-illustration`, `story-film-motion` and `story-film-speech` as child workflows from the same pin. Keep the written-out templates in sync with their prompt files. Run `node --test scripts/story-film.test.mjs` to check the catalog links, questionnaire paths and prompt bindings.

## Micro-dramas

`micro-drama-season` turns one premise into six vertical episodes of 45 seconds. Each episode is one variation, so a run with `variations: 1` makes episode 1 as a pilot and a run without it makes the whole season. The workflow has no review gate: it runs from premise to captioned episodes without stopping.

- One season plan feeds every episode. The cast and location sections are copied from it word for word into the prompts, and one cast sheet and one location sheet are the references of every first frame.
- Each episode is three clips of 15 seconds joined with hard cuts. The video model generates the dialogue, so a clip starts from its own 9:16 first frame. Voices are kept alike by description only. Listen across the cuts before publishing.
- A new run writes a new plan. To continue a story, pass the earlier cast sheet as `castReference` and describe the same characters in `cast`.

Keep every node of an episode labelled with that episode's `variationIndex`, and keep the output node last. Run `node --test scripts/micro-drama.test.mjs` after a change.

## UGC ads

`ugc-product-demo` films a new ad. `ugc-hook-test` tests openings on a finished one. `ugc-talking-video` is one 15 second take of a person saying a pitch, without a product shot or captions.

- `productImage` is optional in both, and is image 2 of the start frame when it is given. Prefer it to `productLook`: a label described in words comes out wrong.
- A spoken line fits at most 3 words per second, so a 5 second shot holds up to 15 words.
- Every clip prompt bans background music. Music in one shot breaks at the cut to the next.
- `ugc-hook-test` changes one thing. It cuts the first `hookSeconds` off the ad, films up to five new hooks from the ad's own first frame, and joins each to the same remainder. Each hook is one variation. Keep the settings of the five branches equal, or the test no longer compares hooks.
- `ugc-talking-video` draws an opening frame before the clip, because a single wired image is the first frame of the video. Wire the person's photo straight to the clip and the setup is ignored.
- Voices are matched by description only. Listen across the cut before publishing.

Run `node --test scripts/ugc-ads.test.mjs` after a change.

## Character orbit blockouts

`blockout-character-orbit` draws a gray-box guide video and has the video model follow it. Every angle shares one pivot, the middle of the characters, and the camera goes round once in one direction.

- The blockout's `duration`, `width` and `height` must match the `videoGen` step, so the guide covers the whole clip.
- `videoGen` runs Seedance 2.0 Mini on fal, the cheapest Seedance there that takes a guide video. fal bills the guide's seconds as well as the clip's. Its prompt calls the references `@Video1` and `@Image1`.
- The figures walk in from the right, step round after the camera as one group and walk out at the end. They never swap sides in the picture: video models lose track of who is who when they do. The prompt describes the same action, so change both together.
- The figures are red, blue and yellow from left to right once they have walked in. The prompt matches them to the people in the picture by that order. Do not name the colors in it: a color with no figure ends up on someone's clothes.
- The review gate holds the blockout in `media` and the scene text in `caption`. The paid step reads both from the gate, never from before it.

Run `node --test scripts/blockout-character-orbit.test.mjs` after a change.

## Product label videos

`product-label-video` animates a still of a product and keeps its label sharp. Video models smear and rewrite printed text, so the label is not generated: the still carries a marker where the label goes, and after the clip is made the label artwork is painted over the tracked marker in every frame.

- Give the marker and the label as flat images with the same proportions. The marker is the pattern printed on the product in the still; it needs enough texture to track.
- `shape` is `can` for cans, bottles and other cylinders and `box` for a flat face. The compositor follows the product's own surface, so the motion prompt keeps the camera locked and the product rigid. A turn of about a quarter is what has been tested.
- The step fails the run when it cannot find the marker or the product on the first frame. A box face that turns edge-on later in the clip carries no label until it turns back.

Keep the clip's video feeding the composite and the composite feeding the output. Run `node --test scripts/product-label-video.test.mjs` after a change.

## Character sheet to activity video

`character-sheet-activity-video` turns one photo into a 15 second video of that person doing an activity.

- The video starts from an opening frame, never from the sheet. A single wired image is the first frame of the clip, so a sheet there would open the video on its grid.
- Both pictures pass a review gate, and each paid step reads its picture from the gate, never from before it.
- The outfit replaces the clothes in the photo. Its default is training clothes, to match the default workout. Change the two together.
- The activity steps come from the input. Keep them simple: three to five fit in 15 seconds.

Run `node --test scripts/character-sheet-activity-video.test.mjs` after a change.
