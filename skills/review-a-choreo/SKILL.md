---
name: review-a-choreo
description: Use when the user wants an existing LeanScope choreo checked, reviewed, audited or explained before changing it — or asks why it behaves oddly, or whether it follows current authoring rules. Reads the choreo through `leanscope-graphql` and reports every pattern from `model-a-choreo`'s deprecated.md it finds, with the fix. Changes nothing.
---

# Review a choreo

Read one choreo from the user's LeanScope repository and report what it does that it should not:
patterns that break quietly, were never supported or are no longer supported. The rules are
`model-a-choreo`'s `reference/deprecated.md`. This skill **only reads**: it never previews or applies
a write. Fixing what it finds is `model-a-choreo`'s job, and only after the user picks what to fix.

## Before you start

0. **Connected first.** Use the project's LeanScope server: the one its `AGENTS.md` names under
   `## LeanScope` (`leanscope-<repositoryPathName>-<repositoryId>`), otherwise one that a file in the
   project folder registers. Any other running LeanScope server (user-level settings, a plugin) or a
   connector from the user's account (`mcp__claude_ai_…`) may open another repository: don't call it
   unless that note names it or the user picks it; follow `leanscope-quickstart`. Call
   `get_credential_permissions` once. It returns `repositoryIds` → go on. Tools missing or the token
   rejected → follow `leanscope-quickstart`. A repository other than the project expects → report a
   repository/token mismatch and stop.
1. Read `../model-a-choreo/reference/deprecated.md` (the checklist), `concepts.md` and the *Reading*
   section of `data-model.md` in the same folder.
2. Find the choreo: the `_guid` the user gave, or list choreos with
   `scenarios(where: { type: { eq: Choreo } }) { _guid title }` and let the user
   pick by name.

## Read

Pass the repository id as `repositoryId` to every `leanscope-graphql` tool (leave it out on a
repository server). Call `get_server_instructions` once, then read in a few root lists, not nested
per item (`data-model.md`, *Reading*):

1. The scenario (`title`, `type`, `customId`, `primaryActorRef`).
2. Its steps: `scenarioSteps(where: { scenarioRef: { eq: <scenario> } })` — `title`, `line`,
   `predecessorRefs`, `successorRefs`, `triggeringUserStoryRefs`, `isSection`, `epicUserBookletRefs`.
3. Its needs: user stories with `originScenarioRef` = the scenario — `userNeed`, `actorRef`,
   `originScenarioStepRef`, `revisitingScenarioStepRefs`, and `solvedScenarioRef` (ignored by the
   engine; read it only to report it).
4. Every relationship whose `ownerRef` is the scenario, a step or a need, **with `predicate`**, and
   then the relationships of the resources they point at (kind bindings, Inventory slots, theme and
   app edges), with `parameterOverrides` and `parameters_ { key value }`.
5. The resources themselves (`line`, `customId`, `parameters`) for every `resourceRef` you found.
6. If the choreo is an epic or a hub, the choreos on the other side (sections pointing back at its
   needs) — one level, unless the user asks for more.

Report "absent" only from these raw reads, and say which repository you searched.

## Check for deprecated patterns

Go through every row of `deprecated.md`. In particular:

- **Edges**: an attachment without predicate (counts as `IS` when it points at a type), an attachment
  with `IS`, a facet or worker on a step that has a need, a facet bound twice to one owner, a
  sub-type with `REFERENCES` to its parent type.
- **Flow**: a `successorRefs` entry pointing back (other than a hub's own), a loop built with
  `triggeringUserStoryRefs`, "loop" plus an id in a `line`, a form on the last step, a forward
  `solvedScenarioRef`, a choice option nobody can pick, a triggered successor another step reaches
  plainly, two epics into one choreo, an epic cycle.
- **Tasks and hubs**: a task question without `back`; a task step that relies on an answer given in
  another task.
- **Content**: a `line` that is not an imperative instruction to its persona; a `userNeed` phrased as
  an instruction or label; a human need without an input facet; a condition about an answer on the
  step that asks it.
- **Remembering**: `askAgain` or `keepInputs` still set; a slot edge missing where the user expects
  an answer to be kept.
- **Apps and themes**: a `localhost` `uiBaseUrl` on a theme edge; a published query without `key`;
  a task's Message facet without `examples` (only a hint: apps show them as example questions).

## Report

One table, most harmful first, then a short summary:

| # | Where (title + guid) | What | `deprecated.md` row | Fix |
| --- | --- | --- | --- | --- |

- Quote the row's *Don't* text so the user can look it up.
- Name the exact fix (which edge, which field, which value) without writing it.
- Add one warning at the end: apps bind to choreo `customId`s and facet `key`s, so a fix must not
  rename them.
- Then ask which findings to fix, and hand those to `model-a-choreo`.

## Verify

Nothing was written (no `preview_repository_changes` or `apply_repository_changes` call), every
finding names a guid and a `deprecated.md` row, and the repository you read is named.
