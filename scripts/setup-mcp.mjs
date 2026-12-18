#!/usr/bin/env node
// Connect your coding agent to LeanScope: writes the MCP configuration for one or more clients.
//
//   npx -y github:leanscope/leanscope-agent-kit --clients <ids> [options]     (no clone needed)
//   node scripts/setup-mcp.mjs --clients <ids> [--project <dir>] [--secrets prompt|env]
//                              [--keys openai,anthropic,mistral,google,elevenlabs,typesafe] [--dry-run]
//                              [--repository-path-name <repositoryPathName> --repository <id>]
//   node scripts/setup-mcp.mjs --connect --clients <id> [--repository-path-name <repositoryPathName>] [--repository <id>] [--tty]
//                              (the default setup: one server for this project's repository)
//   node scripts/setup-mcp.mjs --check --clients <id> [--repository <id>]   (diagnose, writes nothing)
//   node scripts/setup-mcp.mjs --clean-root [--dry-run]     (tidy a workspace-root .mcp.json)
//   node scripts/setup-mcp.mjs --remove-repository <repositoryId> --clients <id> [--keep-token] [--dry-run]
//                              (take a repository's server, and its stored token, away again)
//   node scripts/setup-mcp.mjs --remove-generic --clients <id> [--dry-run]
//                              (drop the generic three servers once a repository server replaces them)
//
//   node scripts/setup-mcp.mjs --help      (print the usage, write nothing)
//
//   --project  the user's project. Default: the current directory.
//   --clients  vscode (VS Code *Local* sessions, .vscode/mcp.json), copilot-cli (Copilot CLI and
//              VS Code *Copilot* sessions, ~/.copilot/mcp-config.json), cursor, codex,
//              claude-code (enables the kit's plugin in .claude/settings.json).
//              Default: vscode,cursor,codex.
//              `--vendors` is the old name and still works for this release.
//   --secrets  prompt (default): the client asks for the token and keys and stores them itself,
//              where it can (VS Code Local sessions only: Copilot sessions skip servers that need
//              an input). env: reference environment variables (see `.env.example`).
//              Clients that can't prompt always use env.
//
// Afterwards it reads (never changes) the other files VS Code and Copilot CLI load, and warns about
// `leanscope-*` servers that would show up twice or that name a secret this kit doesn't define.
//   --check    read-only diagnosis for ONE client (writes nothing): its config file, whether each
//              secret is set in this shell and exported in a shell profile (names only), and a
//              live call of leanscope-admin with the token, then the next step. Exit 1 on a problem.
//   --clean-root  removes only the leanscope-* servers and inputs from the workspace-root
//              `.mcp.json` (which the kit never writes) and deletes the file if nothing is left.
//              Honors --dry-run.
//   --connect  the default setup, for ONE client: opens a masked window of the OS that asks for
//              the user's LeanScope token (`--tty`: a masked prompt in this terminal instead),
//              asks leanscope-admin which repository it opens (`repositoryIds`) and that
//              repository's path name (`repositoryPathName`: group plus name), stores the token as LEANSCOPE_MCP_TOKEN_<id> (macOS Keychain, Windows user
//              environment, Linux Secret Service; each with the value on stdin, never in an
//              argument), then writes the repository's server as with --repository-path-name/
//              --repository, named `leanscope-<repositoryPathName>-<id>`. The token is never printed.
//              Exit codes: 0 done, 1 error, 2 cancelled, 3 the token opens several repositories
//              (a personal service token, which gets no path name): the output's last line is
//              {"choose":[{"id":…}]}; connect again with --repository <id>.
//              Not for claude-code (its plugin carries one token).
//   --remove-repository <repositoryId>  removes that repository's server from ONE client's file
//              (every entry bound to it, also one copied from LeanScope classic; in VS Code its
//              token input when nothing else uses it), then the token the kit stored for it: the
//              Keychain/keyring item (also the old `leanscope-token-<id>` name) and its profile
//              line, or the Windows user variable. `--keep-token` keeps the token, e.g. when
//              another project's server for the same repository still uses it. Honors --dry-run.
//   --remove-generic  removes leanscope-admin, leanscope-graphql and leanscope-agents (the generic
//              setup, one token for every repository) from ONE client's file, and nothing else:
//              repository servers, other servers and their inputs stay; the file is deleted only
//              when nothing is left. `--connect` warns when they are still there. Honors --dry-run.
//   --repository-path-name  the repository's path name (group plus name, as the admin channel's
//              `repositoryPathName` gives it; free text is turned into a slug), for a server of its
//              own: ONE server (the MCP root channel: admin, graphql and agents together), named
//              `leanscope-<repositoryPathName>-<id>`, at most 64 characters (the path name part is
//              cut). Its token is in LEANSCOPE_MCP_TOKEN_<id> (VS Code Local sessions prompt for it
//              instead). The full server name copied from LeanScope classic works too. `--name` is
//              the old name and still works for this release. Needs --repository. Other repositories'
//              servers are kept; an entry for the same repository is replaced. Not for claude-code.
//   --repository  the repository the server is bound to (`/mcp/<id>`): no tool takes a
//              repositoryId, and a token for another repository fails instead of reading the wrong
//              one. With --check alone, it finds that repository's server in the client's file.
//   --keys     which optional LLM keys to wire up. Default: openai when prompting (every key is
//              its own dialog), all of them for env.
//
// No token or key is ever written into a file: entries only REFERENCE them. Existing configuration
// is kept; only the `leanscope-*` servers (and their prompts) are added or replaced.
//
// Claude Code's plugin brings its own servers and asks for the secrets; `--clients claude-code`
// only enables that plugin for the project. For kit maintainers, `--clients claude-plugin`
// regenerates the plugin's manifest from the catalog.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPOSITORY_PATH_NAME, SECRETS, repositoryPathNameSlug, repositoryServerName, repositoryTokenEnv, slugify } from './setup-mcp/catalog.mjs';
import { check, reloadStep } from './setup-mcp/check.mjs';
import { EXIT, connect, noteRepository } from './setup-mcp/connect.mjs';
import { genericServers, withoutGeneric } from './setup-mcp/generic.mjs';
import { repositoryServers, withoutRepository } from './setup-mcp/remove-repository.mjs';
import { forgetToken } from './setup-mcp/token-store.mjs';
import { CLIENTS } from './setup-mcp/clients/index.mjs';
import { inspect, isEmptyConfig, isOurs } from './setup-mcp/inspect.mjs';
import { parse, removeServers, stringify } from './setup-mcp/json.mjs';

const args = process.argv.slice(2);

// Read the flags before anything else: this script writes files, so a flag it doesn't know (a typo,
// `--clients=cursor`) must stop it instead of running the default setup.
const VALUE_FLAGS = [
  'project', 'clients', 'vendors', 'secrets', 'keys', 'repository-path-name', 'name', 'repository', 'remove-repository',
  'probe-url', 'token-stub-file', 'store-stub', // test-only, not in --help
];
const SWITCHES = ['connect', 'check', 'clean-root', 'remove-generic', 'keep-token', 'tty', 'dry-run', 'help'];
if (args.includes('--help') || args.includes('-h')) {
  console.log(usage());
  process.exit(0);
}
const badArgument = findBadArgument();
if (badArgument) {
  console.error(`✗ ${badArgument}. Nothing was changed. --help lists the options.`);
  process.exit(1);
}

const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const list = (value) => value?.split(',').map((v) => v.trim()).filter(Boolean);

const context = {
  project: resolve(option('project', process.cwd())),
  home: homedir(),
  kit: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
};
const clientIds = list(option('clients', option('vendors', 'vscode,cursor,codex')));
const options = {
  secrets: option('secrets', 'prompt'),
  keys: list(option('keys')),
  repositoryPathName: option('repository-path-name', option('name')),
  repositoryId: option('repository') === undefined ? undefined : Number(option('repository')),
};
const dryRun = args.includes('--dry-run');
const connecting = args.includes('--connect');

let failed = false;
const fail = (message) => {
  console.error(`✗ ${message}`);
  failed = true;
};

if (!['prompt', 'env'].includes(options.secrets)) fail(`--secrets must be prompt or env`);
const unknownKeys = (options.keys ?? []).filter((k) => !SECRETS.some((s) => s.id === k && !s.required));
if (unknownKeys.length > 0) {
  fail(`unknown --keys ${unknownKeys.join(', ')} — use openai, anthropic, mistral, google, elevenlabs, typesafe`);
}
const checking = args.includes('--check');
if (options.repositoryId !== undefined && (!Number.isSafeInteger(options.repositoryId) || options.repositoryId <= 0)) {
  fail(`--repository must be a positive whole number (the LeanScope repository id)`);
} else if (options.repositoryPathName !== undefined && options.repositoryId === undefined && !connecting) {
  fail('--repository-path-name needs --repository <id>: the server and its token variable are named after the repository');
} else if (options.repositoryId !== undefined && options.repositoryPathName === undefined && !checking && !connecting) {
  fail('--repository needs --repository-path-name <repositoryPathName>: the server is named leanscope-<repositoryPathName>-<id>');
}
if (options.repositoryPathName !== undefined) {
  // Free text such as "Mindline Energy / Segmentierung" becomes its slug; a slug stays as it is.
  options.repositoryPathName = slugify(repositoryPathNameSlug(options.repositoryPathName, options.repositoryId));
  if (!REPOSITORY_PATH_NAME.test(options.repositoryPathName)) {
    fail('--repository-path-name needs at least one letter or digit');
  }
}
if (connecting && clientIds.some((id) => id === 'claude-code' || id === 'claude-plugin')) {
  fail(
    '--connect is not available for Claude Code yet: its plugin brings one set of servers with one token, ' +
      'which Claude Code asks for itself. Set it up with --clients claude-code instead.',
  );
} else if ((options.repositoryPathName || options.repositoryId) && clientIds.some((id) => id === 'claude-code' || id === 'claude-plugin')) {
  fail(
    '--repository-path-name is not available for Claude Code yet: its plugin brings one set of servers with one token. ' +
      'Use it with vscode, copilot-cli, cursor or codex.',
  );
}
if (failed) process.exit(1);

if (args.includes('--clean-root')) process.exit(cleanRoot());
if (args.includes('--remove-generic')) process.exit(removeGeneric());
if (args.includes('--remove-repository')) process.exit(removeRepository());

if (args.includes('--check')) {
  const id = option('clients', option('vendors'));
  if (!id || id.includes(',') || !CLIENTS[id]) {
    console.error(`✗ --check needs exactly one --clients <id>: ${Object.keys(CLIENTS).join(', ')}`);
    process.exit(1);
  }
  // A test-only override, so the probe can hit a local stub instead of the hosted admin channel.
  const probeUrl = option('probe-url');
  const result = await check(context, CLIENTS[id], options, { probeUrl });
  console.log(result.lines.join('\n'));
  process.exit(result.ok ? 0 : 1);
}

let connected;
if (connecting) {
  const id = clientIds?.[0];
  if (clientIds?.length !== 1 || !CLIENTS[id]) {
    console.error(`✗ --connect needs exactly one --clients <id>: ${Object.keys(CLIENTS).filter((c) => !c.startsWith('claude')).join(', ')}`);
    process.exit(EXIT.error);
  }
  connected = await connect(context, CLIENTS[id], { ...options, tty: args.includes('--tty'), dryRun }, {
    // Test-only overrides: a token file instead of the window, a local stub instead of the admin
    // channel, and a log instead of the OS's secure storage.
    stubFile: option('token-stub-file'),
    probeUrl: option('probe-url'),
    store: option('store-stub') ? stubStore(option('store-stub')) : undefined,
  });
  console.log(connected.lines.join('\n'));
  if (connected.code !== EXIT.ok) process.exit(connected.code);
  Object.assign(options, connected.options);
}

const notes = [];
const missing = [];
for (const id of clientIds) {
  const client = CLIENTS[id];
  if (!client) {
    fail(`unknown client "${id}" — use ${Object.keys(CLIENTS).join(', ')}`);
    continue;
  }
  try {
    const file = client.target(context);
    const current = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    write(file, client.merge(current, client.render(options), file));
    notes.push(`${client.name}: ${client.after(options)}`);
    for (const s of client.envSecrets(options)) {
      if (s.required && !connected && !process.env[s.env]?.trim()) missing.push({ client, file, secret: s });
    }
  } catch (error) {
    fail(`${id}: ${error.message}`);
  }
}

for (const { client, file, secret } of missing) {
  console.warn(
    `\n! ${client.name} reads ${secret.env} from the environment (${file}), and it isn't set in ` +
      'this shell. Add `export ' +
      `${secret.env}=…\` to your shell profile (~/.zshrc or ~/.bashrc), then restart ${client.name} ` +
      'from a new terminal. Never paste the value into a chat.',
  );
}
// Read-only: report leanscope-* servers that would load twice or name a secret wrongly.
for (const warning of inspect(context, clientIds)) console.warn(`\n! ${warning}`);
if (notes.length > 0) console.log(`\n${notes.join('\n')}`);
if (connected && !failed) {
  const client = CLIENTS[clientIds[0]];
  const generic = genericServers(client, context);
  if (generic.length > 0) {
    const shared = client.id === 'copilot-cli'
      ? ' This file is shared by all your projects: remove them only if no other project still uses them.'
      : '';
    console.warn(
      `\n! ${client.target(context)} still registers ${generic.join(', ')}: the generic setup, with one token ` +
        `for every repository. This project's own server replaces them, and they load next to it.${shared} ` +
        `To remove just these three: node ${join(context.kit, 'scripts', 'setup-mcp.mjs')} --remove-generic --clients ${client.id}` +
        `${client.id === 'copilot-cli' ? '' : ` --project ${context.project}`} (add --dry-run to preview).`,
    );
  }
}
if (connected && !failed && connected.stored) {
  console.log(`\nNext: ${reloadStep(clientIds[0])}. The server then shows up as ${repositoryServerName(options)}.`);
}
if (options.repositoryPathName && !failed && !dryRun) console.log(`\n${repositoryNote(options, connected?.repositoryPathName)}`);
process.exit(failed ? 1 : 0);

/** What is wrong with the command line, or undefined. */
function findBadArgument() {
  for (let i = 0; i < args.length; i++) {
    const name = args[i].startsWith('--') ? args[i].slice(2) : undefined;
    if (SWITCHES.includes(name)) continue;
    if (!VALUE_FLAGS.includes(name)) {
      const [flag] = args[i].split('=');
      // Only the flag's name: what follows "=" could be a pasted secret.
      if (VALUE_FLAGS.includes(flag.slice(2))) return `write "${flag} <value>", with a space instead of "="`;
      return name === undefined ? `unexpected argument number ${i + 1}: every option starts with --` : `unknown option ${flag}`;
    }
    const value = args[++i];
    if (value === undefined || value.startsWith('--')) return `--${name} needs a value`;
  }
  return undefined;
}

function usage() {
  return `Connect your coding agent to LeanScope: writes its MCP configuration, never a secret.

Usage: npx -y github:leanscope/leanscope-agent-kit <what to do> --clients <client> [options]

Clients: vscode (Local sessions), copilot-cli (also VS Code Copilot sessions), cursor, codex, claude-code

What to do:
  --connect                 the default setup: asks for your LeanScope token in a masked window and
                            gives this project its repository's own server (not for claude-code)
  (none of these)           the fallback: one set of servers with one token for all repositories
  --check                   diagnose the connection; changes nothing
  --remove-repository <id>  remove a repository's server and its stored token
  --remove-generic          remove the fallback setup's three servers
  --clean-root              remove leanscope-* servers from a workspace-root .mcp.json
  --help, -h                show this text; changes nothing

Options:
  --project <dir>           your project (default: the current folder)
  --dry-run                 show what would change; change nothing
  --repository <id>         the LeanScope repository
  --repository-path-name <name>  its path name, for a server written without the window
                            (--name is the old spelling)
  --keys <list>             LLM keys to wire up: openai,anthropic,mistral,google,elevenlabs,typesafe
  --secrets prompt|env      let VS Code ask for secrets (default), or use environment variables
  --tty                     with --connect: ask in this terminal instead of a window
  --keep-token              with --remove-repository: keep the stored token

Without --clients, the fallback setup writes vscode, cursor and codex (--vendors is the old spelling).`;
}

/** A section for the local project's AGENTS.md: identifiers and procedure, never a secret. */
function repositoryNote(options, repositoryPathName) {
  const { repositoryId } = options;
  const label = repositoryPathName ? `, ${repositoryPathName}` : '';
  return [
    'Suggested section for this project\'s AGENTS.md (names only, no secret):',
    '',
    '## LeanScope',
    `- MCP server: \`${repositoryServerName(options)}\` (repository ${repositoryId}${label}). Use only this one in this project.`,
    `- Token variable: \`${repositoryTokenEnv(repositoryId)}\` (the name only; the value never goes here)`,
    `- \`get_credential_permissions\` on that server is the first LeanScope call of every session, before\n` +
      `  any other of its tools (they can answer, or fail unclearly, with a rejected token). If its\n` +
      `  \`repositoryIds\` lacks ${repositoryId}, stop and report a repository/token mismatch: don't set up again.`,
    '- Token rejected, the server missing, or the user wants to use or set up the LeanScope agent kit:\n' +
      '  follow the `leanscope-quickstart` skill before anything else.',
  ].join('\n');
}

/** `--remove-repository <id>`: one repository's server out of one client's file, and its stored token. */
function removeRepository() {
  const id = Number(option('remove-repository'));
  if (!Number.isSafeInteger(id) || id <= 0) {
    console.error('✗ --remove-repository needs the repository id, a positive whole number: --remove-repository 2514');
    return 1;
  }
  const clientId = clientIds?.[0];
  if (clientIds?.length !== 1 || !CLIENTS[clientId] || clientId.startsWith('claude')) {
    console.error('✗ --remove-repository needs exactly one --clients <id>: vscode, copilot-cli, cursor or codex');
    return 1;
  }
  const client = CLIENTS[clientId];
  const would = dryRun ? 'would remove' : 'removed';
  const names = repositoryServers(client, context, id);
  const result = withoutRepository(client, context, id);
  if (result === null) {
    console.log(`– ${client.target(context)} has no server for repository ${id}.`);
  } else if (result.content === undefined) {
    if (dryRun) console.log(`--- would delete ${result.file} (nothing else is left in it)`);
    else {
      rmSync(result.file);
      console.log(`✓ deleted ${result.file} (nothing else was left in it)`);
    }
  } else {
    write(result.file, result.content);
    console.log(`${dryRun ? '–' : '✓'} ${would} ${names.join(', ')}; everything else is kept`);
  }

  if (args.includes('--keep-token')) {
    console.log(`– The token for repository ${id} is kept (--keep-token).`);
  } else {
    const forgotten = forgetToken(id, { home: context.home, dryRun });
    if (forgotten.length > 0) console.log(`${dryRun ? '–' : '✓'} ${would} ${forgotten.join(', ')}.`);
    else console.log(`– No stored token for repository ${id} was found.`);
    if (clientId === 'vscode') {
      console.log('– A token typed into VS Code\'s own dialog stays in VS Code; it is no longer used once the server is gone.');
    }
  }
  if (noteRepository(context.project) === id) {
    console.log(`! This project's AGENTS.md still names repository ${id} under ## LeanScope: remove or update that section.`);
  }
  return 0;
}

/** `--remove-generic`: drop the three generic servers from one client's file. */
function removeGeneric() {
  const id = clientIds?.[0];
  if (clientIds?.length !== 1 || !CLIENTS[id] || id.startsWith('claude')) {
    console.error('✗ --remove-generic needs exactly one --clients <id>: vscode, copilot-cli, cursor or codex');
    return 1;
  }
  const result = withoutGeneric(CLIENTS[id], context);
  if (result === null) {
    console.log(`✓ ${CLIENTS[id].target(context)} has no generic leanscope servers, left as it is`);
    return 0;
  }
  const removed = genericServers(CLIENTS[id], context).join(', ');
  if (result.content === undefined) {
    if (dryRun) console.log(`--- would delete ${result.file} (nothing else is left in it)`);
    else {
      rmSync(result.file);
      console.log(`✓ deleted ${result.file} (nothing else was left in it)`);
    }
    return 0;
  }
  write(result.file, result.content);
  if (!dryRun) console.log(`✓ removed ${removed}; everything else is kept`);
  return 0;
}

/** `--clean-root`: drop our servers from the workspace-root .mcp.json; delete it if empty. */
function cleanRoot() {
  const file = join(context.project, '.mcp.json');
  if (!existsSync(file)) {
    console.log(`✓ no ${file}, nothing to clean`);
    return 0;
  }
  const text = readFileSync(file, 'utf8');
  let config;
  try {
    config = parse(text, file);
  } catch (error) {
    console.error(`✗ ${error.message}`);
    return 1;
  }
  const next = isEmptyConfig(text) ? undefined : removeServers(config, isOurs, 'leanscope-');
  if (next === undefined) {
    if (dryRun) console.log(`--- would delete ${file} (nothing else is left in it)`);
    else {
      rmSync(file);
      console.log(`✓ deleted ${file} (nothing else was left in it)`);
    }
    return 0;
  }
  const content = stringify(next);
  if (content === stringify(config)) {
    console.log(`✓ ${file} holds no leanscope-* servers, left as it is`);
    return 0;
  }
  write(file, content);
  return 0;
}

/** `--store-stub <file>`: record what would be stored (names only, never the value) instead. */
function stubStore(file) {
  return (repositoryId, value) => {
    writeFileSync(file, JSON.stringify({ repositoryId, length: value.length }));
    return { ok: true, where: `the test stub (${file})` };
  };
}

function write(file, content) {
  if (dryRun) {
    console.log(`--- would write ${file}\n${content}`);
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  console.log(`✓ ${file}`);
}
