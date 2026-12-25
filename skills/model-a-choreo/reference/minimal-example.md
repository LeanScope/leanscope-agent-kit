# The smallest choreo that works

A host greets the user, asks for their name with a form, thanks them by name, and ends.
`P`, `F`, `C`, `S1`, `S2`, `N`, `R1`, `R2` stand for UUIDs you generate.

**Before**: check the Facet type `f20aa3bd-0b1a-4770-89f1-bd3b5bd0fa61` exists in the repository; if not,
see *A type is missing* in `data-model.md`.
Optionally find an existing language model and Config to attach.

## Mutation 1 — persona, facet, scenario

- Persona `P`: `name: "Host"`, `instructions: "Warm, brief, never more than two sentences."`
- Resource `F` (written under the input key `equipments`, write rule 12): `line: "Your name"`, `parameters: []`
- Scenario `C`: `title: "Name check"`, `type: Choreo`, `primaryActorRef: P`

## Mutation 2 — steps and the need

- `S1`: `scenarioRef: C`, `title: "Ask name"`,
  `line: "Greet the user and ask for their name."`, `predecessorRefs: []`, `successorRefs: [S2]`
- `S2`: `scenarioRef: C`, `title: "Goodbye"`,
  `line: "Thank the user by name and say goodbye."`, `predecessorRefs: [S1]`, `successorRefs: []`
- Need `N` (a UserStory): `originScenarioRef: C`, `originScenarioStepRef: S1`,
  `userNeed: "The user wants to tell their name"`, no `actorRef` (the human answers it)

## Mutation 3 — relationships

- `R1` — the facet's kind and keywords:
  `ownerRef: F`, `resourceRef: f20aa3bd-0b1a-4770-89f1-bd3b5bd0fa61`, `predicate: IS`,
  `parameterOverrides`:
  - `908c5d0a-9ce1-404e-966e-0098ad54b072` (key) = `fullName`
  - `f30b7288-57d6-48e9-a3d0-fad2e96e0c9a` (type) = `string`
  - `e1f7a3c0-0001-4b10-9c21-fa5e0d7b1001` (title) = `Your name`
  - `c45cb6f1-7a96-4159-b032-358a8dae5032` (minItems) = `1`
  - `65e0e3ca-0312-4e91-ae54-dd4d8eedf018` (maxItems) = `1`
- `R2` — the question the need asks: `ownerRef: N`, `resourceRef: F`, `predicate: REFERENCES`, no
  overrides. The facet hangs off the need, not the step (`concepts.md`, *Turns*).

## What happens

`S1` is the entry (no predecessors). The host speaks `S1`'s task, then the need's form
`{ fullName }` waits for the human. On submit the choreo moves to `S2`, the host says goodbye, and the
session ends (`S2` has no successors, nothing revisits it).

**Variant — a free-text answer instead of a form**: make `F` a Message facet (`R1` overrides
`key = message`, `type = string`, `minItems = 1`, `maxItems = 1`). Everything else stays: the need `N`
asks it through `R2`.

**Variant — a conversation that loops**: as the free-text variant, but `S2` becomes
`line: "Respond to what the user said and ask a follow-up question."` with `successorRefs: []`, and
the need declares the loop: `N.revisitingScenarioStepRefs: [S2]`. After every answer the session
returns to `S2` (the step after the need's origin `S1`) and asks `N` again with the same facet. No
`triggeringUserStoryRefs`, and no `successorRefs` pointing back.

**Variant — remember the name, ask again pre-filled**: add a 🍱 Inventory `I` (`I --IS-->
4b9b0347-8cfa-4cb2-a185-7516ab10f566`), attach it (`C --REFERENCES--> I`), and declare the slot
`I --REFERENCES--> F` with the override `3fe976a9-c61b-4f8e-9848-25e64ec07698` (default) =
`{{keptInput}}`. The next run asks `S1` again with the kept name filled in; without that override
it would submit the kept name without asking.

Then run it with `run-a-choreo`: `session_start({ choreoScenarioGuid: C })`.
