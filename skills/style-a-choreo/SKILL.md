---
name: style-a-choreo
description: Use when the user wants to change how a LeanScope choreo looks or paces — its theme, colours, speech speed, Continue key, background image, a different look for one step, the page an app opens at — or its start and transition behaviour (Config: autoStart, autoTransition). Derives themes from the Default Theme instead of copying them. Writes through `leanscope-graphql`.
---

# Style a choreo

A choreo's **look** is a 🎨 Theme, its **pace** a ⚙️ Config. Both are resources in the user's
LeanScope repository, attached to the scenario, a step or an app. Read
`reference/theme-and-config.md` first — it has the guids, the inheritance chain and the rules for
`uiBaseUrl` — and `../model-a-choreo/reference/write-rules.md` (mandatory) and `deprecated.md` next
to it.

## Before you start

0. **Connected first.** Use the project's LeanScope server: the one its `AGENTS.md` names under
   `## LeanScope` (`leanscope-<repositoryPathName>-<repositoryId>`), otherwise one that a file in the
   project folder registers. Any other running LeanScope server, or a connector from the user's
   account (`mcp__claude_ai_…`), may open another repository: don't call it unless that note names it
   or the user picks it; follow `leanscope-quickstart`. Call `get_credential_permissions` once:
   `repositoryIds` → go on; tools missing or token rejected → `leanscope-quickstart`; another
   repository than expected → report a repository/token mismatch and stop.
1. **Config or Theme?** Flow (does it start by itself, wait for Continue) → Config. Anything the user
   sees or hears (colours, speech speed, Continue key, the page) → Theme. Ask if unsure.
2. **Read what is there** (pass `repositoryId` to every `leanscope-graphql` tool unless the server is
   bound to a repository): the Theme type and its parameters, the Default Theme, the repository's
   other themes and Configs, and every theme or Config edge on the choreo, its steps and its app.
   Reuse a theme that already fits. The Theme or Config type, the Default Theme or a default Config
   is missing? Take it from the catalog (`reference/theme-and-config.md`, *Nothing there yet*).

## Derive a theme (the usual case)

Never copy the Default Theme: derive from it, so it carries only its deltas.

1. A resource `T` (`line` = its name, `customId` = a lowercase name; written under the input key
   `equipments`, write rule 12).
2. `T --IS--> 326174a1-fb9e-4241-8d4a-f9bac7710279` (the Theme type), with `T`'s changed values as
   `parameterOverrides`, each addressed by the variable's parameter `_guid` from the Theme type.
3. `T --REFERENCES--> <Default Theme>` — its parent (an instance, so `REFERENCES`).
4. Attach it: `<scenario | step | app> --REFERENCES--> T`. Overrides on this edge change values for
   this one use only.

Exactly one `IS` and one `REFERENCES` edge leave `T`. Show the user the list of variables you change,
with old and new values, before writing.

## Other tasks

- **One step looks different**: attach a theme to that step. It replaces the current theme from that
  step on, until the next themed step.
- **One value for one use**: an override on the attaching edge, no new theme.
- **An app's page**: `--uiBaseUrl` on the app's theme edge — the full address with trailing slash;
  never leave `localhost` in a shared repository.
- **Pace**: attach the repository's Config (or a new `config --IS--> 8bf480b7-…`) with overrides for
  `autoStart` / `autoTransition`. In a hub app, attach it to the app, not to every choreo.
- **Background image**: the scenario's image, shown when the theme sets
  `--scenario-backdrop-display: block`.

Write in dependency order, preview every mutation (`preview_repository_changes`), then apply.

## Verify

Read back `T`, its `IS` and `REFERENCES` edges and the attaching edge, with every override as
written. Then run the choreo (`run-a-choreo`) and open its `uiUrl`: the change shows, and only the
values you changed differ from the Default Theme.
