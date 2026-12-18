// `--connect`: store a repository's token as `LEANSCOPE_MCP_TOKEN_<id>`, where the user's clients
// read it, without the value ever appearing in a process's arguments, the shell history or the
// script's output. Every command gets the value on its stdin.
//
//   macOS    the login Keychain (`security -i`, item `LEANSCOPE_MCP_TOKEN_<id>`, named like the
//            variable it feeds), and a profile line
//            that reads it from there: `export LEANSCOPE_MCP_TOKEN_<id>="$(security find-generic-password …)"`
//   Windows  a user environment variable (HKCU\Environment), set by PowerShell from stdin
//   Linux    the Secret Service (`secret-tool store`, service `LEANSCOPE_MCP_TOKEN_<id>`) and a profile
//            line that reads it; without
//            secret-tool, an `export` line with the value in the profile (the manual way, warned)

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repositoryTokenEnv } from './catalog.mjs';
import { encodePowerShell } from './token-dialog.mjs';

/** The profile a new terminal reads, by login shell. */
export function defaultProfile(home, env = process.env) {
  return join(home, (env.SHELL ?? '').endsWith('bash') ? '.bashrc' : '.zshrc');
}

/**
 * Store `value` for `repositoryId`. Returns { ok, where, warning? } or { ok: false, reason }.
 * `deps` for tests: `platform`, `run` (spawnSync's shape), `home`, `env`, `user`.
 */
export function storeToken(repositoryId, value, deps = {}) {
  const platform = deps.platform ?? process.platform;
  const run = deps.run ?? spawnSync;
  const env = deps.env ?? process.env;
  const home = deps.home;
  const name = repositoryTokenEnv(repositoryId);
  // The stored item carries the variable's name, so the two can't be told apart by mistake.
  const item = name;
  // Before 0.9.0 the manual instructions named it `leanscope-token-<id>`: that one goes.
  const oldItem = `leanscope-token-${repositoryId}`;

  if (platform === 'win32') {
    const script = `$v = [Console]::In.ReadLine(); [Environment]::SetEnvironmentVariable('${name}', $v, 'User')`;
    const result = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShell(script)], {
      input: `${value}\n`,
      encoding: 'utf8',
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    });
    if (failed(result)) return { ok: false, reason: `PowerShell could not set ${name} (${why(result)})` };
    return { ok: true, where: `your Windows user environment (${name})` };
  }

  const profile = defaultProfile(home, env);
  if (platform === 'darwin') {
    const user = deps.user ?? env.USER ?? 'leanscope';
    // `security -i` reads commands from stdin; -U updates an existing item.
    const command = `add-generic-password -U -s ${quote(item)} -a ${quote(user)} -l ${quote(`LeanScope token, repository ${repositoryId}`)} -w ${quote(value)}\n`;
    const result = run('security', ['-i'], { input: command, encoding: 'utf8', stdio: ['pipe', 'ignore', 'pipe'] });
    if (failed(result) || /error/i.test(result.stderr ?? '')) {
      return { ok: false, reason: `the Keychain refused the token (${why(result)})` };
    }
    // No secret in these arguments: only the old item's name. A missing old item is fine.
    run('security', ['delete-generic-password', '-s', oldItem], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'ignore'] });
    setProfileLine(profile, name, `"$(security find-generic-password -s ${item} -w 2>/dev/null)"`);
    return { ok: true, where: `your login Keychain (item ${item}), read by ${profile} into ${name}` };
  }

  const result = run('secret-tool', ['store', `--label=LeanScope token, repository ${repositoryId}`, 'service', item], {
    input: value,
    encoding: 'utf8',
    stdio: ['pipe', 'ignore', 'pipe'],
  });
  if (!failed(result)) {
    run('secret-tool', ['clear', 'service', oldItem], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'ignore'] });
    setProfileLine(profile, name, `"$(secret-tool lookup service ${item} 2>/dev/null)"`);
    return { ok: true, where: `your Secret Service keyring (${item}), read by ${profile} into ${name}` };
  }
  setProfileLine(profile, name, quote(value));
  return {
    ok: true,
    where: `${profile} (${name})`,
    warning: `secret-tool is not available, so the token is in ${profile} as plain text, as with a manual setup.`,
  };
}

/**
 * `--remove-repository`: forget what `storeToken` (or the manual instructions) stored for
 * `repositoryId`. Nothing here sees the value: commands get only names. Returns the list of what
 * was removed, in words ([] when nothing was there). `dryRun` only says what it would remove.
 */
export function forgetToken(repositoryId, deps = {}) {
  const platform = deps.platform ?? process.platform;
  const run = deps.run ?? spawnSync;
  const env = deps.env ?? process.env;
  const name = repositoryTokenEnv(repositoryId);
  const items = [name, `leanscope-token-${repositoryId}`];
  const quiet = { encoding: 'utf8', stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true };
  const removed = [];

  if (platform === 'win32') {
    const read = `if ([Environment]::GetEnvironmentVariable('${name}', 'User') -ne $null) { 'set' }`;
    const set = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShell(read)], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    });
    if ((set.stdout ?? '').trim() === 'set') {
      if (!deps.dryRun) {
        const clear = `[Environment]::SetEnvironmentVariable('${name}', $null, 'User')`;
        run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShell(clear)], quiet);
      }
      removed.push(`the Windows user variable ${name}`);
    }
    return removed;
  }

  for (const item of items) {
    const [find, remove] =
      platform === 'darwin'
        ? [['security', ['find-generic-password', '-s', item]], ['security', ['delete-generic-password', '-s', item]]]
        : [['secret-tool', ['lookup', 'service', item]], ['secret-tool', ['clear', 'service', item]]];
    const found = run(find[0], find[1], quiet);
    if (failed(found)) continue;
    if (!deps.dryRun) run(remove[0], remove[1], quiet);
    removed.push(platform === 'darwin' ? `the Keychain item ${item}` : `the keyring entry ${item}`);
  }
  const profile = defaultProfile(deps.home, env);
  if (removeProfileLine(profile, name, deps.dryRun)) removed.push(`the ${name} line in ${profile}`);
  return removed;
}

/** Drop our line for `name` (and its marker) from the profile. True when there was one. */
function removeProfileLine(profile, name, dryRun) {
  if (!existsSync(profile)) return false;
  const lines = readFileSync(profile, 'utf8').split('\n');
  const ours = new RegExp(`^\\s*(export\\s+)?${name}=`);
  const marker = `# LeanScope agent kit: ${name}`;
  const kept = lines.filter((l) => !ours.test(l) && l.trim() !== marker);
  if (kept.length === lines.length) return false;
  if (!dryRun) writeFileSync(profile, kept.join('\n').replace(/\n{3,}/g, '\n\n'));
  return true;
}

/** Replace our line for `name` in the profile, or append it once, marked. */
function setProfileLine(profile, name, valueExpression) {
  const line = `export ${name}=${valueExpression}`;
  const marker = `# LeanScope agent kit: ${name}`;
  const text = existsSync(profile) ? readFileSync(profile, 'utf8') : '';
  const lines = text.split('\n');
  const at = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?${name}=`).test(l));
  if (at >= 0) {
    lines[at] = line;
    writeFileSync(profile, lines.join('\n'));
    return;
  }
  appendFileSync(profile, `${text && !text.endsWith('\n') ? '\n' : ''}\n${marker}\n${line}\n`);
}

/** A double-quoted string for `security -i` and sh: tokens are base64url, quoting is a safeguard. */
const quote = (text) => `"${String(text).replace(/(["\\$`])/g, '\\$1')}"`;

const failed = (result) => Boolean(result.error) || result.status !== 0;
const why = (result) => result.error?.code ?? `exit ${result.status}`;
