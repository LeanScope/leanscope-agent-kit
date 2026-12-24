// `--check`: a read-only diagnosis for one client, so the agent can report what is wrong instead of
// sending the user off to look at files. It writes nothing and never prints a secret's value:
//   1. the client's config file, which leanscope-* servers it registers, and at which host;
//   2. per secret: set in this shell's environment? exported in a shell profile? (names only);
//   3. a live probe: `get_credential_permissions` on leanscope-admin with the token from this
//      environment, or else from the shell profile (read by an interactive shell, held in memory,
//      never printed): ok (repository …), rejected (401/403), channel missing (404), no network;
//   4. one next step, as a command or a file to open.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARKETPLACE, MCP_HOST, MCP_HOST_ALIASES, PLUGIN, repositoryOfServer, repositoryTokenInput, secret, serversFor, url } from './catalog.mjs';
import { leanscopeEntries } from './inspect.mjs';
import { defaultProfile } from './token-store.mjs';

const PROFILES = ['.zshenv', '.zshrc', '.zprofile', '.bashrc', '.bash_profile', '.profile'];

/** Which clients read the secrets from the environment, and how each reloads after a change. */
const RELOAD = {
  'copilot-cli':
    'quit VS Code completely (⌘Q; Reload Window or reopening it from the Dock is not enough), open a NEW Terminal window, run `code <project>` there, and open a new Copilot session (Copilot CLI: open a new terminal and start `copilot`)',
  vscode: 'quit VS Code completely (⌘Q), open a NEW Terminal window and run `code <project>` there',
  codex: 'quit Codex, then start it from a new terminal',
  cursor: 'quit Cursor, then start it from a new terminal with `cursor <project>`',
};

/** On Windows, user variables reach every app started after they were set: no terminal needed. */
const RELOAD_WINDOWS = {
  'copilot-cli':
    'quit VS Code completely (File → Exit, every window), start it again (the Start menu is fine) and open a new Copilot session (Copilot CLI: open a new terminal and start `copilot`)',
  vscode: 'quit VS Code completely (File → Exit, every window) and start it again',
  codex: 'quit Codex and start it again',
  cursor: 'quit Cursor completely and start it again',
};

/** What the user does so `clientId` sees a variable that was set after it started. */
export const reloadStep = (clientId, windows = process.platform === 'win32') =>
  (windows ? RELOAD_WINDOWS : RELOAD)[clientId] ?? (windows ? 'restart the client' : 'restart the client from a new terminal');

/**
 * How the user replaces a token VS Code has saved for a Local session. VS Code never asks again for
 * a saved input, so neither a restart nor `--connect` replaces it. The file holds no secret.
 */
export const vscodeTokenStep = (file, input) =>
  `open ${file} in VS Code (it holds no secret), hover the \`= **********\` after \`\${input:${input}}\`, ` +
  'click "Edit" and enter the token there; then Command Palette → MCP: List Servers → the server → Restart';

/**
 * The PowerShell line that stores `name` as a Windows *user* variable from a masked prompt: the
 * value never appears on a command line or in the history (unlike `setx`).
 */
export const windowsSetCommand = (name) =>
  `$t = Read-Host -AsSecureString '${name}'; [Environment]::SetEnvironmentVariable('${name}', [Net.NetworkCredential]::new('', $t).Password, 'User')`;

/**
 * Run the diagnosis. Returns { ok, lines }. `deps` exists for tests: `env`, `fetch`, `probeUrl`,
 * `platform`, `profileValue`, `userEnv` (Windows: the user variable's value, or '').
 */
export async function check(context, client, options, deps = {}) {
  const env = deps.env ?? process.env;
  const doFetch = deps.fetch ?? globalThis.fetch;
  const windows = (deps.platform ?? process.platform) === 'win32';
  const userEnv = deps.userEnv ?? windowsUserValue;
  const reload = (id) => reloadStep(id, windows);
  const lines = [];
  const next = [];
  let ok = true;
  const say = (mark, text) => lines.push(`${mark} ${text}`);
  const setup = join(context.kit, 'scripts', 'setup-mcp.mjs');

  // 1. The config file.
  const file = client.target(context);
  const text = existsSync(file) ? readFileSync(file, 'utf8') : undefined;

  // `--repository` without `--repository-path-name`: that repository's server as the file names it (e.g. copied
  // from LeanScope classic), else a placeholder, so the steps below still name its token.
  if (options.repositoryId !== undefined && !options.repositoryPathName) {
    const found = registeredServers(client.id, text, []).find((n) => repositoryOfServer(n) === options.repositoryId);
    options = { ...options, repositoryPathName: found ?? '<repository-path-name>' };
  }
  const project = options.repositoryPathName
    ? ` --repository-path-name ${options.repositoryPathName} --repository ${options.repositoryId}`
    : '';

  // A repository server's token is stored by --connect (on macOS in the Keychain: the profile only
  // holds a lookup), so --connect is also what replaces it. Never "edit the value in the profile".
  const connectCommand = options.repositoryPathName && !client.id.startsWith('claude')
    ? `node ${setup} --connect --clients ${client.id} --repository ${options.repositoryId} --project ${context.project}`
    : undefined;
  const setupStep = connectCommand
    ? `run the setup; it asks for the token in a masked window: ${connectCommand}`
    : `run the setup: node ${setup} --clients ${client.id}`;
  // The setup step already asks for the token: no second step with the same command.
  const addStep = (step) =>
    next.includes(step) || (connectCommand && step.includes(connectCommand) && next.includes(setupStep)) || next.push(step);

  const TOKEN = secret('token', options);
  const servers = serversFor(options);
  // The server that answers `get_credential_permissions`: admin, or the repository's root server.
  const probed = servers.find((s) => s.name === 'leanscope-admin') ?? servers[0];
  const registered = registeredServers(client.id, text, servers);
  const allThere = servers.every((s) => registered.includes(s.name));
  if (text === undefined) {
    ok = false;
    say('✗', `${client.name}: ${file} doesn't exist yet.`);
    addStep(setupStep);
  } else if (client.id === 'claude-code') {
    if (registered.length > 0) say('✓', `Claude Code: ${file} enables the ${PLUGIN}@${MARKETPLACE} plugin (it brings the servers).`);
    else {
      ok = false;
      say('✗', `Claude Code: ${file} doesn't enable the ${PLUGIN}@${MARKETPLACE} plugin.`);
      next.push(`run the setup: node ${setup} --clients claude-code`);
    }
  } else if (allThere) {
    // Only the servers checked here count: other leanscope-* entries (e.g. the generic set next to a
    // repository server) may point elsewhere without making these wrong.
    const checked = servers.map((s) => s.name);
    const stale = staleHosts(client.id, text, checked);
    if (stale.length === 0) say('✓', `${client.name}: ${file} registers ${checked.join(', ')}.`);
    else {
      ok = false;
      say('✗', `${client.name}: ${file} registers ${checked.join(', ')}, but at ${stale.join(', ')} instead of ${MCP_HOST}.`);
      next.push(`run the setup again, it points the servers at ${MCP_HOST}: node ${setup} --clients ${client.id}${project}`);
    }
  } else {
    ok = false;
    const missing = servers.map((s) => s.name).filter((n) => !registered.includes(n));
    say('✗', `${client.name}: ${file} lacks ${missing.join(', ')}.`);
    addStep(setupStep);
  }
  // The repository a repository server is bound to.
  const bound = options.repositoryPathName ? options.repositoryId : undefined;

  // 2. The secrets. Only clients that read the environment depend on them. Where they are kept:
  //    on Windows the user environment, elsewhere an `export` line in a shell profile.
  const readsEnv = client.envSecrets(options).length > 0;
  const profiles = PROFILES.map((name) => join(context.home, name)).filter((f) => existsSync(f));
  const storedIn = (name) => {
    if (windows) return userEnv(name, env) ? ['your Windows user environment'] : [];
    const line = new RegExp(`^\\s*(export\\s+)?${name}=\\S`, 'm');
    return profiles.filter((f) => line.test(readFileSync(f, 'utf8')));
  };
  const profile = defaultProfile(context.home, env);
  const tokenSet = Boolean(env[TOKEN.env]?.trim());
  const tokenStored = storedIn(TOKEN.env);

  /** How the user replaces a token that is wrong, expired or another repository's. */
  const replaceToken = () => {
    if (client.id === 'vscode' && !readsEnv) return vscodeTokenStep(file, bound ? repositoryTokenInput(bound) : 'leanscope-token');
    if (connectCommand) return `enter a fresh token in the masked window this opens (the agent can run it): ${connectCommand}`;
    return undefined;
  };

  const edit = (file) => editCommand(file, env);
  /** How the user stores `name`, for this OS. */
  const storeStep = (name, what) =>
    windows
      ? `in PowerShell (outside VS Code), run this; it asks for the ${what}, masked, and stores it for your Windows user:\n` +
        `       ${windowsSetCommand(name)}`
      : `in Terminal, run \`${edit(profile)}\` (outside VS Code: a file open in VS Code is sent to the chat), ` +
        `add these lines at the very end, with your values between the quotes, and save:\n` +
        `       export ${name}="…"   (from https://app.leanscope.ai/, avatar top-right)\n` +
        `       export LEANSCOPE_OPENAI_API_KEY="…"   (optional, needed to run choreos)`;

  if (!readsEnv) {
    say(
      '–',
      client.id === 'claude-code'
        ? 'Claude Code keeps the token and keys in its plugin settings, not in the environment.'
        : "VS Code Local sessions ask for the token in a masked dialog; they don't read the environment, and this check can't see the saved token. " +
          `If the server rejects it: ${replaceToken()}.`,
    );
  }
  let startedWithout; // the "only a restart is missing" step; wrong when the stored token fails too
  for (const s of client.envSecrets(options)) {
    const set = Boolean(env[s.env]?.trim());
    const where = storedIn(s.env);
    const stored =
      where.length > 0
        ? windows ? 'set in your Windows user environment' : `exported in ${where.join(', ')}`
        : windows ? 'not set in your Windows user environment' : 'not exported in any shell profile';
    const mark = set ? '✓' : s.required ? '✗' : '–';
    say(mark, `${s.env}: ${set ? 'set' : 'not set'} in this shell, ${stored}.`);
    if (s.required && !set) {
      ok = false;
      if (where.length === 0 && connectCommand) {
        addStep(replaceToken());
      } else if (where.length === 0) {
        next.push(storeStep(s.env, 'token (from https://app.leanscope.ai/, avatar top-right)'));
        if (windows) next.push(`for an LLM key (optional, needed to run choreos), the same with LEANSCOPE_OPENAI_API_KEY`);
      } else {
        startedWithout = windows
          ? `${s.env} is set for your Windows user, but ${client.name} was started before it was. Nothing needs to change`
          : `${where[0]} has the variable, but ${client.name} was started without it. ` +
            'Started from the Dock or Spotlight, VS Code does not hand your shell profile to Copilot sessions. Nothing in the file needs to change';
        next.push(startedWithout);
      }
    }
  }
  if (readsEnv && !client.envSecrets(options).some((s) => !s.required && env[s.env]?.trim())) {
    say('–', 'No LLM key is set: you can model choreos, but running one needs at least one.');
  }

  // 3. The live probe, with the token this shell sees, or else the stored one.
  const fromStore = !tokenSet && tokenStored.length > 0;
  const stored = (name) => (windows ? userEnv(name, env) : (deps.profileValue ?? profileValue)(name, env));
  const token = tokenSet ? env[TOKEN.env].trim() : fromStore ? stored(TOKEN.env) : '';
  if (!token) {
    const where = windows ? 'your Windows user environment' : 'your profile';
    say('–', `Probe skipped: ${TOKEN.env} isn't set in this shell${fromStore ? `, and it could not be read from ${where}` : ''}.`);
  } else {
    const ask = (value) => probe(deps.probeUrl ?? url(probed), value, doFetch, probed.name);
    const good = (r) => r.ok && (bound === undefined || r.ids.includes(bound));
    const result = await ask(token);
    const which = fromStore ? `the token in ${tokenStored[0]}` : 'that token';
    const refused = result.rejected || (result.ok && !good(result));
    // This process may still carry the old value of a token that was replaced since it started.
    const newer = refused && readsEnv && tokenSet && tokenStored.length > 0 ? stored(TOKEN.env) : '';
    const replaced = Boolean(newer) && newer !== token && good(await ask(newer));
    if (refused && startedWithout) next.splice(next.indexOf(startedWithout), 1);
    if (result.ok && bound !== undefined && !result.ids.includes(bound)) {
      // Accepted, but for another repository: a repository/token mismatch, not a setup problem.
      ok = false;
      say(
        '✗',
        `${probed.name} with ${which}: token for a different repository. It reaches ${result.ids.join(', ') || '(none)'}, ` +
          `but this server is bound to repository ${bound}.`,
      );
      if (!replaced) next.push(
        `put the personal team-repos access token of repository ${bound} into ${TOKEN.env} ` +
          '(https://app.leanscope.ai/, avatar top-right; open that repository first). The configuration is fine: only the token needs to change',
      );
      if (!replaced) addStep(replaceToken() ?? (windows ? windowsSetCommand(TOKEN.env) : `in Terminal, run \`${edit(tokenStored[0] ?? profile)}\` and replace the value of ${TOKEN.env}`));
    } else {
      say(result.ok ? '✓' : '✗', `${probed.name} with ${which}: ${result.text}`);
      if (!result.ok) ok = false;
    }
    if (replaced) {
      say('✓', `The token stored in ${tokenStored[0]} is newer, and it works: ${client.name} still runs with the old one.`);
      next.push('nothing needs to be entered again: only the reload is missing');
    } else if (result.rejected) {
      const step = replaceToken();
      if (step) addStep(`get a fresh personal team-repos access token at https://app.leanscope.ai/ (avatar, top-right)`);
      addStep(step ?? (
        windows
          ? `get a fresh personal team-repos access token at https://app.leanscope.ai/ (avatar, top-right), then in PowerShell (outside VS Code): ${windowsSetCommand(TOKEN.env)}`
          : `get a fresh personal team-repos access token at https://app.leanscope.ai/ (avatar, top-right); in Terminal, run \`${edit(tokenStored[0] ?? profile)}\` and replace the old value between the quotes, save`
      ));
    }
    if (!readsEnv && result.ok) {
      say('–', client.id === 'claude-code'
        ? 'This probe used the environment variable; Claude Code uses the token from its plugin settings. If its servers still fail, run `/plugin configure leanscope-agent-kit@leanscope` (in the VS Code extension: `/plugin` on its own → Installed → leanscope-agent-kit → Configure).'
        : 'This probe used the environment variable; a Local session uses the token typed into its dialog.');
    }
  }

  // 4. What the user does now.
  if (readsEnv && (next.length > 0 || !tokenSet)) {
    next.push(`then reload: ${reload(client.id)}`);
  } else if (readsEnv && ok) {
    lines.push(
      `  This shell sees a working token. If ${client.name} still reports a 401 or a rejected token, it started before the variable was set: ${reload(client.id)}.`,
    );
  }
  if (next.length > 0) lines.push('', 'Next:', ...next.map((n, i) => `  ${i + 1}. ${n}`));
  return { ok, lines: lines.map((l) => l.replaceAll('<project>', context.project)) };
}

/** The LeanScope MCP hosts in a client's file other than the catalog's (e.g. the old dev host). */
function staleHosts(clientId, text, names) {
  const hosts = names.map((name) => hostOf(serverUrl(clientId, text, name))).filter(Boolean);
  return [...new Set(hosts)].filter((h) => h !== MCP_HOST && !MCP_HOST_ALIASES.includes(h));
}

/** The URL `name` is registered at in a client's file, or undefined. */
function serverUrl(clientId, text, name) {
  if (clientId === 'codex') {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^\\[mcp_servers\\.${escaped}\\]\\s*\\nurl = "([^"]+)"`, 'm').exec(text)?.[1];
  }
  try {
    const config = JSON.parse(text);
    return (config.servers ?? config.mcpServers ?? config)?.[name]?.url;
  } catch {
    return undefined;
  }
}

const hostOf = (value) => /^https:\/\/[a-z0-9.-]*\.leanscope\.ai(?=\/mcp\/)/.exec(value ?? '')?.[0];

/** The leanscope-* servers (or, for Claude Code, the enabled plugin) a client's file registers. */
function registeredServers(clientId, text, servers) {
  if (!text) return [];
  if (clientId === 'claude-code') {
    try {
      return JSON.parse(text)?.enabledPlugins?.[`${PLUGIN}@${MARKETPLACE}`] ? [PLUGIN] : [];
    } catch {
      return [];
    }
  }
  if (clientId === 'codex') {
    const names = [...text.matchAll(/^\[mcp_servers\.(leanscope-[a-z0-9-]+)\]$/gm)].map((m) => m[1]);
    return names.filter((n) => servers.some((s) => s.name === n) || repositoryOfServer(n) !== undefined);
  }
  return leanscopeEntries(text).map((e) => e.name);
}

/**
 * A command that opens `file` OUTSIDE VS Code: a file open in VS Code's editor is attached to the
 * chat as context, and with it every secret in it.
 */
function editCommand(file, env) {
  return process.platform === 'darwin' ? `open -e ${file}` : `${env.EDITOR || 'nano'} ${file}`;
}

/**
 * The value an interactive shell gets for `name` from the user's profile, or '' when it can't.
 * Held in memory for the probe only; never printed or returned to the caller's output.
 */
function profileValue(name, env) {
  const shell = env.SHELL || '/bin/zsh';
  const marker = '__LEANSCOPE_CHECK__';
  try {
    const result = spawnSync(shell, ['-i', '-c', `printf '\\n${marker}%s' "$${name}"`], {
      env: { ...env, [name]: '' },
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const out = result.stdout ?? '';
    const at = out.lastIndexOf(marker);
    return at >= 0 ? out.slice(at + marker.length).trim() : '';
  } catch {
    return '';
  }
}

/**
 * Windows: the value of the *user* variable `name` (HKCU\\Environment), read by PowerShell, or ''.
 * It also sees a variable set after this process started. Held in memory for the probe only.
 */
function windowsUserValue(name) {
  try {
    const result = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `[Environment]::GetEnvironmentVariable('${name}', 'User')`],
      { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
    );
    return (result.stdout ?? '').trim();
  } catch {
    return '';
  }
}


/**
 * Ask the server which repositories the token reaches: MCP `initialize`, then `tools/call`
 * `get_credential_permissions` (leanscope-admin, or a repository's root server).
 * Returns { ok, rejected, ids, text }. Never puts the token or the raw answer into `text`.
 */
export async function probe(endpoint, token, doFetch = globalThis.fetch, serverName = 'leanscope-admin') {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${token}`,
  };
  const call = async (id, method, params) => {
    const response = await doFetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      signal: AbortSignal.timeout(15000),
    });
    const session = response.headers.get('mcp-session-id');
    if (session) headers['mcp-session-id'] = session;
    const body = await response.text();
    return { status: response.status, message: parseMessage(body) };
  };

  try {
    const init = await call(1, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'leanscope-agent-kit-check', version: '1' },
    });
    const failed = classify(init, serverName);
    if (failed) return failed;
    const result = await call(2, 'tools/call', { name: 'get_credential_permissions', arguments: {} });
    const failedCall = classify(result, serverName);
    if (failedCall) return failedCall;
    const r = result.message?.result;
    const errorText = r?.content?.find((c) => c.type === 'text')?.text ?? '';
    if (r?.isError) {
      if (/did not accept/i.test(errorText)) {
        return { ok: false, rejected: true, text: 'rejected: LeanScope did not accept the token (wrong, expired or revoked).' };
      }
      return { ok: false, text: `the server couldn't check it: ${errorText.slice(0, 200)}` };
    }
    const answer = r?.structuredContent ?? safeJson(errorText) ?? {};
    const ids = answer.repositoryIds;
    if (Array.isArray(ids)) {
      // `repositoryPathName` (group plus name) comes for an access token only, from servers ≥ 0.16.4.
      const repositoryPathName = typeof answer.repositoryPathName === 'string' && answer.repositoryPathName.trim()
        ? answer.repositoryPathName.trim()
        : undefined;
      return { ok: true, ids, kind: answer.kind, repositoryPathName, text: `ok, the token reaches repository ${ids.join(', ') || '(none)'}.` };
    }
    return { ok: false, text: `unexpected answer from ${serverName}.` };
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? 'timed out' : error?.cause?.code ?? error?.message ?? 'failed';
    return { ok: false, text: `no connection to ${endpoint} (${reason}).` };
  }
}

function classify({ status, message }, serverName) {
  const error = message?.error?.message ?? '';
  if (status === 401 || status === 403) {
    return { ok: false, rejected: true, text: `rejected (HTTP ${status}): the token is wrong, expired or revoked.` };
  }
  if (status === 404 || /Unknown MCP channel/i.test(error)) {
    return { ok: false, text: 'the host has no admin channel (404 / "Unknown MCP channel"): nothing you can fix; tell the LeanScope team.' };
  }
  if (status >= 400) return { ok: false, text: `HTTP ${status} from ${serverName}.` };
  if (message?.error) return { ok: false, text: `error from ${serverName}: ${error.slice(0, 200)}` };
  return undefined;
}

/** A JSON-RPC message from a JSON body or the first `data:` line of an SSE body. */
function parseMessage(body) {
  const direct = safeJson(body);
  if (direct) return direct;
  const data = body.split('\n').find((l) => l.startsWith('data:'));
  return data ? safeJson(data.slice(5).trim()) : undefined;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
