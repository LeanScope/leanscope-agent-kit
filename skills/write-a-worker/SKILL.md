---
name: write-a-worker
description: Use when a LeanScope choreo step should call the user's own code — fetch data, call an API, generate a document, write the next step — while the session runs. Scaffolds an Express worker into the user's project, makes it reachable, and attaches it to the need (or a step without a need) via `leanscope-graphql`.
---

# Write a worker

A **worker** is the user's own HTTP endpoint. When a need it is attached to is answered (or a step
without a need that it is attached to is entered), the hosted agent server POSTs to it, waits for the
answer by default, and then the choreo continues. The session shows the worker's progress while it
runs.

## Before you start

- **Connected?** Use the project's LeanScope server: the one its `AGENTS.md` names under
  `## LeanScope`, otherwise one that a file in the project folder registers. Any other
  running LeanScope server (user-level settings, a plugin) may open another repository: don't call
  it, follow `leanscope-quickstart`. LeanScope connectors from the user's
  account (`mcp__claude_ai_…`) don't count unless that note names one or the user picks it. Call `get_credential_permissions` once.
  When it returns `repositoryIds`, go on. When the tools are missing or the token is rejected,
  follow `leanscope-quickstart`. A repository other than the one the project expects is a
  repository/token mismatch: report it and stop.
- **Is there already a worker for this?** Ask the user. A worker LeanScope hosts is just attached; no
  code needed (skip to step 4). LeanScope hosts, for example, a slide-deck worker that reads an
  uploaded deck into the choreo's knowledge (agent server ≥ 0.214).
- **Reachability.** The *hosted* agent server calls the worker — `localhost` is not reachable. During
  development use a tunnel (e.g. `cloudflared tunnel --url http://localhost:3000`), for real use a
  deployment with a public HTTPS URL. Say this to the user up front.

## 1. Scaffold into the user's project

Copy `template/` from this skill into a folder of the user's project (e.g. `leanscope-worker/`):
`server.mjs` (the endpoint), `leanscope.mjs` (the contract helpers), `package.json`. Then
`npm install` there. Do not create a separate repository for it.

## 2. Implement the work

In `server.mjs`, between the markers:

- `await readArguments(body, bearer)` — the worker's arguments as configured on the attachment
  (key → value).
- `body.config.context.input` — the answer that fired it, when attached to a need.
- `reportActivity(body, { … })` — progress the person sees: `{ summary, phase: 'working' }`, then
  `{ progress: 0..1, text }` per item, finally `{ phase: 'succeeded', summary: '<past tense>' }`.
- `insertStep(body, line)` — write the next step into the running choreo (needs `requiresChoreoCopy`).
- Answer `200` when done. A non-2xx answer shows on the session as "<worker> failed: <reason>".
  Work longer than a request should stay open? Set `waitForCompletion` to `"false"` (step 4), answer
  at once, and finish with `phase: 'succeeded'` or `'failed'`.

Keep the path hard to guess (`WORKER_PATH`): anyone who knows the URL can call it.

Rules that keep a worker's results stable:

- **Derive the guids you write from the durable container** (the Inventory's guid plus the field's
  key), never from a session's answer; a re-upload then updates the same resources instead of adding
  copies. Moving the choreo to another Inventory changes every derived guid: say so before doing it.
  Test with two sessions.
- **Pass URLs or ids, never base64.** Large files go to storage out of band.
- **Treat an LLM call's output as unverified input**: check the property you asked for, retry once,
  then report the failure. Never put an "if it is already X, return it unchanged" escape into the
  prompt.

## 3. Run and expose it

`npm start`, then the tunnel or deployment. Note the public URL, e.g.
`https://<tunnel>.trycloudflare.com/leanscope/worker`.

## 4. Register and attach it (`leanscope-graphql`, read `model-a-choreo` write rules first)

Pass the repository id as `repositoryId` to every `leanscope-graphql` tool: the one the user
named, otherwise the one in the project's `## LeanScope` note, otherwise the one
`get_credential_permissions` returns. On a repository server bound to a repository
(`leanscope-<repositoryPathName>-<repositoryId>`), the tools take no `repositoryId`: leave it out.

1. A worker resource `W` (written under the input key `equipments`, see write rule 12) whose `parameters` declare its arguments — each
   `{ _guid: <new UUID>, key: "<argument>", value: "<what it means>" }`.
2. Its kind binding `W --IS--> dbf0ecbb-1e96-4644-9d90-a6c5930b7e5b` with `parameterOverrides`:
   `90c5e634-f36a-4b29-8676-a9ecd8db4a83` (workersDispatcherUrl) = the public URL; optionally
   `8e55b536-2d9f-467c-844a-99e73e3ca8dd` (waitForCompletion) = `"false"`, and
   `eed8c7a6-1136-40c0-bd81-35b42734e43f` (requiresChoreoCopy) = `"true"` if it inserts steps.
3. Attach it: relationship `ownerRef` = the need (UserStory) whose answer should fire it — when the
   step has a need, always the need — or a step without a need (runs on entry); `resourceRef: W`,
   `predicate: REFERENCES`, `parameterOverrides` = the argument values addressed by the `_guid`s
   from (1). The answer that fired it arrives as `body.config.context.input`.

## Verify

Run the choreo (`run-a-choreo`) to the step: the worker's log shows the call, the session shows its
progress and summary, and the choreo continues. `session_get_log` shows the dispatch if it does not.
A live check waits for the worker's result line, never a fixed sleep.
