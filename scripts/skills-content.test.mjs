// Guards the kit's own prose (skills, examples, AGENTS.md, README.md) against what it must no longer teach. Zero dependencies:
// `node --test 'scripts/**/*.test.mjs'`. The rules live in scripts/content-rules.mjs.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RULES, check, repositoryIdsIn, uuidsIn } from './content-rules.mjs';
import { KIT_GUIDS, SERVER_GUIDS } from './content-rules/known-guids.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');

/** Tracked files plus new, unignored ones; `tasks/` is gitignored and never listed. */
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && existsSync(join(root, f)));

const prose = files.filter((f) => RULES.some((r) => r.files.test(f)));
const DEPRECATED = 'skills/model-a-choreo/reference/deprecated.md';

const report = (hits) =>
  hits.map((h) => `${h.file}:${h.line} [${h.id}] ${h.text}\n    → ${h.useInstead}`).join('\n');

test('the skills teach nothing the content rules forbid', () => {
  const hits = prose.flatMap((f) => check(f, read(f)));
  assert.equal(hits.length, 0, `\n${report(hits)}\n`);
});

test('every content rule has its row in deprecated.md', () => {
  assert.ok(existsSync(join(root, DEPRECATED)), `${DEPRECATED} is missing`);
  const table = read(DEPRECATED);
  const missing = RULES.filter((r) => !table.includes(r.deprecatedRow)).map((r) => `${r.id}: "${r.deprecatedRow}"`);
  assert.deepEqual(missing, [], `rows missing from ${DEPRECATED}`);
});

test('every guid in the skills is a known platform or kit guid', () => {
  const known = new Set([...Object.keys(SERVER_GUIDS), ...Object.keys(KIT_GUIDS)]);
  const unknown = files
    .filter((f) => /^skills\/.*\.md$/.test(f))
    .flatMap((f) => uuidsIn(read(f)).filter((g) => !known.has(g)).map((g) => `${f}: ${g}`));
  assert.deepEqual(unknown, [], 'not in scripts/content-rules/known-guids.mjs: check it against the server');
});

test('no concrete repository id in a server name, token variable or example', () => {
  const hits = files
    .filter((f) => /\.(md|mjs|json|example)$|^\.env\.example$/.test(f))
    .filter((f) => !/^scripts\/(content-rules\.mjs|skills-content\.test\.mjs)$/.test(f))
    .flatMap((f) => repositoryIdsIn(read(f)).map((h) => `${f}: ${h.match}`));
  assert.deepEqual(hits, [], 'use a neutral example such as `acme-research-1234`');
});

test('no customer name from the local blocklist (tasks/customer-blocklist.txt)', (t) => {
  const listFile = join(root, 'tasks', 'customer-blocklist.txt');
  if (!existsSync(listFile)) return t.skip('no local blocklist (tasks/customer-blocklist.txt): name check skipped');
  const names = readFileSync(listFile, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const strip = (s) => s.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '');
  const hits = [];
  for (const f of files) {
    const lines = strip(read(f)).split('\n');
    lines.forEach((line, i) => {
      for (const name of names) {
        const re = new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');
        if (re.test(line)) hits.push(`${f}:${i + 1} (blocklist entry ${names.indexOf(name) + 1})`);
      }
    });
  }
  assert.deepEqual(hits, [], 'replace with a neutral example; entries are numbered, not printed');
});

test('the content rules catch what they are meant to catch', () => {
  const ids = (file, text) => check(file, text).map((h) => h.id);
  assert.deepEqual(ids('skills/x.md', '- `R2`: `ownerRef: S1`, `resourceRef: F` (the facet)'), ['step-first-attachment']);
  assert.deepEqual(ids('skills/x.md', 'Attach the facet to the need; only a step without a need owns it: `ownerRef` = the step.'), []);
  assert.deepEqual(ids('skills/x.md', 'Send `action: "UPDATE"` to change a row.'), ['update-action']);
  assert.deepEqual(ids('skills/x.md', 'Never send `action: "UPDATE"`: it wipes every field.'), []);
  assert.deepEqual(ids('skills/x.md', 'To ask again, the user deletes the stored answer.'), ['ask-again']);
  assert.deepEqual(ids('skills/x.md', '`REFERENCES` is a pointer (inheritance, slot, options).'), ['references-for-subtype']);
  assert.deepEqual(ids('skills/x.md', 'Attach it with no predicate.'), ['predicate-less-attachment']);
  assert.deepEqual(ids('skills/x.md', 'Filter out type Conversation.'), ['recorded-session-types']);
  assert.deepEqual(ids('README.md', 'Recorded sessions: type Conversation.'), []);
  assert.deepEqual(ids('skills/x.md', 'If a type is missing, stop and tell the user.'), ['missing-type-dead-end']);
  assert.deepEqual(ids('skills/x.md', 'Tell the user: their repository needs it distributed.'), ['missing-type-dead-end']);
  assert.deepEqual(ids('skills/x.md', 'If a type is missing, stop, call `catalog_preview_distribution` and ask.'), []);
  assert.deepEqual(ids('skills/x.md', '## Never\n\n- Link an epic with `solvedScenarioRef`.'), []);
  assert.deepEqual(ids('skills/model-a-choreo/reference/deprecated.md', '| Send `action: "UPDATE"` |'), []);
  assert.deepEqual(repositoryIdsIn('`leanscope-acme-research-1234` and LEANSCOPE_MCP_TOKEN_1234').length, 0);
  assert.deepEqual(repositoryIdsIn('server leanscope-x-9876').map((h) => h.id), ['9876']);
});
