---
name: model-a-choreo
description: Use when the user wants to create, extend or change a LeanScope choreo — its steps, the personas who speak, the questions it asks (facets), branches, hubs and epics, gated options, scripted turns, remembered answers (Inventory), published queries, an app that opens it, theme or model. Writes into the user's LeanScope repository through the `leanscope-graphql` MCP server.
---

# Model a choreo

A choreo is data in the user's LeanScope repository: a **Scenario** with **ScenarioSteps**, the
**Personas** who speak, and **resources** (questions, configuration, theme, workers, queries) attached by
**ResourceRelationships**. You write it with the `leanscope-graphql` MCP server; the hosted agent
server runs it (skill `run-a-choreo`). Pass the repository id as `repositoryId` to every
`leanscope-graphql` tool: the one the user named, otherwise the one in the project's
`## LeanScope` note, otherwise the one `get_credential_permissions` returns. A repository server
(`leanscope-<repositoryPathName>-<repositoryId>`) bound to a repository has the same tools without a `repositoryId`
parameter: leave it out there.

Read these before writing anything — they are short and they are the contract:

- `reference/concepts.md` — what each piece means and how a step becomes a human turn, a branch, a loop.
- `reference/data-model.md` — the entities, fields and stable platform guids.
- `reference/write-rules.md` — the rules that keep writes from destroying data. **Mandatory.**
- `reference/minimal-example.md` — the smallest choreo that works, end to end.

## Process

0. **Connected first.** Use the project's LeanScope server: the one its `AGENTS.md` names under
   `## LeanScope` (`leanscope-<repositoryPathName>-<repositoryId>`), otherwise one that a file in the project folder
   registers. Any other running LeanScope server (user-level settings, a plugin) may open another
   repository: don't call it, follow `leanscope-quickstart`. LeanScope
   connectors from the user's account (`mcp__claude_ai_…`) don't count unless that note names one or
   the user picks it: they may open another repository. Call
   `get_credential_permissions` once. It returns `repositoryIds` → go on with the task, no setup
   talk. Tools missing, or the token rejected → stop, don't ask about the goal yet, and follow
   `leanscope-quickstart` to get connected. A repository other than the project's note expects →
   report a repository/token mismatch and stop (no setup, no queries).
1. **Understand the goal.** What should the conversation achieve, with whom, which persona leads,
   what must the human answer, what happens at the end. Sketch the steps as a short list and confirm
   it with the user before writing.
2. **Read before you write.** `search_schema` → inspect fields → `query_graphql`. Never assume a field
   exists. Check the platform types you need exist in this repository (query them by `_guid`, see
   `data-model.md`). Look for resources the repository already has — a Config, a language model, a
   theme, personas — and reuse them instead of creating new ones. Gemini wanted and none there?
   See *Gemini (Google) models* in `data-model.md`.
3. **Choose your own `_guid`s** (UUIDs) for everything you create, and keep them in your notes, so a
   retry updates the same rows instead of duplicating them.
4. **Write in dependency order**, one mutation each, previewing every one first:
   `preview_repository_changes` → read the result → `apply_repository_changes`.
   1. personas, resources (facets, …) and the scenario;
   2. steps and user stories;
   3. resource relationships (kind bindings, attachments, overrides).
5. **Read back** what you wrote. The backend may accept a write it does not keep — only a read proves it.
6. **Run it**: hand over to `run-a-choreo` and step through it once with the user.

## Never

- Send `action: "UPDATE"` — it wipes every field you did not send. Omit `action` (see write rules).
- Send a partial `parameters`, `parameterOverrides`, `successorRefs` or `predecessorRefs` array — a
  supplied array replaces the stored one completely.
- Use `IS` to attach a resource to a step. `IS` declares what a resource *is*.
- Write the English word "loop" into a step's `line` followed by an id — the engine treats that as a
  jump instruction.
- Build a loop with a `successorRefs` entry pointing back or with `triggeringUserStoryRefs`. A loop is
  the need's `revisitingScenarioStepRefs` (`concepts.md`, *Loops*). Only a hub step may be its own
  successor (`concepts.md`, *Hubs and epics*).
- Put a form on a choreo's last step: it is never asked. End with a closing step that asks nothing.
- Link an epic forward with the need's `solvedScenarioRef`. The choreo that refines a need points
  back at it: a silent head section with `epicUserBookletRefs` = [the need] (`concepts.md`, *Hubs
  and epics*).
- Name a published query after a screen, or leave it without a `key`; put `theme=`, a session token
  or the retired App `name` into an app's address (`data-model.md`, *Published queries*, *Apps*).
- Leave a human need without its input facet (a Message facet for free text), or phrase `userNeed` as
  an instruction or a label instead of a need ("Die Person möchte …").
- Delete anything the user did not ask you to delete. Deleting is `{ _guid, action: "DELETE" }`,
  relationships first.

## Verify

The scenario, its steps (with both `predecessorRefs` and `successorRefs`), its attachments and every
override read back as written; and one run through `run-a-choreo` reaches the end.
