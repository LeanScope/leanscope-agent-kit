# Theme and Config — reference

Verified 2026-12-24 against agent server 0.216. Write rules: `../../model-a-choreo/reference/write-rules.md`.

## Which one?

| | ⚙️ Config | 🎨 Theme |
| --- | --- | --- |
| Changes | **the flow**: whether a session starts by itself, waits for Continue, keeps its session | **the look and feel only**: colours, fonts, speech speed, the Continue key, the page an app opens at |
| Type | `8bf480b7-3eb1-490f-82e9-e41d8ceaf08d` | `326174a1-fb9e-4241-8d4a-f9bac7710279` |
| Default resource | the repository's Config with `customId: default` | the repository's **Default Theme** (`customId: default`), which holds every variable's value |
| Attached to | scenario, one step, or an app | scenario, one step, or an app |

Both are attached with a relationship `owner --REFERENCES--> resource`. Overrides on that attaching
edge change values for this one use; they address parameters by `_guid`, never by key.

### Nothing there yet

A new repository has neither. Look by `customId: default` first: a repository's own default may have
another guid, and then that one counts. Really none → take the catalog's, as in
`../../model-a-choreo/reference/data-model.md`, *A type is missing* (preview, ask, distribute); the
type comes along:

| Resource | Guid |
| --- | --- |
| Default Theme | `f79d558c-d89f-4412-a14d-149b53d1f577` |
| Default Config | `a3c615b2-4b39-43c8-8606-3237bb8f5604` |

Your own theme then derives from the distributed Default Theme with `REFERENCES`; don't edit the
Default Theme itself.

## Config

Attach an existing Config (or create `config --IS--> 8bf480b7-…`) to the scenario — or to one step to
change only that step, or to the app resource for every choreo of an app — and override, as strings
`"true"` / `"false"`:

| Parameter | Guid | Default |
| --- | --- | --- |
| `autoStart` | `0927c644-bdf7-4c79-b7ae-1a362fdbc100` | decided by whoever starts the session |
| `autoTransition` | `9b982c82-8edc-44c1-a6f2-0dc4b8c4262f` | `true`; `false` holds the moves the engine makes on its own (a step that asks nothing, an all-AI panel step) until Continue — not the move right after a submit or a pick |
| `sendInnerState` | `0a12d823-908c-461e-b7ab-90d9ff2e0031` | `true` |
| `keepSession` | `2788f44a-70df-4414-afc8-b10514e1f2ce` | `false` |

Don't set `keepInputs` (`986e2339-f1b3-4530-a868-601d78fe783a`): it is no longer read and only
logged as a leftover. Remembering is attaching a 🍱 Inventory and declaring its slots.

A choreo an app only lets **speak** (the app calls it to say something, nobody answers it): a Config
with `autoTransition = "false"`, an attached 💬 Language Model, and the app starts it with
`autoStart: false`.

## Theme

```
Theme type 326174a1-…              declares and documents every variable (its values are docs)
   ↑ IS                            
Default Theme (customId default)    holds every value
   ↑ REFERENCES  (the parent is an instance, so REFERENCES — not IS)
my theme  --IS--> Theme type        its deltas: overrides on its own IS edge
   ↑ REFERENCES  (attachment)
scenario / step / app               per-use deltas: overrides on this edge
```

- **Variables are the Theme type's parameters**: `key` = the CSS variable (`--voice-speed`,
  `--continue-key`, `--uiBaseUrl`, …), `_guid` = what overrides address. Read them from the Theme
  type in the repository (`uxmData(guidFilter: ["326174a1-fb9e-4241-8d4a-f9bac7710279"])
  { resources { parameters { _guid key value } } }`). The type's `value` is documentation, never
  the value used.
- **Values resolve, later wins**: the theme's ancestors (root first) → the theme's own `IS` binding →
  the owner's attaching edge.
- **A theme's identity is its `customId`**, never a parameter.
- **Per step**: a theme attached to a step **replaces** the current one when the step is entered;
  an unthemed step keeps the current one (scenario A → themed B → unthemed → themed C wears
  A, B, B, C). The browser follows without a reload, through `theme` events. Never put `theme=` on
  a URL.
- **In an app**, the app's theme is the theme of every choreo and step that has none of its own.
  Leave a hub app's choreos without a theme, so the app is the one place.

### `uiBaseUrl` — the page

The page a session opens at is the `--uiBaseUrl` (`007cf18d-0ddd-42dc-8f6a-b9fbef5c9457`) of its
theme. In an app session, first match wins: the running choreo's or step's own theme (if it states a
usable URL) → the app's theme → the agent server's own UI. A theme with an empty value or `none`
restyles the session but keeps the app's page.

- It is used **verbatim**: the app's full address, with any sub-path and the trailing slash.
- **Never leave a `localhost` value on a theme edge in a shared repository**: everyone who launches
  from LeanScope classic is sent to their own machine. Read it back and reset it before handing over.
- `theme` events while a session runs carry no `uiBaseUrl`: a step-level theme restyles, it does not
  move the page.

### Background image

A scenario's cover image (its `imagePath`) becomes a full-viewport backdrop when the active theme
sets `--scenario-backdrop-display` to `block` (the game theme does; Default doesn't). The image
belongs to the scenario, not to the theme.
