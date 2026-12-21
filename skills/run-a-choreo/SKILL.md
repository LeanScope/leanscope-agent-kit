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
   `leanscope-graphql` server: query the repository's scenarios and let the user pick by name.
3. **Never** ask for, accept or pass an API key in chat or in a tool argument. Keys travel from the
   user's environment through the MCP configuration (`X-LeanScope-Key-<vendor>` headers).
   `session_start` reports which vendors' keys arrived (`keysSent`) — names only. A choreo with a
   Gemini model needs `google` there; without it the session falls back to another model. Then
   the user sets `LEANSCOPE_GOOGLE_API_KEY` and reruns the setup for their client.

## The loop

```
session_start(choreoScenarioGuid)            → sessionToken, uiUrl
loop:
  session_get_next_step(sessionToken, waitSeconds=20)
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

## Debugging

- `session_get_transcript(sessionToken)` — who said what so far.
- `session_get_log(sessionToken, limit)` — the agent server's own log of the session: model calls,
  transitions, errors. Read it when a step behaves unexpectedly before changing the choreo.
- Typical endings: `terminal` (reached the end), `infinite-loop` (the choreo kept looping without
  progress — check its transitions), `choreo-structure-changed` (a step the session needed was
  edited away while it ran).
- `422 api-keys-required` on start: no completion-model key arrived — check the user's environment
  and MCP configuration (see `leanscope-quickstart`).

## Verify

Before you report success: the session reached `ended` with `endReason: terminal`, or you stopped
deliberately (always the case for a hub); and you can name each question asked and the answer given.
