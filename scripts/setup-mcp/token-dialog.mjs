// `--connect`: ask the user for their LeanScope token in a masked window of their OS, so the value
// never passes through the chat, a command line, shell history or the agent that runs the script.
// The value is returned in memory only: never printed, logged or written here.
//
//   macOS    osascript `display dialog … with hidden answer`
//   Windows  Windows PowerShell with a small WinForms box (`UseSystemPasswordChar`)
//   Linux    zenity --password, else kdialog --password
//   --tty    a masked prompt in the terminal the user runs the script in (the fallback when no
//            window is possible, e.g. on a Linux machine without a desktop)

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const TITLE = 'LeanScope';
const TEXT =
  'Paste your LeanScope personal team-repos access token.\n\n' +
  'You find it at app.leanscope.ai: avatar, top-right.\n' +
  'It goes straight to your system\'s secure storage. Nobody sees it, the AI agent neither.';

/** Long enough for the user to fetch the token in the browser. */
const TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Ask for the token. Returns { status: 'ok', value } | { status: 'cancelled' } |
 * { status: 'unavailable', reason }. `deps` for tests: `platform`, `spawn` (spawnSync's shape),
 * `stubFile` (read the token from this file instead of asking; an empty file means "cancelled").
 * `problem`: why the last token didn't work, shown above the question when asking again.
 */
export async function askToken(options = {}) {
  const answer = await ask(options);
  if (answer.status !== 'ok') return answer;
  const value = cleanToken(answer.value);
  return value ? { status: 'ok', value } : { status: 'cancelled' };
}

/** The bare token: people also paste `Bearer …`, a whole `Authorization:` header, or quotes. */
export const cleanToken = (text) =>
  text
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/^authorization:\s*/i, '')
    .replace(/^bearer(\s+|$)/i, '')
    .trim();

async function ask({ platform = process.platform, spawn = spawnSync, stubFile, tty = false, problem }) {
  const text = problem ? `${problem}\n\n${TEXT}` : TEXT;
  if (stubFile) {
    const value = readFileSync(stubFile, 'utf8').trim();
    return value ? { status: 'ok', value } : { status: 'cancelled' };
  }
  if (tty) return askInTerminal(text);
  if (platform === 'darwin') return fromWindow(spawn, 'osascript', macArgs(text), { cancelled: (r) => /-128|cancel/i.test(r.stderr ?? '') });
  if (platform === 'win32') {
    return fromWindow(
      spawn,
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encodePowerShell(windowsScript(text))],
      { cancelled: (r) => r.status === 2 },
    );
  }
  for (const [command, args] of [
    ['zenity', ['--password', `--title=${problem ? `${TITLE}: ${problem}` : TITLE}`]],
    ['kdialog', ['--password', text, '--title', TITLE]],
  ]) {
    const result = fromWindow(spawn, command, args, { cancelled: (r) => r.status === 1 });
    if (result.status !== 'unavailable') return result;
  }
  return { status: 'unavailable', reason: 'no zenity or kdialog to open a window' };
}

function fromWindow(spawn, command, args, { cancelled }) {
  const result = spawn(command, args, {
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  if (result.error?.code === 'ENOENT') return { status: 'unavailable', reason: `${command} is not installed` };
  if (result.error?.code === 'ETIMEDOUT' || result.signal) return { status: 'cancelled' };
  if (result.error) return { status: 'unavailable', reason: `${command} failed (${result.error.code ?? result.error.message})` };
  if (result.status !== 0) {
    return cancelled(result) ? { status: 'cancelled' } : { status: 'unavailable', reason: `${command} exited with ${result.status}` };
  }
  const value = (result.stdout ?? '').trim();
  return value ? { status: 'ok', value } : { status: 'cancelled' };
}

/** AppleScript string literal. */
const appleString = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function macArgs(text) {
  // `activate` brings the dialog in front of the editor the agent runs in.
  return [
    '-e', 'activate',
    '-e',
    `display dialog ${appleString(text)} with title ${appleString(TITLE)} default answer "" with hidden answer ` +
      'buttons {"Cancel", "OK"} default button "OK" cancel button "Cancel" with icon note',
    '-e', 'text returned of result',
  ];
}

/** PowerShell single-quoted literal. */
const psString = (text) => `'${text.replace(/'/g, "''")}'`;

function windowsScript(text) {
  return [
    'Add-Type -AssemblyName System.Windows.Forms',
    'Add-Type -AssemblyName System.Drawing',
    '$f = New-Object Windows.Forms.Form',
    `$f.Text = ${psString(TITLE)}`,
    '$f.Width = 480; $f.Height = 280; $f.StartPosition = "CenterScreen"; $f.TopMost = $true',
    '$f.FormBorderStyle = "FixedDialog"; $f.MaximizeBox = $false; $f.MinimizeBox = $false',
    '$l = New-Object Windows.Forms.Label',
    `$l.Text = ${psString(text.replace(/\n\n/g, '\n'))}`,
    '$l.SetBounds(12, 12, 440, 120)',
    '$t = New-Object Windows.Forms.TextBox',
    '$t.UseSystemPasswordChar = $true',
    '$t.SetBounds(12, 140, 440, 24)',
    '$ok = New-Object Windows.Forms.Button; $ok.Text = "OK"; $ok.SetBounds(296, 180, 75, 28)',
    '$ok.DialogResult = [Windows.Forms.DialogResult]::OK',
    '$no = New-Object Windows.Forms.Button; $no.Text = "Cancel"; $no.SetBounds(377, 180, 75, 28)',
    '$no.DialogResult = [Windows.Forms.DialogResult]::Cancel',
    '$f.AcceptButton = $ok; $f.CancelButton = $no',
    '$f.Controls.AddRange(@($l, $t, $ok, $no))',
    '$f.Add_Shown({ $f.Activate(); $t.Focus() })',
    'if ($f.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { exit 2 }',
    '[Console]::Out.Write($t.Text)',
  ].join('\n');
}

/** `-EncodedCommand` takes UTF-16LE base64: no quoting of the script on the command line. */
export const encodePowerShell = (script) => Buffer.from(script, 'utf16le').toString('base64');

/** A masked prompt in the terminal: nothing is echoed. */
function askInTerminal(text) {
  const input = process.stdin;
  if (!input.isTTY) return Promise.resolve({ status: 'unavailable', reason: 'not a terminal' });
  process.stderr.write(`${text}\n\nToken (hidden): `);
  return new Promise((resolve) => {
    let value = '';
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    const done = (result) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener('data', onData);
      process.stderr.write('\n');
      resolve(result);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return done(value.trim() ? { status: 'ok', value: value.trim() } : { status: 'cancelled' });
        if (char === '\u0003' || char === '\u001b') return done({ status: 'cancelled' });
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    input.on('data', onData);
  });
}
