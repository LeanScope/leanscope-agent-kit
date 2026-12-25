// Content rules for the kit's own prose: what the skills must no longer teach.
//
// A Chain of Responsibility: every line of the checked Markdown files is handed to each rule in
// turn. A rule that recognises its forbidden wording, and finds no reason to allow it in the line's
// block (the paragraph or list item around it), reports the line. A new lesson = one rule object.
// Regex over prose is deliberate: the thing guarded is the wording itself.
//
// Each rule:
//   id            short name, printed on failure
//   files         RegExp over the repo-relative path; only matching files are checked
//   forbidden     RegExp a line must not match …
//   allowedWhen   … unless this RegExp matches the block, or this function ({ line, block, file })
//                 returns true
//   useInstead    what to write instead, printed on failure
//   deprecatedRow text that must occur in skills/model-a-choreo/reference/deprecated.md, so the
//                 table authors read and this guard cannot drift apart

const ALL = /^(skills\/.*\.md|examples\/.*\.md|AGENTS\.md|README\.md)$/;
const SKILLS = /^skills\/.*\.md$/;

/** Words that make a sentence a warning or a history note instead of advice. */
const NEGATION = /\b(never|not|no longer|don['’]t|do not|removed|retired|gone|ignored?|ignores|deprecated|instead|wipes|replaces the whole row|unused|old)\b/i;

const HISTORY = /\b(removed|retired|gone|obsolete|deprecated|no longer|replaced|never|unused)\b/i;

const mentionsFacetOrWorker = (block) => /\b(facet|form|worker|function)s?\b/i.test(block);
const needFirst = /\b(need\s+first|on\s+the\s+need|to\s+the\s+need|the\s+need\s+owns|need['’]s\s+(form|edge)|without\s+a\s+need|has\s+no\s+need|no\s+need)\b/i;

export const RULES = [
  {
    id: 'update-action',
    files: ALL,
    forbidden: /action:\s*["']?UPDATE/,
    allowedWhen: /\b(never|wipes|replaces the whole row)\b/i,
    useInstead: 'Omit `action` on create and update (write rule 1); mention UPDATE only to forbid it.',
    deprecatedRow: 'Send `action: "UPDATE"`',
  },
  {
    id: 'equipments-key',
    files: ALL,
    forbidden: /\bequipments?\b/i,
    allowedWhen: ({ block, file }) =>
      (file.endsWith('write-rules.md') && /^\s*12\./m.test(block)) ||
      /\b(write )?rule 12\b/i.test(block) ||
      /\bdeprecated\b/i.test(block),
    useInstead: 'Say "resource". Only a write uses the input key `equipments`; cite write rule 12 there.',
    deprecatedRow: 'Call a resource "equipment"',
  },
  {
    id: 'ask-again',
    files: ALL,
    forbidden: /\baskAgain\b|delete[sd]? the stored answer/i,
    allowedWhen: HISTORY,
    useInstead: 'A kept answer is submitted without asking; `default = {{keptInput}}` on the Inventory slot edge asks again, pre-filled.',
    deprecatedRow: '`askAgain`',
  },
  {
    id: 'obsolete-fields',
    files: ALL,
    forbidden: /\b(prototype|needingEquipment|typeRef)\b/,
    allowedWhen: HISTORY,
    useInstead: 'A kind is an `IS` relationship to a type; an attachment is a ResourceRelationship.',
    deprecatedRow: '`needingEquipment`',
  },
  {
    id: 'solved-scenario-ref',
    files: ALL,
    forbidden: /\bsolvedScenarioRef\b/,
    allowedWhen: /\b(empty|ignored?|ignores|never|not)\b/i,
    useInstead: 'The choreo that refines a need points back at it (section step, `epicUserBookletRefs`).',
    deprecatedRow: '`solvedScenarioRef`',
  },
  {
    id: 'loop-in-line',
    files: ALL,
    forbidden: /\bline`?:?\s*["“][^"”]*\bloop\b\s+(to\s+)?`?[A-Za-z]?\d/i,
    allowedWhen: NEGATION,
    useInstead: 'Never write "loop" plus an id into a `line`; a loop is the need\'s `revisitingScenarioStepRefs`.',
    deprecatedRow: '"loop" followed by an id',
  },
  {
    id: 'step-first-attachment',
    files: ALL,
    forbidden: /ownerRef`?\s*[=:]\s*`?(the )?step\b|ownerRef:\s*S\d|attached to (the|a) step|attach(es|ed)? it to a step|attached to a step/i,
    allowedWhen: ({ block }) => !mentionsFacetOrWorker(block) || needFirst.test(block),
    useInstead: 'When the step has a need, attach the facet or worker to the need (`ownerRef` = the UserStory); only a step without a need owns it.',
    deprecatedRow: 'Attach a facet or worker to a step that has a need',
  },
  {
    id: 'predicate-less-attachment',
    files: ALL,
    forbidden: /\bno predicate\b|plain attachment needs\s*$|plain attachment needs none/i,
    allowedWhen: /\bnever\b.*\bno predicate\b|\bwithout (a )?predicate\b.*\bcounts as\b/i,
    useInstead: 'Attach with `predicate: REFERENCES`; an edge without predicate to a type counts as `IS`.',
    deprecatedRow: 'Leave an attachment without predicate',
  },
  {
    id: 'references-for-subtype',
    files: ALL,
    forbidden: /REFERENCES[^.\n]*\(inheritance/i,
    allowedWhen: () => false,
    useInstead: 'A sub-type points at its parent type with `IS`; only an instance parent (a parent theme) uses `REFERENCES`.',
    deprecatedRow: '`REFERENCES` to a parent type',
  },
  {
    id: 'auto-transition-every-step',
    files: ALL,
    forbidden: /waits for Continue at every step/i,
    allowedWhen: () => false,
    useInstead: '`autoTransition = false` holds only the moves the engine makes on its own, not a move right after a submit or pick.',
    deprecatedRow: '`autoTransition = false` holds every step',
  },
  {
    id: 'repos-channel',
    files: ALL,
    forbidden: /\bquery_repository\b|\/mcp\/repos\b|`repos` channel/,
    allowedWhen: HISTORY,
    useInstead: 'The `repos` channel is retired (MCP server 0.16.0): use `leanscope-graphql` (`query_graphql`).',
    deprecatedRow: '`repos` channel',
  },
  {
    id: 'recorded-session-types',
    files: SKILLS,
    forbidden: /\btype[: ]+`?Conversation\b/,
    allowedWhen: /\bSession\b/,
    useInstead: 'Recorded sessions are `type: Session` (server ≥ 0.179) and older `Conversation`: filter choreos by `type: Choreo`.',
    deprecatedRow: 'type `Conversation` only',
  },
  {
    id: 'missing-type-dead-end',
    files: ALL,
    forbidden: /needs? (it|them) distributed|\b(type|one)\b[^.]*\bis missing, stop\b/i,
    allowedWhen: /catalog_preview_distribution/,
    useInstead: 'A missing platform type comes from the catalog: preview, ask the user, distribute (data-model.md, *A type is missing*).',
    deprecatedRow: 'Stop at a missing platform type',
  },
];

/** The list item, table row or paragraph a line belongs to. */
export function blockAt(lines, index) {
  const starts = (l) => /^\s*$/.test(l) || /^\s*(#{1,6}\s|\d+\.\s|[-*]\s|\||```)/.test(l);
  if (/^\s*\|/.test(lines[index])) return lines[index];
  let from = index;
  while (from > 0 && !starts(lines[from]) && !/^\s*$/.test(lines[from - 1])) from--;
  let to = index + 1;
  while (to < lines.length && !starts(lines[to])) to++;
  return lines.slice(from, to).join('\n');
}

/** A section that lists what not to do (a "Never" list) names the forbidden wording on purpose. */
const WARNING_HEADING = /^#{1,6}\s+(Never|Don['’]t)\b|^#{1,6}\s.*\bdeprecated\b/i;

/** Files that are the list of forbidden wording themselves. */
const EXEMPT = /(^|\/)deprecated\.md$/;

/** Every violation in one file's text: [{ file, line, id, text, useInstead }]. */
export function check(file, text, rules = RULES) {
  if (EXEMPT.test(file)) return [];
  const lines = text.split('\n');
  const found = [];
  let inWarning = false;
  lines.forEach((line, i) => {
    if (/^#{1,6}\s/.test(line)) inWarning = WARNING_HEADING.test(line);
    if (inWarning) return;
    for (const rule of rules) {
      if (!rule.files.test(file) || !rule.forbidden.test(line)) continue;
      const block = blockAt(lines, i);
      const allowed = typeof rule.allowedWhen === 'function'
        ? rule.allowedWhen({ line, block, file })
        : rule.allowedWhen.test(block);
      if (!allowed) found.push({ file, line: i + 1, id: rule.id, text: line.trim(), useInstead: rule.useInstead });
    }
  });
  return found;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export const uuidsIn = (text) => [...new Set(text.match(UUID) ?? [])].map((u) => u.toLowerCase());

/** Placeholder ids the docs may use (`acme-research-1234`). */
const NEUTRAL_IDS = new Set(['1234', '4321', '12345', '123456']);

/**
 * Concrete repository ids in server names and token variables (`leanscope-<slug>-<id>`,
 * `LEANSCOPE_MCP_TOKEN_<id>`, "repository <id>"). Small ids (< 3 digits) are test fixtures.
 */
export function repositoryIdsIn(text) {
  const stripped = text.replace(UUID, '');
  const hits = [];
  const re = /leanscope-[a-z0-9]+(?:-[a-z0-9]+)*-(\d{3,})\b|LEANSCOPE_MCP_TOKEN_(\d{3,})\b|\brepository (\d{3,})\b|\/mcp\/(\d{3,})\b|repositoryId["']?:\s*(\d{3,})\b|--repository[ =](\d{3,})\b/g;
  for (const m of stripped.matchAll(re)) {
    const id = m.slice(1).find(Boolean);
    if (!NEUTRAL_IDS.has(id)) hits.push({ id, match: m[0] });
  }
  return hits;
}
