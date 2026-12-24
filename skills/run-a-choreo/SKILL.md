---
name: run-a-choreo
description: Use when the user wants to run, try, test or debug a LeanScope choreo on the hosted agent server — start a session, answer its questions turn by turn, read the transcript or the server log. Needs the `leanscope-agents` MCP server.
---

# Run & test a choreo

A **choreo** is a scripted conversation between AI personas and a human, authored as data in a
LeanScope repository. The hosted agent server runs it. You drive one session turn by turn through
the `leanscope-agents` MCP server — as the user, on the user's own LLM keys.

## Before you start

1. The session tools are there: `session_start` on the server the project's `AGENTS.md` names under
   `## LeanScope` (`leanscope-<repositoryPathName>-<repositoryId>`), otherwise on one that a file in
   the project folder registers. Then go straight on. Any other running LeanScope server (user-level
   settings, a plugin) may open another repository: don't call it, follow `leanscope-quickstart`. LeanScope connectors from the user's account (`mcp__claude_ai_…`) don't count
   unless that note names one or the user picks it. If they are missing, or the token is rejected, run the `leanscope-quickstart`
   skill first.
2. You know the choreo's `_guid` (the scenario to run). If the user does not, find it with the
   `leanscope-graphql` server: list the repository's choreos with
   `scenarios(where: { type: { eq: Choreo } }) { _guid title }` (recorded
   sessions are scenarios too) and let the user pick by name.
3. **Never** ask for, accept or pass an API key in chat or in a tool argument. Keys travel from the
   user's environment through the MCP configuration (`X-LeanScope-Key-<vendor>` headers).
   `session_start` reports which vendors' keys arrived (`keysSent`) — names only. A choreo with a
   Gemini model needs `google` there; without it the session falls back to another model. Then
   the user sets `LEANSCOPE_GOOGLE_API_KEY` and reruns the setup for their client.

## The loop

```
session_start(choreoScenarioGuid)            → sessionToken, uiUrl
loop:
  session_get_next_step(sessionToken, waitSeconds=20)    (at most 30)
    status "working" → call again
    status "asking"  → answer it (below), then session_submit(sessionToken, data)
    status "ended"   → stop; report endReason
```

- Give the user the `uiUrl` right after starting: they can watch the session in a browser, hear
  voices, and see the theme. Your turn-by-turn loop and the browser are the same session. It
  carries the session token, so treat it like a password; the page removes the token from the
  address bar when it loads. It has no `theme=`: the session wears the theme its choreo is bound to.
  If that theme sets a `--uiBaseUrl`, `uiUrl` points there instead of the agent server's UI, and
  the page may be a local dev server the user has to run. A choreo run directly never wears an
  app's theme: a hub app's choreos, which attach none, open in the agent server's own UI here.
- **Hubs.** At a hub step the question is a choice of tasks (`oneOf`). An option with
  `disabled: true` cannot be picked yet (a 🚦 precondition is unmet): sending it gets the same
  question again. Picking a task continues the same session into the task's choreo (an epic), and
  when the task ends you are back at the hub. A hub asks again after every task, so a hub choreo
  never ends by itself: stop deliberately once you have tested what you wanted.
- **Answering.** `step.question` is what the session said; `step.schema` is the JSON Schema of the
  answer; `step.fieldKeys` are its keys; `step.required` must be present; `step.prefill` holds
  values the session already knows. Send `data` as one JSON object matching the schema — e.g.
  `{ "givenName": "Anna" }`, or `{ "message": "…" }` for a plain-text prompt.
- **Whose answer?** By default ask the user, quoting `step.question`, and send exactly what they
  say. Only invent answers yourself when the user asked you to test the choreo unattended — then
  say which answers you made up.
- Choices are in the schema (`enum` / `oneOf` with `const` + `title`): send the `const`, show the
  user the `title`.
- `data` is always one JSON object: anything else is refused (`400 not-a-json-object`).
  `session_submit` fails when nothing is being asked; there is no per-field submit outside a live
  call. `session_start` refuses an unknown key header by name and lists the known vendors.
- **Unattended test answers** — when the user asked you to invent them — include at least one
  counter-question, one push-back and one one-word reply, not only cooperative answers.

## Debugging

- `session_get_transcript(sessionToken)` — who said what so far.
- `session_get_log(sessionToken, limit)` — the agent server's own log of the session (`limit` up to
  2000, sessions of your own repositories only): model calls, transitions, errors. Read it when a
  step behaves unexpectedly before changing the choreo.

**Checklist before you change the choreo:**

1. **Measure every hop**: what is authored → what is attached → what the session asked or a worker
   received and returned. Fix the first hop that differs, not the last one you looked at.
2. **Values resolve over a cascade**: the type's binding, then the attaching edges; the attaching
   edge wins. Read `parameters_ { key value }` on each edge (`model-a-choreo` `data-model.md`,
   *Reading*) before calling a value wrong.
3. **Report "absent" from raw relationships and overrides**, not from a resolved view, and scope it
   to what you searched (name the repositories you could reach).
4. **Order the failures in the log**: the first may cause the next. Match each log line to its step
   guid.
5. **A hidden form is not always a bug**: a kept Inventory answer is submitted without asking. A
   question shown as a plain text box → check the facet's data (its `IS` binding and keywords) first.
6. **A rejection may come from an older server**: check the agent server's version before changing
   authored data.
7. **A green run does not close an intermittent bug.** Say how often you ran it.

- Hubs on the wire: the pending step's `x-choreo` names the running choreo and `x-disabledBy` why an
  option is disabled; a submit while the session already moved on answers `409 step-changed`.
- Typical endings: `terminal` (reached the end), `infinite-loop` (the choreo kept looping without
  progress — check its transitions), `choreo-structure-changed` (a step the session needed was
  edited away while it ran).
- `422 api-keys-required` on start: no completion-model key arrived — check the user's environment
  and MCP configuration (see `leanscope-quickstart`).

## Verify

Before you report success: the session reached `ended` with `endReason: terminal`, or you stopped
deliberately (always the case for a hub); and you can name each question asked and the answer given.
