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
