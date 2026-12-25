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
- `reference/deprecated.md` — what not to write, and what to write instead.

Theme, Config and an app's look: skill `style-a-choreo`. Checking an existing choreo without
changing it: skill `review-a-choreo`.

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
   what must the human answer, what happens at the end. Sketch the steps as a short list — with
   every step's `line` as an instruction to its persona, and where each loop or branch leads — and
   confirm it with the user before writing.
2. **Read before you write.** `get_server_instructions` once → `search_schema` → inspect fields →
   `query_graphql`. Never assume a field exists; a deprecated hit names its `replacement`, follow it. Check the platform types you need exist in this repository (query them by `_guid`, see
   `data-model.md`). Some missing, as in every new repository: preview them from the catalog, ask the
   user, distribute (*A type is missing* there). Look for resources the repository already has — a Config, a language model, a
   theme, personas — and reuse them instead of creating new ones. Gemini wanted and none there?
   See *Gemini (Google) models* in `data-model.md`. A persona needs a voice or a portrait? See *Voices
   and portraits* there.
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
- Send a partial array (`parameters`, `parameterOverrides`, `successorRefs`, …) — a supplied array
  replaces the stored one completely.
- Attach without a predicate, or with `IS`. Attachments are `REFERENCES`; `IS` declares a kind.
- Attach a facet or worker to a step that has a need — it belongs on the need.
- Create a platform type by hand, or distribute from the catalog before the user agreed.
- Delete anything the user did not ask you to delete. Deleting is `{ _guid, action: "DELETE" }`,
  relationships first.

The full list, with what to do instead: `reference/deprecated.md`.

## Verify

The scenario, its steps (with both `predecessorRefs` and `successorRefs`), its attachments and every
override read back as written; and one run through `run-a-choreo` reaches the end.
