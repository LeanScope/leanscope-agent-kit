# Don't — and what to do instead

Patterns that used to work, never worked, or break something quietly. `model-a-choreo` must not
write them, and `review-a-choreo` reports every one it finds in an existing choreo. The kit's own
tests check its prose against this list (`scripts/content-rules.mjs`), so a row here and the guard
there stay in step. Verified 2026-12-24 against agent server 0.216.

## Writing

| Don't | Do instead | Why |
| --- | --- | --- |
| Send `action: "UPDATE"` | Omit `action` on create and update | It replaces the whole row; every field you did not send becomes null (write rule 1) |
| Send a partial array (`parameters`, `parameterOverrides`, `successorRefs`, …) | Read the live array, change it, send it whole | A supplied array replaces the stored one (write rule 2) |
| Re-write a resource's `parameters` without reading the edges that point at it | Read `ownerRelationships_` first, check them after | The write clears the overrides on every incoming edge (write rule 3) |
| Call a resource "equipment" | Say "resource"; only a write uses the input key `equipments` | It is the old wire name, kept only as that input key (write rule 12) |
| Use `needingEquipment`, `prototype` or `typeRef` | A ResourceRelationship; a kind is an `IS` edge | Obsolete channels; the engine reads relationships |
| Copy a relationship by guid into another repository | Reuse the edge that exists there, or create a new one | A second binding of the same owner, resource and predicate (write rule 13) |
| Stop at a missing platform type, or create it by hand | Distribute it from the catalog, after the user agreed (`data-model.md`, *A type is missing*) | Types keep the same guid and parameters in every repository; only a distribution preserves them |
| Add a parameter to a platform type for one choreo | Native fields, an existing keyword plus a variable, or a concrete resource | Shared types serve every choreo (write rule 15) |

## Edges and predicates

| Don't | Do instead | Why |
| --- | --- | --- |
| Leave an attachment without predicate | `predicate: REFERENCES` | An edge without predicate to a type counts as `IS` |
| Attach with `IS` | `REFERENCES` | `IS` declares what a resource is |
| `REFERENCES` to a parent type, or `IS → type` plus `REFERENCES → base` | One `IS` edge to the parent type, overrides on it | A sub-type is its parent's kind; `REFERENCES` is for instance parents (a parent theme) |
| Attach a facet or worker to a step that has a need | Attach it to the need (`ownerRef` = the UserStory) | A step-owned form makes every option of the step drop its own form; the need's form travels with it |
| Bind the same facet twice to one owner | Two facet resources | One of the two bindings is silently dropped |

## Flow

| Don't | Do instead | Why |
| --- | --- | --- |
| Write "loop" followed by an id into a step's `line` | The need's `revisitingScenarioStepRefs` | The engine reads "loop" plus an id as a jump instruction |
| Build a loop with a `successorRefs` entry pointing back, or with `triggeringUserStoryRefs` | The need's `revisitingScenarioStepRefs` | Only a hub step may be its own successor |
| Put a form on a choreo's last step | End with a closing step that asks nothing | A form on the last step is never asked |
| Link an epic forward with the need's `solvedScenarioRef` | The refining choreo points back: a section with `epicUserBookletRefs` = [the need] | Ignored since agent server 0.205.0 |
| Let a task rely on another task's answer | Keep the answer in the entry choreo's Inventory | A later task does not see an earlier task's answers |
| Ask a task question without `back` | Offer `back` on every question a task asks, its first included | Otherwise the user cannot leave the task |
| Infer a loop's or branch's destination from a user's sketch | Ask, showing the candidate paths | A sketch rarely says where a loop returns |
| Offer a choice option nobody can pick (no successor names it in `triggeringUserStoryRefs`, no section refines it) | Give the option its successor or its refining choreo | It loads but can never be chosen (agent server lint `InertChoiceRule`) |
| Route a need through `triggeringUserStoryRefs` to a step that another step also reaches as a plain successor | Keep a triggered successor exclusive to its choice | The flow can reach it without the need ever being chosen (`NonExclusiveTriggerTargetRule`) |
| Let two epics at one step lead into the same choreo, or a chain of epics lead back to its start | One epic per refining choreo; no cycles | `DuplicateEpicRouteRule`, `EpicCycleRule` |
| Expect `autoTransition = false` holds every step | It holds only the moves the engine makes on its own | A submit or a pick still moves on at once |

## Content

| Don't | Do instead | Why |
| --- | --- | --- |
| Write a `line` in the first person, as a result, or as a request to the user | An imperative instruction to the persona ("Ask …", "Tell …") | The `line` is the actor's task |
| Phrase `userNeed` as an instruction or a label | The need: "The user wants to …" / "Die Person möchte …" | The session phrases questions and options from it |
| Leave a human need without its input facet | Attach a facet (a Message facet for free text) | Without it the need asks nothing |
| Put a condition about the answer on the step that asks | Put it on the successor | Only the successor sees the answer |
| Repeat one behavioural rule on persona, every `line` and the need | Say it once, where it applies | It turns into a verbal tic |

## Remembering answers

| Don't | Do instead | Why |
| --- | --- | --- |
| Set `askAgain`, or tell the user to delete a stored answer to ask again | `default = {{keptInput}}` on the Inventory slot edge | `askAgain` is gone since agent server 0.215.0 |
| Set the Config's `keepInputs` | Attach an Inventory and declare its slots | No longer read; logged as a leftover |
| Remove the Inventory slot edge because the need already has one | Keep both edges | The need's edge asks, the slot edge keeps |

## Apps, themes, queries

| Don't | Do instead | Why |
| --- | --- | --- |
| Leave a `localhost` `uiBaseUrl` on a theme edge in a shared repository | Reset it before handing over | Everyone who launches the app is sent to their own machine |
| Put `theme=`, a session token or the retired App `name` into an app's address | The app's `customId`; the session wears its bound theme | Retired or unsafe |
| Leave a published query without `key`, or name it after a screen | A `key` named after the data | An app finds the query by its `key` |
| Rename a choreo `customId` or a facet `key` an app uses | Keep them; add new ones | Apps bind to `customId`s and `key`s, not guids |

## Tools and reading

| Don't | Do instead | Why |
| --- | --- | --- |
| Use the `repos` channel or `query_repository` | `leanscope-graphql` (`query_graphql`) | Retired in MCP server 0.16.0 |
| Filter recorded sessions by type `Conversation` only | Filter choreos by `type: Choreo` | Recordings are `type: Session` since agent server 0.179, older ones `Conversation` |
| Read `Scenario.scenarioStep_` to list steps | `scenarioSteps(where: { scenarioRef: { eq: … } })` | The nested list can read empty |
| Write `or` / `$or` in a `where` | `in`, or one query per pattern | There is no OR; the query fails |
