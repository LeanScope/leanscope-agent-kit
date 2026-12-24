# Choreo concepts

## The pieces

| Piece | Is | Notes |
| --- | --- | --- |
| **Scenario** | the choreo | `title` is its name; `primaryActorRef` names the persona who leads every step. Steps point at it (`scenarioRef`); it does not list them. |
| **ScenarioStep** | one beat of the conversation | `line` is the lead persona's **task** for this beat ("Greet the user and ask for their name") — an instruction to the persona, not a verbatim script. |
| **Persona** | someone who speaks | `name`, `instructions`, `quote`, motivations, frustrations, profile. The lead persona comes from the scenario. |
| **UserStory** | a need raised at a step | Who must act (`actorRef`: a persona = an AI participant; empty = the human) and what they need (`userNeed`). Used for answers, choices, extra speakers and loops. |
| **Resource** | anything attached | A question form (facet), Config, model, theme, worker, Inventory. What it is comes from its `IS` relationship to a platform type. |
| **ResourceRelationship** | an edge between two things | `ownerRef` → `resourceRef`, a `predicate` (always write one, write rule 9), and `parameterOverrides` that configure this one use. |

## Turns

**Every step is an agent turn**: the lead persona acts on the step's `line`. A step becomes a
**human turn** only when it asks something:

- **A human need with its form** — a UserStory on the step with an empty `actorRef`, and an input
  facet attached **to the need** (`need --REFERENCES--> facet`). The human gets that form; on submit
  the choreo moves on without another model call. For free text the facet is a 💬 Message facet
  (keywords `key = message`, `type = string`, see `data-model.md`). Always attach the facet: it is
  what the need asks, and a loop asks it again on every round (see *Loops*).
- **The need owns what belongs to it.** When a step has a need, attach the facet and any worker or
  function around it to the need, not to the step: the need's form travels with it into a choice
  option, while a form on the step makes every option of that step drop its own form. Only a step
  without a need owns a form directly.

**Phrase every `userNeed` as the need** of whoever must act — "Die Person möchte sagen, worüber sie
sprechen möchte", "The user wants to know what the repository contains" — never as an instruction
("Ask for …") or a bare label ("Antworten"). The session phrases questions and option labels from it.

A step that asks nothing moves on by itself after the persona has spoken (unless a Config with
`autoTransition = "false"` holds it until the human presses Continue; that holds only the moves the
engine makes on its own, not the move right after a submit or a pick).

**Write every `line` as an instruction to its actor**, imperative and addressed to the persona
("Ask …", "Tell …", "Respond to …") — not in the first person, not as a result ("The user has
chosen …"), not as a request to the user. List every `line` for the user before writing them.

- A condition on the step that **asks** ("if yes, give the link") cannot act on the answer: put it on
  the **successor**, which sees the answer.
- Say a behavioural rule once, where it applies: a rule for one kind of step goes into that step's
  `line`, not into the persona, every `line` and the need at once (it turns into a verbal tic).
- Content meant for a page: mark what is spoken and what is background. Example phrases get copied
  word for word.
- A link the persona should offer: write it as a Markdown link `[label](url)` in the `line`. A voice
  skips the URL and the app labels the link's button with the label.

**More speakers**: a UserStory with `actorRef` = another persona makes that persona answer after the
lead, with no human input. Several of them make a panel.

## Order and flow

- **Entry**: the step with an empty `predecessorRefs`.
- **Next**: `successorRefs`. Write `predecessorRefs` on the other side too — both directions, always.
- **End**: a step with no successors. "No successors" is not yet terminal: check first whether a
  need revisits it (`revisitingScenarioStepRefs`), an epic returns past it, or it is a hub. A step
  after an agenda or conversation loop can still ask something.
- **Choice** (the human picks 1 of N, going **forward**): on step C, one human need per option
  (`originScenarioStepRef` = C, `userNeed` phrased as that need); C has one successor per option, and
  each successor names its option in `triggeringUserStoryRefs`. An option may carry its own form,
  revealed when it is picked: the facet attached to that option's need.
- **Several successors without a choice**: the engine lets a model pick the most fitting one, guided by
  the successors' `triggeringUserStoryRefs`.
- `triggeringUserStoryRefs` is for **forward branches only**. Never use it, or a `successorRefs` entry
  that points back to an earlier step, to build a loop.
  The one exception is a **hub** step that is its own successor (see *Hubs and epics*).

## Loops — authored on the need

A loop is declared by the **need**, with `revisitingScenarioStepRefs`:

- Need `N` sits on its origin step `O` (a human need with its facet, as above), and
  `N.revisitingScenarioStepRefs = [R]`.
- When the session reaches `R`, the persona does `R`'s task, then **asks `N` again, with `N`'s own
  facet**. On submit the session continues at **the step after `O`** (`O.successorRefs[0]`) — never
  at `O` itself, which would ask the same thing twice.
- The return **replaces** `R`'s own successors and choices. `R` needs no `successorRefs`; a forward
  branch on `R` is ignored. `O` must have a successor, and `N` must not originate at `R` itself (`O` ≠ `R`).
- Every round takes a human answer, so the loop can run without limit — it ends when the user closes
  the session, or through an exit:
- **The exit: a step revisited by two or more needs.** It speaks its own turn first, then offers a
  menu of those needs (their titles, without a model call). Each pick continues one step past that
  need's origin. Give the exit its own need, from another origin step whose successor leads on (or
  to the closing step), and add `R` to its `revisitingScenarioStepRefs` too. Prove it with
  `run-a-choreo`.
- **Never infer a loop's or a branch's destination from a sketch** the user drew: ask, showing the
  candidate paths.

**A chat that loops** (the most common shape) needs two steps:

```
O  "Stelle dich vor und frage, worüber die Person sprechen möchte."
   N: "Die Person möchte sagen, worüber sie sprechen möchte"   + Message facet
   │  N.revisitingScenarioStepRefs = [R]
   ▼
R  "Gehe auf die Nachricht der Person ein und stelle eine Rückfrage."   (no successors)
   └─► after the answer to N: back to R (the step after O) — every round
```

## Hubs and epics — one session, several choreos

A need can be too big to answer in one turn. Give it its own choreo, and let that choreo **point
back** at the need: its first step is a silent section (`isSection: true`, empty title and line, no
actor) whose `epicUserBookletRefs` = [the need]. The need is then an **epic**. Picking it continues
the **same session** into the other choreo, at that section; when that choreo reaches its last step,
the session comes back after the step that raised the epic. No new session, no new token.
**Don't rely on one task seeing another task's answers**: a step in a later task did not see what the
user answered in an earlier one. To share an answer between tasks, keep it in the entry choreo's
🍱 Inventory, which stays with the whole session. An epic runs on the session's language model; a
model attached to the epic's own choreo is ignored.

The back reference is the **only** link. The need itself names no choreo: never set its
`solvedScenarioRef` to another choreo (the agent server ignores it since 0.205.0 and warns). One
need is refined by ONE choreo.

A **hub** is a step that offers several epics and asks again after each one:

```
H  "Was möchtest du tun?"          successorRefs = [H], predecessorRefs = [H]
   N1: "Die Person möchte eine Aufnahme auswählen"
   N2: "Die Person möchte die Aufnahme anhören"        (gated)
   N3: "Die Person möchte die Aufnahme kommentieren"   (gated)

📂 pick      S1 (isSection, epicUserBookletRefs = [N1]) ─► "Aufnahme wählen" ─► …
▶️ play      S2 (isSection, epicUserBookletRefs = [N2]) ─► "Aufnahme abspielen" ─► …
🗒️ comment   S3 (isSection, epicUserBookletRefs = [N3]) ─► "Aufnahme kommentieren" ─► …
```

- Several epics on a step → the human picks one (a choice). Exactly one → it is entered without
  asking.
- Epics nest: a task choreo may raise epics of its own.
- Every task choreo ends with a step that asks nothing (see `data-model.md`, *Hubs*).
- **Every question a task asks offers `back`**, its first question included: a `back` facet in the
  form, or an option whose form is it. Without it the user cannot leave the task.
- An app (`data-model.md`, *Apps*) usually has a hub as its entry choreo. Then the app is one
  session per user, and the address names the task that is running.

## Gating options — 🚦 Preconditions

An option may wait for an earlier answer. The need `REFERENCES` a 🚦 Precondition, which
`REFERENCES` a facet. Until the session has answered that facet, the option is offered **disabled**,
and picking it anyway asks again. When gating leaves exactly one epic open, it is entered without
asking. Typical use: "play" and "comment" wait until a recording is picked.

## Turns without a model — 📜 Scripted Model

Attach a 📜 Scripted Model to the scenario (every step) or to one step, and that turn says a fixed
text instead of asking a language model: the attaching edge's `text`, else the step's `line`
word for word. A scripted choice lists its options without a model call. This is faster and always
worded the same: use it for hubs, menus and fixed instructions. A free-text reply to a scripted
choice is still matched to an option: by label first, then by a 🎯 Decision Model if one is
attached, else by a language model.

## Options from data — pickers fed by a query

A question whose options are rows of data (the personas of the repository, the recordings an editor
released) points at a published ❓Query (`facet --REFERENCES--> query`). The query's row facet
decides which field becomes the value, the label, the image and a second line. A query variable can
be **bound to an Inventory**, so a picker offers exactly what another choreo kept. See
`data-model.md`, *Published queries*. The same published queries are what an app reads while its
session runs.

## Remembering answers — the 🍱 Inventory

Attach an Inventory to the scenario and the choreo can **remember** answers across sessions:

- the Inventory **declares a slot** for each question it should keep (`Inventory --REFERENCES--> Facet`);
- an answer to a declared question is stored in the Inventory. Next time, by default, it is
  **submitted without asking**;
- **asked again, pre-filled**: override the facet's `default` with `{{keptInput}}` on the slot edge
  (`Inventory --REFERENCES--> facet`). The step is then asked on every run, with the kept answer
  filled in. (Facet keyword `askAgain` is gone since agent server 0.215.0.)
- answers to undeclared questions live only in their session.

Two edges, two jobs: the need's edge **asks** the facet, the Inventory's slot edge **keeps** its
answer. Neither replaces the other. An Inventory can serve several choreos: list every choreo that
references it before changing its slots. An Inventory in `collect` mode keeps every session's answer
side by side instead of pre-filling. Every facet `default` pre-fills a form, authored ones included.

## Live voice calls

Attach a model of the 🎙 Realtime Model type to a step (or the scenario): that step becomes a live
voice call led by the lead persona. The call's questions are the Inventory's declared slots; it ends
when they are answered. Needs the user's OpenAI key.

## Workers

A worker lets a choreo call the user's own code (skill `write-a-worker`). Attached to a need (the
default when the step has one) it runs every time that need is answered; attached to a step without
a need it runs when the step is entered. A worker or function attached to the **scenario** turns its
argument facets into a form on the first step.
