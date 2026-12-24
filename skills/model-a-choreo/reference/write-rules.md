# Write rules — mandatory

The LeanScope API will let you destroy data. These rules keep it from happening.

1. **Omit `action` on every create and update.** With a `_guid`, the backend creates the row or
   merges into it field by field; fields you do not send stay as they are.
   **Never send `action: "UPDATE"`**: it replaces the whole row, and every field you did not send —
   including ones you cannot read back — is set to null.
2. **A supplied array replaces the stored one completely**: `parameters`, `parameterOverrides`,
   `successorRefs`, `predecessorRefs`, `triggeringUserStoryRefs`, `revisitingScenarioStepRefs`,
   `epicUserBookletRefs`, a persona's `motivations`, `frustrations` and `sociodemographicInfo`.
   Read the **live** array, change it, send it whole — never re-send a copy from your notes. Leaving
   an entry out deletes it; afterwards check every value you removed.
3. **Keep parameter `_guid`s.** When you re-send a `parameters` array, send every parameter's existing
   `_guid`. Overrides address parameters by `_guid`; a parameter re-written without its guid silently
   unhooks every override pointing at it. Reads sometimes return `_guid: null` — then stop and ask.
   **Writing a resource's `parameters` clears the `parameterOverrides` on every relationship that
   points at it.** Read those edges first (`ownerRelationships_` on the resource, see
   `data-model.md`), and check them again after the write.
4. **An empty string is a value.** To leave a field alone, omit it; `""` overwrites it.
5. **Choose `_guid`s yourself** (RFC UUIDs; the tool rejects anything else before sending) and reuse
   them on a retry — that makes writes repeatable. The apply result names the `action` per entity:
   an `update` where you meant a create means the guid already existed.
6. **`parameterRef` is the target parameter's `_guid`** (usually a platform type's guid from
   `data-model.md`) — not its key.
7. **Write in dependency order**, one mutation each: personas, resources and scenario → steps and
   user stories → relationships. **Preview each** (`preview_repository_changes`) before applying it.
   A payload holds at most 100 entities, 10 collections and 250 KB: split a large choreo. Preview
   ids are synthetic, and the backend accepts a `*Ref` to nothing — check that every target exists.
8. **Link steps both ways**: `successorRefs` on the earlier step AND `predecessorRefs` on the later.
9. **Predicates — always write one.** An edge without predicate to a type counts as `IS`.
   - `IS` declares what a resource is: one edge to its type, with the type's values as overrides on
     it. A **sub-type points at its parent type with `IS`** too ("X is a Y" is one `IS` edge, never
     `IS → type` plus `REFERENCES → base`).
   - `REFERENCES` is a pointer to an **instance**: an attachment (a facet on a need, a worker, a
     Config, a model), an Inventory slot, options, a parent theme. Attach with `REFERENCES`, never
     with `IS`.
   - `HAS` is custody / composition (a composite's fields, a query's facets).
   Before naming an edge, ask whether its target is a type (`IS`) or an instance (`REFERENCES`).
10. **Delete** only on request: `{ _guid, action: "DELETE" }` — relationships first, then resources,
    then steps and user stories, then the scenario. Nothing cascades.
11. **Read back after writing.** A write the backend accepted is not proof it was stored. An apply
    is not atomic: on outcome `indeterminate`, read the affected entities back and never retry
    blindly.
12. **Resources: read `resources`, write `equipments`.** Every read uses the list `resources`
    (`equipments` is deprecated there). Every write in these skills uses `inputMode: "references"`
    (refs are `_guid`s), and there a resource must go under the input key `equipments`: under
    `resources` the backend stores nothing and reports no error (`resourcesMutated: null`, outcome
    `indeterminate`). It is the same entity; "equipment" is only the old wire name. (In
    `inputMode: "resolved"` a `resources` write is stored, but its result still reads `null`; only a
    read-back tells.) Checked by apply and read-back on 2026-12-16.
13. **A relationship means (owner, resource, predicate).** Reuse the existing edge's `_guid`; never
    copy an edge by guid into another repository (it creates a second binding). Before deleting a
    "duplicate", compare what each one holds. `childEntities` is not writable: containment is an edge.
14. **A guid handed to you is a claim about a kind.** Check what it is in this repository before
    building on it, and report the ones you cannot identify. If a guid is absent, search by name too.
    An identifier in the user's example shows a shape, not a value to write: never invent a `customId`.
15. **Don't extend shared types for one choreo.** Never add a parameter to a platform type to serve
    one choreo; use native fields (`line`, `description`, `descriptionFormat`, `imageRef`,
    `fileRefs`, `tags`) or a concrete resource. Before declaring any new parameter, check whether an
    existing keyword of the edge's target plus a variable already says it (a kept answer is
    `default = {{keptInput}}`, not a new switch). A parameter missing from a type may have been
    deleted on purpose: report it, don't restore it.
16. **Look before you design.** Before inventing storage for a domain object (a comment, a note, a
    tag), query for a resource type that already means it, and ask which component owns it (choreo,
    app, LeanScope classic). Name new data in English unless the user asks otherwise.
