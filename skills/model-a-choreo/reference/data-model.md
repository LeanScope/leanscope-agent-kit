# Data model

All names are fields of the LeanScope UXM GraphQL API. Inspect them with `search_schema` before use
(call `get_server_instructions` once first: it returns the full guide of the graphql tools). A hit
marked deprecated names its `replacement`: follow it rather than concluding the field is missing.
Guids and parameters verified 2026-12-24 against agent server 0.216.

## Reading

- **List a choreo's steps** with `scenarioSteps(where: { scenarioRef: { eq: <scenario> } })`;
  `Scenario.scenarioStep_` can read empty.
- **List choreos**: `scenarios(where: { type: { eq: Choreo } }) { _guid title }` — `Choreo` is an enum value,
  unquoted; a scenario's name is its `title`. Recorded sessions are scenarios too:
  `type: Session` (agent server ≥ 0.179, customId `session_<token>`) and, older, `Conversation`.
- **`where` has no OR**; an unknown key fails the whole query. Use `in` with exact stored values, or
  one query per pattern. A resolved field (`…_`) takes a nested `where`, e.g.
  `image_: { fullSizePublicUrl: { exists: true } }`, never a filter on `imageRef`.
- **`guidFilter`** filters every top-level list of `uxmData`. A nested `image_` returns inline
  base64: select its URLs. Read files with `files_ { _guid name mimeType type summary }`, never
  `base64DataUrl` in a list. Uploaded files hang under their resource via `fileRefs`; a URL on a
  facet edge points at a file, it is not where the file lives.
- **Effective values**: `parameters_ { key value }` on a relationship gives what the engine uses —
  the resource's own value, inherited along `IS`, overridden on the edge. A declared parameter
  without override holds the type's description, not a value; an override that matches no declared
  parameter is a leftover.
- **Who points here**: `ownerRelationships_ { predicate owner_ { __typename … } }` on a resource.
  Read it before writing that resource's `parameters` (write rule 3).
- **Match facets by their `key`** (the override on the edge, else the facet's own), not by their
  label (`line`). A field's name is not its content: sample one non-empty value
  (`where: { f: { neq: "" } }`) before saying what a field holds. An empty array in a read says
  something about the query, not necessarily the data.
- **Cost and limits**: depth 8, 200 fields, 30 aliases, 1 MB, 15 s per query. Nesting
  `resourceRelationships_` under every item of a list is about 8× slower than one root
  `resourceRelationships(where: { ownerRef: { in: … } })` list. Split a large read, but each request
  costs about 0.4–1 s.

## Platform types — stable guids

A resource's **kind** comes from an `IS` relationship to a platform type
(`resource --IS--> type`). These type guids are the same in every LeanScope repository — but a type
only works in a repository that contains it. **Check first**:

```graphql
query { uxmData(repositoryId: <id>, guidFilter: ["f20aa3bd-0b1a-4770-89f1-bd3b5bd0fa61"]) {
  resources { _guid line parameters { _guid key value } } } }
```

A type is missing? It comes from the catalog: *A type is missing* below. Never create one by hand.

| Kind | Type guid | Use |
| --- | --- | --- |
| 🧩 Facet (a question / an output) | `f20aa3bd-0b1a-4770-89f1-bd3b5bd0fa61` | forms and outputs |
| Composite facet (a form of several) | `bf328b6b-9a11-4a7e-a38f-1ed97f4542f4` | children: `composite --HAS--> facet`, ordered by `listIndex` |
| 🍱 Inventory | `4b9b0347-8cfa-4cb2-a185-7516ab10f566` | remembered answers |
| ⚙️ Config | `8bf480b7-3eb1-490f-82e9-e41d8ceaf08d` | start / transition behaviour |
| 🦾 Worker | `dbf0ecbb-1e96-4644-9d90-a6c5930b7e5b` | call your code |
| ❓ Repository Query | `563e5a6f-4d97-4108-a4b0-3bdb1afd0fe5` | a published read: options for a picker, or an app's data (*Published queries*) |
| 🚦 Precondition | `5a7d037c-f08b-4e7a-91e0-a3f605e87d42` | keeps a choice option disabled until a facet is answered |
| 📜 Scripted Model | `d91232ac-8639-4eb5-8806-9eb08d0029ad` | a turn that says a fixed text, without a language model |
| 📱 Custom Agentic Session App | `69fff89d-52b5-40ed-ab47-b51b84a0938e` | an app: a choreo users open by its address (*Apps*) |
| 🎨 Theme | `326174a1-fb9e-4241-8d4a-f9bac7710279` | look of a session |
| 💬 Language Model | `1f484f64-5692-4af3-8b82-49ed91dd0036` | the model personas think with |
| 🎙 Realtime Model | `87551594-f7f5-4e55-8ded-fc4a0deedacb` | live voice calls |
| 📣 Speech Synthesis Model | `a2309ac1-0e06-493f-bb52-8d9c37b19407` | voices |
| ✍️ Speech Recognition Model | `2d27d940-8a15-48fb-bbe0-47ff0a51bd45` | dictation |
| 🔌 MCP Server | `8c4210d9-1cc3-43db-bdc8-b795ebc549c9` | tools of an MCP server a session may call |
| 🎯 Decision Model | `bb75192c-37fe-4811-b40b-c3ebb04f43b0` | matches a free-text reply to an option |
| Agenda | `7e68b6b0-768e-4dc7-9387-61e27f27fb87` | an interview's agenda of talking points |
| Talking Point | `f6f8546b-4d7d-4249-8221-d40f583bc692` | one point on an agenda |

A **sub-type** points at its parent type with `IS` (`💬 Language Model --IS--> 🤖 AI Model`). Ask
whether an edge's target is a type (`IS`) or an instance (`REFERENCES`) before naming it.

Prefer **attaching existing resources** (a language model, a Config, a theme the repository already
has) over creating new ones.

### A type is missing

A new repository holds no platform types. LeanScope's public catalog has them, and the catalog tools
copy them into the user's repository with the same guids. They are on the server `leanscope-catalog`,
or on the repository's own server; pass `repositoryId` to the last two unless the server is bound to
a repository.

| Tool | Use |
| --- | --- |
| `catalog_get_resources` | list the catalog; `type` (a type's guid) narrows it, e.g. to all voices |
| `catalog_get_resource` | one resource with its parameters and relationships |
| `catalog_match` | find a portrait or a voice by description (*Voices and portraits*) |
| `catalog_preview_distribution` | what distributing `resourceGuids` would do; writes nothing |
| `catalog_distribute` | does it |

1. Preview **exactly the guids that are missing**. What they need comes along by itself.
2. Show the user what would be created, name the repository, and **ask**. The user says no → write
   nothing, and say what can't be modelled without it.
3. After they agree, distribute the same guids.
4. Read them back with `query_graphql`, then continue.

| Preview says | Meaning |
| --- | --- |
| `create` | new, will be written |
| `exists-identical` | already there, nothing to do |
| `exists-differs` | already there with other content; left untouched |
| `blocked` | new, but would not work in this repository; `reason` says why |

Stop and tell the user when

- something you need is `blocked`, or is `exists-differs` and lacks what the choreo needs. Distributing
  never repairs either, unless `reason` says to try again later (the resource was deleted there a
  short while ago). A difference the choreo doesn't touch is no reason to stop;
- the outcome after writing is `incomplete` or `failed` (`created` is the good one). Distributing
  again doesn't repair `incomplete`. An `error` may name copies to delete: pass it on;
- the token is refused for its scope. It must read **and** write resources, relationships and
  resource types, for the preview too. Pass on what the message names;
- the catalog tools aren't there. Offer `leanscope-quickstart`, never a type made by hand.

After a timeout or a failed call, **preview again first**: the write may have happened.

## Scenario

| Field | Value |
| --- | --- |
| `_guid` | your UUID |
| `title` | the choreo's name |
| `type` | `Choreo` |
| `primaryActorRef` | the lead persona's `_guid` — speaks every step |

Attachments hang off the scenario as relationships with `ownerRef` = the scenario and
`predicate: REFERENCES`.

## ScenarioStep

| Field | Value |
| --- | --- |
| `_guid` | your UUID |
| `scenarioRef` | the scenario's `_guid` |
| `title` | a short label |
| `line` | the lead persona's task for this beat |
| `predecessorRefs` | steps that lead here — empty on the entry step |
| `successorRefs` | steps that follow — empty on the last step |
| `triggeringUserStoryRefs` | on a successor of a forward choice: the option (UserStory) that leads here; else empty. Never for loops |

Leave `actorSymbolRef` empty: the scenario's lead persona speaks. Do not write `actions`,
`questions`, `visuals` or `activeSuccessorRef` — sessions write those.

## Persona

`_guid`, `name` (required), `instructions`, `quote`, `motivations: [{description}]`,
`frustrations: [{description}]`, `profile`, `sociodemographicInfo: [{key, description}]`.

## UserStory (a need)

| Field | Value |
| --- | --- |
| `_guid` | your UUID |
| `originScenarioRef` / `originScenarioStepRef` | the scenario / step where it is raised |
| `actorRef` | a persona `_guid` (an AI participant) — or **omit it** for the human |
| `userNeed` | the need, phrased as one: "Die Person möchte …" / "The user wants to …" — also for a choice option |
| `revisitingScenarioStepRefs` | the loop: steps that ask this need again, then continue one step past its origin (`concepts.md`, *Loops*) |

An **epic** (a need another choreo refines) gets no extra field here: the other choreo points back
at it with a section step (`isSection: true`, `epicUserBookletRefs` = [the need]), see *Hubs* below.
Leave `solvedScenarioRef` empty; the agent server ignores a forward link to another choreo.

A **human need always gets an input facet** attached (`ownerRef` = the need,
`predicate: REFERENCES`). For free text that is a Message facet — see below. Workers and functions
around the need hang off the need too.

## Facets — questions and outputs

A facet is a resource (`line`, `parameters: []`) plus its kind binding
`facet --IS--> f20aa3bd-…` whose `parameterOverrides` hold its keywords. Every keyword is addressed by
the **parameter guid** the Facet type declares; values are strings.

**Message facet** (free text): first look for one the repository already has — a facet whose `key`
is `message` (set in its `IS` binding's `parameterOverrides`, or in older repositories in its own
`parameters`) — and attach that. Otherwise create one:
`line: "Message"`, keywords `key = message`, `type = string`, `minItems = 1`, `maxItems = 1`
(optionally `title`, `format = textarea`, `maxLength`).

| Keyword | Parameter guid | Meaning |
| --- | --- | --- |
| `key` | `908c5d0a-9ce1-404e-966e-0098ad54b072` | the field's name in the answer |
| `type` | `f30b7288-57d6-48e9-a3d0-fad2e96e0c9a` | `string`, `number`, `integer`, `boolean` |
| `title` | `e1f7a3c0-0001-4b10-9c21-fa5e0d7b1001` | label |
| `description` | `e1f7a3c0-0002-4b10-9c21-fa5e0d7b1002` | help text / the question |
| `required` | `5428e579-456c-411f-a94f-43c407483977` | `"true"` |
| `readOnly` | `4185537d-ccbf-4b0e-9a61-d5e373c191ac` | `"true"` = an OUTPUT (shown, not asked) |
| `default` | `3fe976a9-c61b-4f8e-9848-25e64ec07698` | starting value; for an output, the value shown |
| `minItems` | `c45cb6f1-7a96-4159-b032-358a8dae5032` | `maxItems = "1"` → one value; more → a list |
| `maxItems` | `65e0e3ca-0312-4e91-ae54-dd4d8eedf018` | |
| `enum` | `e1f7a3c0-0007-4b10-9c21-fa5e0d7b1007` | fixed options: a JSON array, e.g. `["yes","no"]` |
| `format` | `e1f7a3c0-0003-4b10-9c21-fa5e0d7b1003` | `email`, `uri`, `textarea`, `markdown`, `data-url` (upload), `password` |
| `contentMediaType` | `e1f7a3c0-0004-4b10-9c21-fa5e0d7b1004` | with `data-url`: e.g. `image/*`, `text/markdown` |
| `minLength` / `maxLength` | `b9f0537d-fc70-4180-9c38-7a8046635789` / `793bb075-66b8-47c5-adc3-2569398c0688` | |
| `minimum` / `maximum` | `e1f7a3c0-0008-4b10-9c21-fa5e0d7b1008` / `e1f7a3c0-0009-4b10-9c21-fa5e0d7b1009` | |
| `pattern` | `e1f7a3c0-0006-4b10-9c21-fa5e0d7b1006` | regular expression |
| `examples` | `e1f7a3c0-0013-4b10-9c21-fa5e0d7b1013` | sample answers offered as suggestions: a JSON array; apps show a task's examples as example questions |

**Attach** a facet with a relationship `ownerRef` = the need (UserStory) that asks it,
`resourceRef` = the facet, `predicate: REFERENCES`. Only a step without a need owns its form itself
(`ownerRef` = the step); the scenario owns questions asked before the first step. Overrides on that
attaching edge vary the facet for this use only (e.g. a different `key`). Bind one facet to one
owner once: a second binding of the same facet to the same owner is silently dropped — use two facet
resources.

**Options from data** (labels, portraits, the rows of another list) come from a ❓Query:
`facet --REFERENCES--> query`. See *Published queries*.

## Inventory

```
Scenario  --REFERENCES--> Inventory
Inventory --IS-->         4b9b0347-8cfa-4cb2-a185-7516ab10f566
Inventory --REFERENCES--> Facet          one per question to remember (a "declared slot")
```

Only declared questions are kept across sessions. Mode: override `slotFillingMode`
(`aaf05ea1-f768-46d8-b54e-9a466ededc0b`) on the Inventory's `IS` binding — `overwrite` (default: keep
the latest) or `collect` (keep every session's answer, never pre-fill). Stored answers are written by
sessions; do not hand-write them unless the user wants a pre-filled value.

**What a kept answer does next time** is set per slot, on the slot edge `Inventory --REFERENCES--> facet`:

| Slot edge | Answer kept | Nothing kept |
| --- | --- | --- |
| no `default` override | submitted without asking | asked, empty |
| `default` (`3fe976a9-c61b-4f8e-9848-25e64ec07698`) = `{{keptInput}}` | asked, pre-filled with the kept answer | asked, empty |

An override on an edge addresses a parameter of the edge's **target** (here the facet's `default`).
The kept answer is shared by everyone who runs the choreo: it is the last kept answer, not the user's
own. Before re-pointing a choreo at another Inventory, check the workers for guids they derive from
the Inventory's guid: those move too.

## Published queries

A ❓Query is a GraphQL document stored as data. A session runs it by its `_guid` and never sends its
own document, so the author decides what a session (or an app) may read.

```
query    --IS-->         563e5a6f-…  (❓Repository Query)   overrides: key, targetRepository
query    --HAS-->        facet       readOnly = "false"     one per GraphQL variable (its `key` = the variable)
query    --HAS-->        facet       readOnly = "true"      the row type; its `key` = the list's name in the answer
row facet --HAS-->       child facets                       the row's fields
choreo   --REFERENCES--> query       (or a bundle that HAS several queries)   makes it readable
```

- **The document** is the query resource's `description`: one fenced ` ```graphql ` block, with a
  sentence above it saying what it returns. Declare `$repositoryId: Int!`; the server always fills
  it.
- **Name it after the data it reads** (`❓Steps of a scenario`, key `recording-steps`), never after
  a screen: another client may build another UI on the same query.
- **`key`** (`edbbd4f4-58a5-4de3-b0a3-1bb77f237287`, on the `IS` edge, or on the bundle's `HAS` edge)
  is how an app finds the query among the session's linked resources. Without a `key` or a
  `customId` it is listed with an empty key, and an app cannot find it.
- **`targetRepository`** (`dda81c2e-c46a-49fe-a1fe-2f5a1b27572b`): `choreo` (default) reads the
  choreo's repository; `session` reads the repository the session is recorded in. In an app with
  `sessionScope = account` that is each user's own account repository, not the app's: data the app
  itself holds needs `choreo`.
- **Read shape for speed:** relationships of many owners as one root list
  (`resourceRelationships(where: { ownerRef: { in: $owners } })`), never nested under each step;
  their targets once by `_guid: { in: $guids }`. Split a large read into several small queries
  (each request costs about 0.4–1 s).
- **A bundle**: one resource that `HAS` several queries, attached once. Only members that are
  Queries become readable, and nothing below them.
- **A picker from a query**: the input facet `REFERENCES` the query. The row's child facets fill the
  options: `format = uuid` → the submitted value, a plain `string` → the label,
  `contentMediaType = image/*` → the image, `format = date-time` → a second line.
- **A variable bound to an Inventory**: the variable facet `REFERENCES` a 🍱 Inventory (mode
  `overwrite`). The server fills it with the entity references that Inventory keeps under the
  variable's `key`, on every run; a caller cannot set it. That is how a picker offers only what
  another choreo kept (e.g. the recordings an editor released). Nothing kept → an empty list, and
  the picker stays a picker with one disabled option.

## Hubs: epics, preconditions, scripted turns

```
hub step H   successorRefs = [H], predecessorRefs = [H]       the hub asks again after each task
need N       originScenarioStepRef = H, no actorRef               no link to T: T points back at N
task choreo T  head step S: isSection = true, empty title/line, no actor, epicUserBookletRefs = [N]
             S.successorRefs = [T's first real step]             the session enters T at S
need N --REFERENCES--> precondition P                         optional: N is disabled until …
P      --IS-->         5a7d037c-…  (🚦 Precondition)
P      --REFERENCES--> facet F                               … the session has answered F
choreo or step --REFERENCES--> scripted model S               override text (6408f131-fc90-4be3-99c2-0d6ab746a672)
S      --IS-->         d91232ac-…  (📜 Scripted Model)
```

- Several preconditions on one need are ANDed. `state` (`5872e0ad-c634-45a6-a0e9-a7f09c4daeb5`) is
  `answered`, the default and the only state.
- A 📜 Scripted Model attached to the scenario scripts every step; attached to a step, only that
  step. The turn says the attaching edge's `text`, else the step's `line` **verbatim**, so write
  that `line` as the words to say, not as an instruction.
- A task choreo is an ordinary choreo; reaching its last step returns the session to the hub. **A
  step that asks something needs a successor** (a form on a last step is never asked), so end a task
  with a closing step (empty `line`) after the step that asks, e.g. a boolean `back` facet a client
  submits to leave the task.

## Apps

An app is a resource that `IS` 📱 Custom Agentic Session App (`69fff89d-…`). Users open it by its
address; the server starts or resumes a session of its entry choreo. Values are overrides on that
`IS` edge:

| Parameter | Guid | Value |
| --- | --- | --- |
| `choreoScenarioGuid` | `39357c06-57cb-4c56-ae66-bcc09fe6ac96` | the entry choreo (required), in the app's repository |
| `openIn` | `1ec22e84-d70f-4bc9-a985-439143797b7e` | `tab` (default) or `embedded` |
| `sessionScope` | `c12fb178-8cc2-4d73-9b6d-fad1daa3f9d2` | `fresh` (default): every launch is a new session; `account`: one session per signed-in user, resumed on every launch |
| `sessionIdleTimeoutInMinutes` | `c94dc763-068a-4437-a053-20e0f9417e15` | end the session this long after the latest launch (the record stays; the next launch resumes it); empty or `0` = never |
| `supportMode` | `4a878371-a50f-4d4b-8ad1-d8290351dee0` | `reactive`, `proactive` or `dev`: put on the app's address as `&supportMode=` (how the support widget accompanies the session); empty or `off` = none |

- The app's **title** is its `line`; its **name on URLs** is its `customId` (lowercase words with
  `-`, e.g. `reviews`); without one, its `_guid` is used. There is no `name` parameter any more.
- **Give the choreos a `customId` too** (`main`, `play-recording`): a launch can name a task by it,
  and the address shows it. A customId only has to be unique among the choreos the app can run.
- **The app brings its theme**: a relationship from the app resource to the Theme (`REFERENCES`,
  like a choreo's theme edge). In the app's session it is the theme of every choreo and step that
  has none of its own, the hub's tasks included. **Leave a hub app's choreos without a theme**, so
  the app is the one place.
- **The app brings its Config** the same way (agent server 0.209.0): a relationship from the app
  resource to a Config (`REFERENCES`), with the app's overrides on that edge. In the app's session
  it is the Config of every choreo without one of its own. **Leave a hub app's choreos without a
  Config** too; attach one to a choreo only to differ from the app.
- **The page** is the `--uiBaseUrl` (`007cf18d-0ddd-42dc-8f6a-b9fbef5c9457`) of the app's theme, as
  an override on the app's theme edge, used verbatim (full address, trailing slash; never
  `localhost` in a shared repository — `style-a-choreo`). A running choreo whose own theme states a
  `uiBaseUrl` opens there instead. The server adds the address:
  `<uiBaseUrl>?repo=<id>&app=<app ref>&choreo=<running choreo ref>&sessionToken=…`. Without a
  `uiBaseUrl` the app opens in the agent server's own UI. Never put `theme=` on a URL: a
  session wears the theme it is bound to.
- `POST /api/v1/apps/<app ref>/launch` `{ repositoryId, overrides: { choreo: <ref> } }` launches it,
  optionally straight into a task the entry offers as an epic. The kit authors apps; it does not
  launch them (`run-a-choreo` runs the entry choreo directly).

## Config and Theme

Moved to skill `style-a-choreo`, `reference/theme-and-config.md`: which one to use (Config = the
flow, Theme = the look), their guids and parameters, deriving a theme from the Default Theme, a
theme per step, and `uiBaseUrl`.

## Models, voice, theme

Attach existing resources to the scenario (`predicate: REFERENCES`): a 💬 Language Model (the first one is used),
a 🎨 Theme (see `style-a-choreo`), a 🎙 Realtime Model on a step for a
live call (override `maxCallMinutes` `3c20a820-c7ee-4a8e-a39a-005e0dfbaca6`, default 30). A persona's
voice: relationship `persona → speech synthesis model` (or a voice resource).

### Voices and portraits

Use what the repository has first. Otherwise `catalog_match` finds one in the catalog: `type` = 🗣️
Voice `84659069-0850-4367-a981-5565556a85f7` or Portrait `4d178826-713a-42c5-8f22-214eb2459434`,
`query` = the person in a few words ("calm woman in her fifties"). It **always returns the closest
entry, even a poor one**: check that its name, description and tags fit, and show the user the
choice.

- **Voice**: distribute the entry's `guid` (*A type is missing*: preview, ask, distribute). Its type
  and speech model come along. Then attach it: `persona --REFERENCES--> voice`, without overrides, as the
  voice id sits on the voice itself. Speaking needs the key of the model's vendor.
- **Portrait**: nothing to distribute. Write the entry's `url` as the persona's `imageRef`; sessions
  show it as it is.

### Gemini (Google) models

A model's vendor and model id sit on its `IS` edge to its type, as parameter overrides: vendor
`4f4ce5db-5825-46fd-aee4-d330dc4a1b06`, key `2a7a3739-46c6-4421-81a3-fc758f784e8c`. A vendor named
`Google`, `Gemini` or `Google Gemini` runs on the user's `LEANSCOPE_GOOGLE_API_KEY`.

First look for a model the repository already has with vendor Google, and attach that. If there is
none, create these resources. Use exactly these guids: every repository then has the same ones, and
a second write corrects the first instead of adding a copy.

| Model (`line`) | `_guid` | Type (`resourceRef`) | `IS` edge `_guid` | key |
| --- | --- | --- | --- | --- |
| Gemini 3.8 Flash | `82ab2405-73da-535a-9718-ae72e603ab09` | 💬 Language Model | `644a90f6-89d1-52a9-ada1-25c7b7bfc63c` | `gemini-3.8-flash` |
| Gemini 3.5 Flash-Lite | `b5753e3c-907c-54fb-8f77-8c182efcf314` | 💬 Language Model | `381e7bf8-7150-55dc-87a9-89b2d584d801` | `gemini-3.5-flash-lite` |
| Gemini 3.8 Flash-Lite TTS | `f74e8dac-1ee2-5880-9d58-3fe1ad1a11d1` | 📣 Speech Synthesis Model | `0744d9d2-aaa1-52eb-9e57-c537ee45f5c1` | `gemini-3.8-flash-lite-tts` |
| Gemini 3.5 Transcribe | `551236be-b79e-50d2-a849-aa6cffe6d514` | ✍️ Speech Recognition Model | `68cefc24-fe1a-5d94-96ab-75d3bf534e87` | `gemini-3.5-transcribe` |

Each model is a resource with only `_guid` and `line`, plus one relationship: `ownerRef` = the
model, `resourceRef` = its type's guid (table above), `predicate: "IS"`, `parameterOverrides`
vendor = `Google` and key = the model id. Write the overrides complete: keep any overrides already
on an existing edge. Create only the models the choreo needs. Before writing, check that the
🤖 AI Model type `2df64634-6fef-43b9-addc-9d0780fef28a` and the model's type exist in the
repository; a missing one comes from the catalog (*A type is missing*).

Then attach the model like any other: a 💬 Language Model to the scenario or persona, the TTS model
to a persona as its voice. The voice goes on that persona edge as `voiceId`
(`94896ee6-bf6c-46a1-b404-e872365ef034`) = a Gemini prebuilt voice name (`Kore`, `Puck`, …). Live
voice calls (🎙 Realtime Model) are OpenAI only for now.

## Worker

`worker --IS--> dbf0ecbb-…`, overrides on that `IS` edge:

| Parameter | Guid | Value |
| --- | --- | --- |
| `workersDispatcherUrl` | `90c5e634-f36a-4b29-8676-a9ecd8db4a83` | your worker's public URL |
| `waitForCompletion` | `8e55b536-2d9f-467c-844a-99e73e3ca8dd` | `"false"` = do not wait for the response |
| `requiresChoreoCopy` | `eed8c7a6-1136-40c0-bd81-35b42734e43f` | `"true"` if the worker inserts steps |

The worker resource's own `parameters` (each with a stable `_guid`) declare its arguments: `key` =
argument name, `value` = a description. Attach it (`predicate: REFERENCES`) to the need whose answer
should fire it — or, on a step without a need, to the step; the arguments are overrides on that
attaching edge, addressed by those parameter guids. See skill `write-a-worker`.
