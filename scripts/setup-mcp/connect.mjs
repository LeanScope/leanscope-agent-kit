// `--connect`: the default setup. The user's token is the only input. It is asked for in a masked
// OS window (token-dialog.mjs), checked against leanscope-admin, which says which repository it
// opens (`repositoryIds`) and that repository's path name (`repositoryPathName`: its group plus its
// name, in one string), and stored as `LEANSCOPE_MCP_TOKEN_<id>` (token-store.mjs). The caller then
// writes ONE server bound to that repository, `leanscope-<repositoryPathName>-<id>`, with the
// setup's usual writers. repositoryPathName and repositoryId are the server's whole identity.
//
// The token never leaves memory except into the OS's secure storage (or, for VS Code Local
// sessions, nowhere: VS Code asks for it in its own masked dialog). Nothing here prints it.

import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { MCP_HOST, REPOSITORY_PATH_NAME, SERVERS, slugify, url } from './catalog.mjs';
import { probe } from './check.mjs';
import { askToken } from './token-dialog.mjs';
import { storeToken } from './token-store.mjs';

/** Exit codes the quickstart skill acts on. */
export const EXIT = { ok: 0, error: 1, cancelled: 2, choose: 3 };

/** How often the window asks before it gives up on wrong tokens. */
const ATTEMPTS = 3;

/**
 * Returns { code, lines, options?, repositoryPathName?, stored? }. With code 0, `options` carries the
 * `repositoryPathName` (as a slug) and `repositoryId` the server is written with; `repositoryPathName`
 * is LeanScope's own spelling, for the project note. `deps` for tests: `ask`, `probe`,
 * `store`, `fetch`, `probeUrl`, `platform`, `env`.
 */
export async function connect(context, client, options, deps = {}) {
  const lines = [];
  const say = (mark, text) => lines.push(`${mark} ${text}`);
  const done = (code) => ({ code, lines });

  // Which repository the project expects: the one named on the command line, else its note.
  const expected = options.repositoryId ?? noteRepository(context.project);

  // A wrong token is asked for again in the same window, with the reason, instead of ending here.
  const admin = SERVERS.find((s) => s.name === 'leanscope-admin');
  let token;
  let result;
  let problem;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const answer = await (deps.ask ?? askToken)({ platform: deps.platform, stubFile: deps.stubFile, tty: options.tty, problem });
    if (answer.status === 'cancelled') {
      say('–', `Cancelled: ${problem ? `no other token was entered (${problem})` : 'no token was entered'}. Nothing was changed.`);
      return done(EXIT.cancelled);
    }
    if (answer.status !== 'ok') {
      say('✗', `No window could ask for the token here: ${answer.reason}.`);
      say('', `  Run this in a terminal instead (it asks there, masked): node ${join(context.kit, 'scripts', 'setup-mcp.mjs')} --connect --tty --clients ${client.id} --project ${context.project}`);
      return done(EXIT.error);
    }
    token = answer.value;
    result = await (deps.probe ?? probe)(deps.probeUrl ?? url(admin), token, deps.fetch, admin.name);
    if (result.rejected) problem = 'LeanScope did not accept that token.';
    else if (result.ok && expected !== undefined && result.ids.length > 0 && !result.ids.includes(expected)) {
      problem = `That token opens repository ${result.ids.join(', ')}, but this project needs repository ${expected}.`;
    } else break; // accepted, or an error another token can't fix
  }
  if (!result.ok) {
    say('✗', `LeanScope checked the token: ${result.text}`);
    if (result.rejected) say('', `  It was asked for ${ATTEMPTS} times. Copy a fresh personal team-repos access token at https://app.leanscope.ai/ (avatar, top-right) and connect again. Nothing was changed.`);
    return done(EXIT.error);
  }

  const ids = result.ids;
  let repositoryId;
  if (expected !== undefined) {
    if (!ids.includes(expected)) {
      say('✗', `Repository/token mismatch: this token opens repository ${ids.join(', ') || '(none)'}, but the project expects ${expected}.`);
      say('', `  Copy the token of repository ${expected} (open it at https://app.leanscope.ai/ first, then avatar, top-right) and connect again. Nothing was changed.`);
      return done(EXIT.error);
    }
    repositoryId = expected;
  } else if (ids.length === 1) {
    repositoryId = ids[0];
  } else if (ids.length === 0) {
    say('✗', 'LeanScope accepted the token, but it opens no repository. Nothing was changed.');
    return done(EXIT.error);
  } else {
    say('?', `This token opens ${ids.length} repositories. Choose one, then connect again with --repository <id>:`);
    lines.push(JSON.stringify({ choose: ids.map((id) => ({ id })) }));
    return done(EXIT.choose);
  }

  // LeanScope's path name belongs to the one repository of an access token.
  const repositoryPathName = ids.length === 1 && ids[0] === repositoryId ? result.repositoryPathName : undefined;
  const slug =
    options.repositoryPathName || slugify(repositoryPathName) || slugify(basename(context.project)) || 'repository';
  if (!REPOSITORY_PATH_NAME.test(slug)) {
    say('✗', `No usable repository path name: "${slug}".`);
    return done(EXIT.error);
  }
  say('✓', `LeanScope accepted the token: repository ${repositoryId}${repositoryPathName ? ` (${repositoryPathName})` : ''}.`);
  if (!repositoryPathName && !options.repositoryPathName) {
    say('–', `${MCP_HOST} doesn't tell this repository's path name, so the server is named after this folder.`);
  }

  const next = { ...options, repositoryPathName: slug, repositoryId };
  let stored;
  if (!client.envSecrets(next).some((s) => s.id === 'token')) {
    say('–', `${client.name} asks for the token itself, in a masked dialog, the first time the server starts. Nothing is stored here.`);
  } else if (options.dryRun) {
    say('–', 'Dry run: the token is not stored.');
  } else {
    stored = (deps.store ?? storeToken)(repositoryId, token, { platform: deps.platform, home: context.home, env: deps.env });
    if (!stored.ok) {
      say('✗', `Could not store the token: ${stored.reason}. Nothing else was changed.`);
      return done(EXIT.error);
    }
    say('✓', `Token stored in ${stored.where}.`);
    if (stored.warning) say('!', stored.warning);
  }
  return { code: EXIT.ok, lines, options: next, repositoryPathName, stored };
}

/** The repository id in the project's `## LeanScope` note (AGENTS.md), or undefined. */
export function noteRepository(project) {
  const file = join(project, 'AGENTS.md');
  if (!existsSync(file)) return undefined;
  const text = readFileSync(file, 'utf8');
  const section = /^## LeanScope\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1] ?? '';
  const id = /\(repository (\d+)/.exec(section)?.[1];
  return id ? Number(id) : undefined;
}
