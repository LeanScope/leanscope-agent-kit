// Tests for scripts/setup-mcp.mjs. Zero dependencies: `node --test 'scripts/**/*.test.mjs'`.
//
// The first block pins what the script wrote before the refactor into one writer per client
// (characterization). It may change only where a change is intended.

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'setup-mcp.mjs');
const { MCP_HOST: HOST, AGENT_API_DOCS, STAGE } = await import('./setup-mcp/catalog.mjs');

/** Run the script in a fresh project dir (and a fresh HOME); returns { dir, home, out }. */
function run(args, { dir = mkdtempSync(join(tmpdir(), 'setup-mcp-')), env = {} } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const out = execFileSync(process.execPath, [script, '--project', dir, ...args], {
    env: { PATH: process.env.PATH, HOME: home, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { dir, home, out };
}

/** Like `run`, but also returns stderr (needs spawnSync). */
function runAll(args, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const result = spawnSync(process.execPath, [script, '--project', dir, ...args], {
    env: { PATH: process.env.PATH, HOME: home, ...env },
    encoding: 'utf8',
  });
  return { dir, home, out: result.stdout, stderr: result.stderr, status: result.status };
}

const read = (...parts) => readFileSync(join(...parts), 'utf8');
const json = (...parts) => JSON.parse(read(...parts));

const envServers = (withType) => {
  const type = withType ? { type: 'http' } : {};
  const auth = 'Bearer ${env:LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN}';
  return {
    'leanscope-admin': { ...type, url: `${HOST}/mcp/admin`, headers: { Authorization: auth } },
    'leanscope-graphql': { ...type, url: `${HOST}/mcp/graphql-v2`, headers: { Authorization: auth } },
    'leanscope-agents': {
      ...type,
      url: `${HOST}/mcp/agents`,
      headers: {
        Authorization: auth,
        'X-LeanScope-Key-OpenAI': '${env:LEANSCOPE_OPENAI_API_KEY}',
        'X-LeanScope-Key-Anthropic': '${env:LEANSCOPE_ANTHROPIC_API_KEY}',
        'X-LeanScope-Key-Mistral': '${env:LEANSCOPE_MISTRAL_API_KEY}',
        'X-LeanScope-Key-Google': '${env:LEANSCOPE_GOOGLE_API_KEY}',
        'X-LeanScope-Key-ElevenLabs': '${env:LEANSCOPE_ELEVENLABS_API_KEY}',
        'X-LeanScope-Key-TypeSafe': '${env:LEANSCOPE_TYPESAFE_API_KEY}',
      },
    },
    'leanscope-catalog': { ...type, url: `${HOST}/mcp/catalog`, headers: { Authorization: auth } },
  };
};

const CODEX_BLOCK = `# >>> leanscope agent-kit (managed by scripts/setup-mcp.mjs) >>>
[mcp_servers.leanscope-admin]
url = "${HOST}/mcp/admin"
bearer_token_env_var = "LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN"

[mcp_servers.leanscope-graphql]
url = "${HOST}/mcp/graphql-v2"
bearer_token_env_var = "LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN"

[mcp_servers.leanscope-agents]
url = "${HOST}/mcp/agents"
bearer_token_env_var = "LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN"
env_http_headers = { "X-LeanScope-Key-OpenAI" = "LEANSCOPE_OPENAI_API_KEY", "X-LeanScope-Key-Anthropic" = "LEANSCOPE_ANTHROPIC_API_KEY", "X-LeanScope-Key-Mistral" = "LEANSCOPE_MISTRAL_API_KEY", "X-LeanScope-Key-Google" = "LEANSCOPE_GOOGLE_API_KEY", "X-LeanScope-Key-ElevenLabs" = "LEANSCOPE_ELEVENLABS_API_KEY", "X-LeanScope-Key-TypeSafe" = "LEANSCOPE_TYPESAFE_API_KEY" }

[mcp_servers.leanscope-catalog]
url = "${HOST}/mcp/catalog"
bearer_token_env_var = "LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN"
# <<< leanscope agent-kit <<<`;

// --- characterization -----------------------------------------------------------------------

test('vscode with env secrets: ${env:…} references, type http', () => {
  const { dir } = run(['--vendors', 'vscode', '--secrets', 'env']);
  assert.deepEqual(json(dir, '.vscode', 'mcp.json'), { servers: envServers(true) });
});

test('cursor: ${env:…} references, no type', () => {
  const { dir } = run(['--vendors', 'cursor']);
  assert.deepEqual(json(dir, '.cursor', 'mcp.json'), { mcpServers: envServers(false) });
});

test('codex: one managed block in .codex/config.toml', () => {
  const { dir } = run(['--vendors', 'codex']);
  assert.equal(read(dir, '.codex', 'config.toml'), `${CODEX_BLOCK}\n`);
});

test('json clients keep servers and keys that are not ours', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  mkdirSync(join(dir, '.cursor'));
  writeFileSync(
    join(dir, '.cursor', 'mcp.json'),
    JSON.stringify({ other: 1, mcpServers: { mine: { url: 'x' } } }),
  );
  run(['--vendors', 'cursor'], { dir });
  const config = json(dir, '.cursor', 'mcp.json');
  assert.equal(config.other, 1);
  assert.deepEqual(config.mcpServers.mine, { url: 'x' });
  assert.ok(config.mcpServers['leanscope-agents']);
});

test('codex replaces only its own block', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  mkdirSync(join(dir, '.codex'));
  const before = 'model = "o3"\n';
  const after = '\n[mcp_servers.mine]\nurl = "x"\n';
  writeFileSync(join(dir, '.codex', 'config.toml'), `${before}\n# >>> leanscope agent-kit (managed by scripts/setup-mcp.mjs) >>>\nold\n# <<< leanscope agent-kit <<<${after}`);
  run(['--vendors', 'codex'], { dir });
  assert.equal(read(dir, '.codex', 'config.toml'), `${before}\n${CODEX_BLOCK}${after}`);
});

// --- vscode prompts for secrets (intended change: the default was env) ------------------------

test('vscode by default prompts for the token and the OpenAI key only', () => {
  const { dir } = run(['--clients', 'vscode']);
  const config = json(dir, '.vscode', 'mcp.json');
  assert.deepEqual(
    config.inputs.map((i) => [i.id, i.type, i.password]),
    [
      ['leanscope-token', 'promptString', true],
      ['leanscope-openai', 'promptString', true],
    ],
  );
  assert.deepEqual(config.servers['leanscope-agents'].headers, {
    Authorization: 'Bearer ${input:leanscope-token}',
    'X-LeanScope-Key-OpenAI': '${input:leanscope-openai}',
  });
  assert.equal(config.servers['leanscope-admin'].url, `${HOST}/mcp/admin`);
  assert.doesNotMatch(read(dir, '.vscode', 'mcp.json'), /\$\{env:/);
});

test('vscode --keys picks the prompted LLM keys', () => {
  const { dir } = run(['--clients', 'vscode', '--keys', 'anthropic,mistral']);
  const config = json(dir, '.vscode', 'mcp.json');
  assert.deepEqual(
    config.inputs.map((i) => i.id),
    ['leanscope-token', 'leanscope-anthropic', 'leanscope-mistral'],
  );
});

test('vscode switching to env drops our inputs and keeps everyone else’s', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  mkdirSync(join(dir, '.vscode'));
  writeFileSync(
    join(dir, '.vscode', 'mcp.json'),
    JSON.stringify({ inputs: [{ type: 'promptString', id: 'other' }], servers: {} }),
  );
  run(['--clients', 'vscode'], { dir });
  assert.equal(json(dir, '.vscode', 'mcp.json').inputs.length, 3);
  run(['--clients', 'vscode', '--secrets', 'env'], { dir });
  assert.deepEqual(json(dir, '.vscode', 'mcp.json').inputs, [{ type: 'promptString', id: 'other' }]);
});

// --- copilot-cli -------------------------------------------------------------------------------

test('copilot-cli writes the user-level config with ${VAR} headers and keeps other servers', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  mkdirSync(join(home, '.copilot'));
  writeFileSync(
    join(home, '.copilot', 'mcp-config.json'),
    JSON.stringify({ mcpServers: { 'open-knowledge': { command: 'ok' } } }),
  );
  runAll(['--clients', 'copilot-cli'], { COPILOT_HOME: join(home, '.copilot') });
  const { mcpServers } = json(home, '.copilot', 'mcp-config.json');
  assert.deepEqual(mcpServers['open-knowledge'], { command: 'ok' });
  assert.deepEqual(mcpServers['leanscope-graphql'], {
    type: 'http',
    url: `${HOST}/mcp/graphql-v2`,
    headers: { Authorization: 'Bearer ${LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN}' },
    tools: ['*'],
  });
  assert.equal(
    mcpServers['leanscope-agents'].headers['X-LeanScope-Key-OpenAI'],
    '${LEANSCOPE_OPENAI_API_KEY:-}',
  );
});

// --- claude-code -------------------------------------------------------------------------------

test('claude-code enables the kit plugin in .claude/settings.json and keeps other settings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  mkdirSync(join(dir, '.claude'));
  writeFileSync(
    join(dir, '.claude', 'settings.json'),
    JSON.stringify({ permissions: { allow: ['x'] }, enabledPlugins: { 'other@m': false } }),
  );
  const { out } = run(['--clients', 'claude-code'], { dir });
  const settings = json(dir, '.claude', 'settings.json');
  assert.deepEqual(settings.permissions, { allow: ['x'] });
  assert.deepEqual(settings.enabledPlugins, { 'other@m': false, 'leanscope-agent-kit@leanscope': true });
  assert.deepEqual(settings.extraKnownMarketplaces, {
    leanscope: { source: { source: 'github', repo: 'leanscope/leanscope-agent-kit' } },
  });
  assert.doesNotMatch(read(dir, '.claude', 'settings.json'), /TOKEN|API_KEY/);
  assert.match(out, /\/plugin configure leanscope-agent-kit@leanscope/);
});

test('claude-code migrates the pre-0.4.2 plugin id and the old repo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  mkdirSync(join(dir, '.claude'));
  writeFileSync(
    join(dir, '.claude', 'settings.json'),
    JSON.stringify({
      extraKnownMarketplaces: { leanscope: { source: { source: 'github', repo: 'leanscope/agent-kit' } } },
      enabledPlugins: { 'agent-kit@leanscope': true },
    }),
  );
  run(['--clients', 'claude-code'], { dir });
  const settings = json(dir, '.claude', 'settings.json');
  assert.deepEqual(settings.enabledPlugins, { 'leanscope-agent-kit@leanscope': true });
  assert.deepEqual(settings.extraKnownMarketplaces, {
    leanscope: { source: { source: 'github', repo: 'leanscope/leanscope-agent-kit' } },
  });
});

test('vscode promises the masked prompt for Local sessions only, and sends Copilot sessions to copilot-cli', () => {
  const { out } = run(['--clients', 'vscode']);
  assert.match(out, /This covers Local sessions only/);
  assert.match(out, /Copilot sessions \(Session Target "Copilot"\) and Copilot CLI never show this prompt/);
  assert.match(out, /they need --clients copilot-cli/);
});

test('copilot-cli (Copilot CLI and VS Code Copilot sessions) promises no prompt and says how to reload', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const { out } = runAll(['--clients', 'copilot-cli'], { COPILOT_HOME: home });
  assert.doesNotMatch(out, /masked|asks for/i);
  assert.match(out, /there is no input prompt/);
  assert.match(out, /start it from a new terminal \(`code \.`\), then open a new Copilot session/);
  const text = read(home, 'mcp-config.json');
  assert.doesNotMatch(text, /\$\{input:|\$\{env:/); // the portable format resolves neither
  assert.ok(JSON.parse(text).mcpServers, 'portable format uses mcpServers, not servers');
});

// --- variable names: exactly the ones in .env.example --------------------------------------------

const kit = join(here, '..');
const ENV_NAMES = [...read(kit, '.env.example').matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]);

test('.env.example and the catalog name the same variables', async () => {
  const { SECRETS } = await import('./setup-mcp/catalog.mjs');
  assert.deepEqual(SECRETS.map((s) => s.env).sort(), [...ENV_NAMES].sort());
});

test('every env-reading config references only .env.example names', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const { dir } = run(['--clients', 'vscode,cursor,codex,copilot-cli', '--secrets', 'env'], {
    env: { COPILOT_HOME: home },
  });
  const texts = [
    read(dir, '.vscode', 'mcp.json'),
    read(dir, '.cursor', 'mcp.json'),
    read(dir, '.codex', 'config.toml'),
    read(home, 'mcp-config.json'),
  ];
  for (const text of texts) {
    const names = [...text.matchAll(/\b(LEANSCOPE_[A-Z_]+|[A-Z]+_API_KEY|[A-Z]+_TOKEN)\b/g)].map((m) => m[1]);
    assert.ok(names.length > 0);
    for (const name of names) assert.ok(ENV_NAMES.includes(name), `${name} is not in .env.example`);
  }
});

test('the docs and skills name no variable that .env.example lacks', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: kit,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => /\.(md|mjs|json)$/.test(f))
    .filter((f) => !f.endsWith('.test.mjs') && f !== 'RELEASES.md'); // history may name old variables
  for (const file of files) {
    let text;
    try {
      text = read(kit, file);
    } catch {
      continue;
    }
    // Secret names only (other LEANSCOPE_* variables, such as a worker's settings, are fine).
    // `\b` doesn't match after `_`, so the second half finds bare `OPENAI_API_KEY` & co. only.
    for (const [name] of text.matchAll(/\bLEANSCOPE_[A-Z_]*(?:TOKEN|API_KEY)\b|\b(?:OPENAI|ANTHROPIC|MISTRAL|GOOGLE|ELEVENLABS|TYPESAFE)_API_KEY\b/g)) {
      assert.ok(ENV_NAMES.includes(name), `${file}: ${name} — use the names in .env.example`);
    }
  }
});

// --- the other files VS Code and Copilot CLI load ------------------------------------------------

test('a root .mcp.json with leanscope-* servers is reported, never changed, and no value is printed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  const literal = 'not-a-real-token-0000';
  const root = JSON.stringify({
    mcpServers: {
      'leanscope-agents': {
        url: 'x',
        headers: { Authorization: 'Bearer ${LEANSCOPE_TOKEN}', 'X-LeanScope-Key-OpenAI': '${OPENAI_API_KEY}' },
      },
      'leanscope-admin': { url: 'x', headers: { Authorization: `Bearer ${literal}` } },
      mine: { url: 'y' },
    },
  });
  writeFileSync(join(dir, '.mcp.json'), root);
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const result = spawnSync(process.execPath, [script, '--project', dir, '--clients', 'vscode'], {
    env: { PATH: process.env.PATH, HOME: home },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /Authorization references \$\{LEANSCOPE_TOKEN\}, which this kit doesn't define/);
  assert.match(result.stderr, /X-LeanScope-Key-OpenAI references \$\{OPENAI_API_KEY\}/);
  assert.match(result.stderr, /leanscope-admin: Authorization holds a literal value/);
  assert.match(result.stderr, /\.mcp\.json also registers leanscope-agents, leanscope-admin/);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(literal), 'a header value was printed');
  assert.equal(read(dir, '.mcp.json'), root); // read-only
  assert.doesNotMatch(read(dir, '.vscode', 'mcp.json'), /LEANSCOPE_TOKEN|OPENAI_API_KEY"/); // nothing carried over
});

test('servers in both .vscode/mcp.json and the Copilot user config are reported as duplicates', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const env = { COPILOT_HOME: home, LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN: 'set' };
  const first = runAll(['--clients', 'vscode'], env);
  assert.doesNotMatch(first.stderr, /twice/);
  const second = spawnSync(process.execPath, [script, '--project', first.dir, '--clients', 'copilot-cli'], {
    env: { PATH: process.env.PATH, HOME: first.home, ...env },
    encoding: 'utf8',
  });
  assert.match(second.stderr, /now in .*\.vscode\/mcp\.json and in .*mcp-config\.json/s);
  assert.match(second.stderr, /Keep one/);
  // Both files keep working as they are: the script reports, it doesn't delete.
  assert.ok(json(first.dir, '.vscode', 'mcp.json').servers['leanscope-admin']);
});

test('an empty root .mcp.json is reported as a leftover', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  writeFileSync(join(dir, '.mcp.json'), '{\n  "mcpServers": {\n  }\n}\n');
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const result = spawnSync(process.execPath, [script, '--project', dir, '--clients', 'vscode'], {
    env: { PATH: process.env.PATH, HOME: home },
    encoding: 'utf8',
  });
  assert.match(result.stderr, /\.mcp\.json registers no MCP server at all/);
  assert.match(result.stderr, /--clean-root/);
  assert.ok(existsSync(join(dir, '.mcp.json'))); // reported, not deleted
});

// --- --clean-root ---------------------------------------------------------------------------------

const ROOT_MIXED = {
  mcpServers: { 'leanscope-admin': { url: 'x' }, 'leanscope-agents': { url: 'x' }, mine: { url: 'y' } },
  inputs: [{ id: 'leanscope-token' }, { id: 'other' }],
};

test('--clean-root removes only the leanscope-* servers and inputs, and keeps the rest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify(ROOT_MIXED));
  run(['--clean-root'], { dir });
  assert.deepEqual(json(dir, '.mcp.json'), { mcpServers: { mine: { url: 'y' } }, inputs: [{ id: 'other' }] });
});

test('--clean-root deletes the file when nothing else is left, and an already empty one', () => {
  for (const content of [
    JSON.stringify({ mcpServers: { 'leanscope-graphql': { url: 'x' } }, inputs: [{ id: 'leanscope-token' }] }),
    '{\n  "mcpServers": {\n  }\n}\n',
    '',
  ]) {
    const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
    writeFileSync(join(dir, '.mcp.json'), content);
    const { out } = run(['--clean-root'], { dir });
    assert.match(out, /deleted/);
    assert.ok(!existsSync(join(dir, '.mcp.json')), `still there: ${JSON.stringify(content)}`);
  }
});

test('--clean-root --dry-run changes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  writeFileSync(join(dir, '.mcp.json'), '{"mcpServers":{}}');
  const { out } = run(['--clean-root', '--dry-run'], { dir });
  assert.match(out, /would delete/);
  assert.equal(read(dir, '.mcp.json'), '{"mcpServers":{}}');
});

test('--clean-root leaves a file without leanscope-* servers alone, and copes with no file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  assert.match(run(['--clean-root'], { dir }).out, /nothing to clean/);
  const mine = '{"mcpServers":{"mine":{"url":"y"}}}';
  writeFileSync(join(dir, '.mcp.json'), mine);
  run(['--clean-root'], { dir });
  assert.equal(read(dir, '.mcp.json'), mine);
});

// --- --check ------------------------------------------------------------------------------------

const FAKE_TOKEN = 'fake-token-not-real-4711';

/** Run `--check` without blocking this process, so an in-process stub server can answer. */
function runCheck(args, { dir = mkdtempSync(join(tmpdir(), 'setup-mcp-')), home, env = {} } = {}) {
  home ??= mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, '--project', dir, '--check', ...args], {
      env: { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot'), SHELL: '/bin/zsh', ...env },
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => done({ out, status, dir, home }));
  });
}

/** A stand-in for leanscope-admin: answers like the hosted channel for `respond(token)`. */
async function adminStub(respond) {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
      const { id, method } = JSON.parse(body);
      const answer = respond(token, method);
      if (answer.status) {
        res.writeHead(answer.status).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result: answer.result }));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/mcp/admin`, close: () => server.close() };
}

const permissions = (repositoryIds) => (token, method) =>
  method === 'initialize'
    ? { result: { protocolVersion: '2025-03-26', capabilities: {}, serverInfo: { name: 'stub', version: '1' } } }
    : { result: { content: [{ type: 'text', text: '{}' }], structuredContent: { kind: 'access-token', repositoryIds } } };

test('--check: no token anywhere → exit 1, names the variable and one command to open the profile', async () => {
  const { out, status } = await runCheck(['--clients', 'copilot-cli']);
  assert.equal(status, 1);
  assert.match(out, /LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN: not set in this shell, not exported/);
  assert.match(out, /Next:/);
  // Opens the profile outside VS Code (an open editor tab is sent to the chat) and shows the lines.
  assert.match(out, /`(open -e|nano|vi) .*\.zshrc`/);
  assert.doesNotMatch(out, /`code [^`]*\.zshrc`/);
  assert.match(out, /export LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN="…"/);
  assert.match(out, /doesn't exist yet/); // no config written yet
});

test('--check: finds the export line in a shell profile by name, and never prints its value', async () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  writeFileSync(join(home, '.zshrc'), `export LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN=${FAKE_TOKEN}\n`);
  const { out } = await runCheck(['--clients', 'copilot-cli', '--probe-url', 'http://127.0.0.1:9/x'], { home });
  assert.match(out, /not set in this shell, exported in .*\.zshrc/);
  assert.ok(!out.includes(FAKE_TOKEN), 'the value was printed');
});

test('--check: token only in the profile → probes that token, and blames the start, not the file', async (t) => {
  if (spawnSync('zsh', ['-c', 'true']).status !== 0) return t.skip('no zsh here');
  let received;
  const stub = await adminStub((token, method) => {
    received = token;
    return permissions([12345])(token, method);
  });
  try {
    const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
    writeFileSync(join(home, '.zshrc'), `export LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN="${FAKE_TOKEN}"\n`);
    const { out } = await runCheck(['--clients', 'copilot-cli', '--probe-url', stub.url], { home });
    assert.equal(received, FAKE_TOKEN); // read from the profile by an interactive shell
    assert.match(out, /with the token in .*\.zshrc: ok, the token reaches repository 12345/);
    assert.match(out, /was started without it/);
    assert.match(out, /Reload Window or reopening it from the Dock is not enough/);
    assert.doesNotMatch(out, /spelling/);
    assert.ok(!out.includes(FAKE_TOKEN), 'the value was printed');
  } finally {
    stub.close();
  }
});

test('--check probes leanscope-admin: a rejected token is named, a good one shows its repository', async () => {
  const rejecting = await adminStub(() => ({ status: 401 }));
  const accepting = await adminStub(permissions([12345]));
  try {
    const env = { LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN: FAKE_TOKEN };
    const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
    const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
    execFileSync(process.execPath, [script, '--project', dir, '--clients', 'copilot-cli'], {
      env: { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot'), ...env },
      stdio: 'ignore',
    });

    const bad = await runCheck(['--clients', 'copilot-cli', '--probe-url', rejecting.url], { dir, home, env });
    assert.equal(bad.status, 1);
    assert.match(bad.out, /rejected \(HTTP 401\)/);
    assert.match(bad.out, /app\.leanscope\.ai/);
    assert.ok(!bad.out.includes(FAKE_TOKEN), 'the token was printed');

    const good = await runCheck(['--clients', 'copilot-cli', '--probe-url', accepting.url], { dir, home, env });
    assert.match(good.out, /registers leanscope-admin, leanscope-graphql, leanscope-agents, leanscope-catalog/);
    assert.match(good.out, /ok, the token reaches repository 12345/);
    assert.ok(!good.out.includes(FAKE_TOKEN), 'the token was printed');
  } finally {
    rejecting.close();
    accepting.close();
  }
});

test('--check: a tool error "did not accept" counts as rejected; no connection is named as such', async () => {
  const refusing = await adminStub((token, method) =>
    method === 'initialize'
      ? permissions([])(token, method)
      : { result: { isError: true, content: [{ type: 'text', text: 'LeanScope did not accept the token.' }] } },
  );
  try {
    const env = { LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN: FAKE_TOKEN };
    const refused = await runCheck(['--clients', 'copilot-cli', '--probe-url', refusing.url], { env });
    assert.match(refused.out, /rejected: LeanScope did not accept the token/);
    const offline = await runCheck(['--clients', 'copilot-cli', '--probe-url', 'http://127.0.0.1:9/mcp/admin'], { env });
    assert.match(offline.out, /no connection to/);
  } finally {
    refusing.close();
  }
});

test('--check: servers registered at another host (the old dev host) → rerun the setup', async () => {
  const { dir } = run(['--clients', 'cursor']);
  const file = join(dir, '.cursor', 'mcp.json');
  const other = HOST.replace('https://', 'https://other.'); // e.g. the old dev host
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll(HOST, other));
  const { out, status } = await runCheck(['--clients', 'cursor', '--probe-url', 'http://127.0.0.1:9/mcp/admin'], { dir });
  assert.equal(status, 1);
  assert.ok(out.includes(`but at ${other} instead of ${HOST}`), out);
  assert.match(out, /run the setup again/);

  run(['--clients', 'cursor'], { dir });
  const fixed = await runCheck(['--clients', 'cursor', '--probe-url', 'http://127.0.0.1:9/mcp/admin'], { dir });
  assert.doesNotMatch(fixed.out, /instead of/);
});

test('--check needs exactly one client', () => {
  const result = runAll(['--check', '--clients', 'vscode,cursor']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /exactly one --clients/);
});

test('a clean setup of the kit’s own files warns about nothing', async () => {
  const { inspect } = await import('./setup-mcp/inspect.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  run(['--clients', 'vscode'], { dir });
  const saved = process.env.COPILOT_HOME;
  process.env.COPILOT_HOME = join(home, '.copilot'); // never look at the developer's real config
  try {
    assert.deepEqual(inspect({ project: dir, home }, ['vscode']), []);
  } finally {
    if (saved === undefined) delete process.env.COPILOT_HOME;
    else process.env.COPILOT_HOME = saved;
  }
});

test('the quickstart decides the session type first and maps each to its setup', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  assert.ok(skill.indexOf('Which client and session are you in?') < skill.indexOf('### Run the setup'));
  const row = (label) => skill.split('\n').find((l) => l.startsWith(`| ${label}`)) ?? '';
  assert.match(row('VS Code, **Local** session'), /`vscode`.*yes/);
  assert.match(row('VS Code, **Copilot** session'), /`copilot-cli`.*\*\*no\*\*/);
  assert.match(row('Copilot CLI in a terminal'), /`copilot-cli`.*\*\*no\*\*/);
  assert.match(skill, /Never create a workspace-root `\.mcp\.json`/);
  assert.match(skill, /Never promise VS Code's masked dialog/);
  // Troubleshooting tells missing configuration apart from authentication/startup, per client.
  assert.match(skill, /not configured in this client/);
  assert.match(skill, /That's authentication or startup, not missing configuration/);
  assert.match(skill, /### Reload the servers/);
});

test('the quickstart asks for the client first, never for the repository id, and diagnoses with --check', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  const agents = read(kit, 'AGENTS.md');
  // The client question comes before the connection check.
  assert.ok(skill.indexOf('## 0. Which client and session are you in?') < skill.indexOf('## 1. Check the connection'));
  assert.match(skill, /Ask this once per conversation/);
  assert.match(skill, /\*\*don't ask again\*\*/);
  assert.doesNotMatch(skill, /every time/);
  // …but only when the tools are missing or failing: a working setup is never redone.
  assert.ok(skill.indexOf('## Already connected? Skip the setup') < skill.indexOf('## 0. Which client'));
  assert.match(skill, /An existing, working configuration of this project is\s+never a reason to set up again/);
  assert.match(agents, /If this project's `leanscope-\*` tools already work[^]*Only when they are missing or failing,\s+first ask which client/);
  // Secrets stay out of the chat: no reading profiles, no opening them in VS Code.
  assert.match(skill, /Never read a file that may hold a secret/);
  assert.doesNotMatch(skill, /`code ~\/\.(zshrc|bashrc)`/);
  assert.match(agents, /Never read a file that may hold one/);
  // No fallback that asks the user for the id.
  assert.match(skill, /\*\*Never ask the user for it\.\*\*/);
  assert.doesNotMatch(skill, /ask the user for the id/i);
  assert.doesNotMatch(agents, /ask the user for the id/i);
  // The token check is admin's, for all four servers.
  assert.match(skill, /`get_credential_permissions` is the token check for all four servers/);
  // Diagnose, then one command; tidy a root .mcp.json with the script, never by hand.
  assert.match(skill, /--check --clients <id>/);
  assert.match(skill, /--clean-root/);
  assert.match(skill, /never leave an empty config file behind/);
});

test('account connectors never count as the project\'s connection, in any skill', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  const rule = skill.indexOf("### Account connectors are not this project's connection");
  assert.ok(rule > skill.indexOf('## Already connected? Skip the setup') && rule < skill.indexOf('## 0. Which client'));
  for (const file of ['AGENTS.md', ...['leanscope-quickstart', 'model-a-choreo', 'run-a-choreo', 'write-a-worker'].map((s) => join('skills', s, 'SKILL.md'))]) {
    assert.match(read(kit, file), /mcp__claude_ai_/, file);
  }
});

test('a running server counts only if the project names or registers it, in every skill', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  const section = skill.slice(skill.indexOf('## Already connected? Skip the setup'), skill.indexOf('## 0. Which client'));
  assert.match(section, /`~\/\.copilot\/mcp-config\.json`[^]*are \*\*not\*\* in the\s+project/);
  assert.match(section, /Don't call any LeanScope tool, not even\s+`get_credential_permissions`/);
  // No connection in the project: set one up, without offering what happens to run.
  assert.match(section, /start from scratch[^]*Don't offer a running server/);
  assert.doesNotMatch(section, /Use the existing one/);
  // The project is looked at before the first call.
  assert.ok(section.indexOf('in the project folder') < section.indexOf('as the first LeanScope call'));
  assert.match(read(kit, 'AGENTS.md'), /If none counts, call \*\*no\*\* LeanScope tool/);
  for (const name of ['model-a-choreo', 'run-a-choreo', 'write-a-worker']) {
    const text = read(kit, 'skills', name, 'SKILL.md');
    assert.match(text, /a file in\s+the project folder\s+registers/, name);
    assert.doesNotMatch(text, /otherwise the kit's `leanscope-\*` servers/, name);
  }
});

test('the README\'s first prompt names the quickstart skill; its description still answers to the old one', () => {
  const prompt = 'Use the quickstart skill of the leanscope-agent-kit plugin to get me started with LeanScope';
  const description = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md').match(/^description: (.*)$/m)[1];
  assert.ok(description.includes('I want to use the LeanScope agent kit'));
  assert.ok(description.length <= 1024, `description has ${description.length} characters, the limit is 1024`);
  const readme = read(kit, 'README.md');
  assert.ok(readme.indexOf(prompt) > 0 && readme.indexOf(prompt) < readme.indexOf('## 1. The batteries'));
});

test('--help prints the usage and writes nothing', () => {
  for (const flag of ['--help', '-h']) {
    const { dir, home, out, status } = runAll([flag, '--clients', 'cursor']);
    assert.equal(status, 0);
    for (const option of ['--connect', '--check', '--clients', '--remove-repository', '--remove-generic', '--clean-root', '--project',
      '--dry-run', '--repository-path-name', '--keys', '--secrets', '--tty', '--keep-token']) assert.ok(out.includes(option), option);
    assert.deepEqual([...readdirSync(dir), ...readdirSync(home)], []);
  }
});

test('an unknown option, a missing value or a stray argument stops the setup before it writes', () => {
  for (const [args, message] of [
    [['--clents', 'cursor'], /unknown option --clents/],
    [['--clients=cursor'], /write "--clients <value>"/],
    [['--clients'], /--clients needs a value/],
    [['--clients', '--dry-run'], /--clients needs a value/],
    [['cursor'], /unexpected argument/],
  ]) {
    const { dir, home, stderr, status } = runAll(args);
    assert.equal(status, 1, args.join(' '));
    assert.match(stderr, message);
    assert.deepEqual([...readdirSync(dir), ...readdirSync(home)], []);
  }
  // What was typed is not repeated: it could be a pasted token.
  assert.doesNotMatch(runAll(['--token=abc123']).stderr + runAll(['abc123']).stderr, /abc123/);
});

// --- the kit's own plugin manifests -------------------------------------------------------------

test('the committed Claude Code plugin manifest is what the catalog generates', async () => {
  const { default: plugin } = await import('./setup-mcp/clients/claude-plugin.mjs');
  const file = plugin.target({ kit: join(here, '..') });
  const committed = readFileSync(file, 'utf8');
  assert.equal(
    plugin.merge(committed, plugin.render({}), file),
    committed,
    'run `node scripts/setup-mcp.mjs --clients claude-plugin` and commit the result',
  );
  const { mcpServers, userConfig } = JSON.parse(committed);
  assert.equal(mcpServers['leanscope-admin'].url, `${HOST}/mcp/admin`);
  assert.equal(userConfig.token.sensitive, true);
});

test('no root .mcp.json: VS Code and Copilot CLI would load it and fail on ${user_config.…}', () => {
  assert.throws(() => read(here, '..', '.mcp.json'));
});

test('every plugin manifest carries the same version', () => {
  const kit = join(here, '..');
  const versions = [
    json(kit, 'plugin.json').version,
    json(kit, '.claude-plugin', 'plugin.json').version,
    json(kit, '.claude-plugin', 'marketplace.json').plugins[0].version,
    json(kit, '.codex-plugin', 'plugin.json').version,
    json(kit, '.cursor-plugin', 'plugin.json').version,
    json(kit, 'package.json').version,
  ];
  assert.equal(new Set(versions).size, 1, versions.join(', '));
  assert.match(read(kit, 'RELEASES.md'), new RegExp(`## ${versions[0].replaceAll('.', '\\.')} `));
});

test('package.json runs the setup script, so `npx github:leanscope/leanscope-agent-kit` needs no clone', () => {
  const kit = join(here, '..');
  const { bin, dependencies } = json(kit, 'package.json');
  assert.deepEqual(Object.values(bin), ['scripts/setup-mcp.mjs']); // npx picks the only bin
  assert.equal(dependencies, undefined);
  assert.match(read(kit, 'scripts', 'setup-mcp.mjs'), /^#!\/usr\/bin\/env node\n/);
});

test('the token has one name everywhere: "personal team-repos access token"', () => {
  const kit = join(here, '..');
  for (const file of [
    'README.md',
    '.env.example',
    '.claude-plugin/plugin.json',
    'scripts/setup-mcp/catalog.mjs',
    'skills/leanscope-quickstart/SKILL.md',
  ]) {
    // The old spellings: "team repos" without the hyphen, and "repository access token".
    assert.doesNotMatch(read(kit, file), /team repos access token|repository access token/i, file);
  }
});

test('every LeanScope service URL uses the catalog STAGE (the one dev/prod switch)', () => {
  const kit = join(here, '..');
  // app.leanscope.ai is where users get their token: it has no stage.
  const services = /https:\/\/((?:[a-z0-9-]+\.)*?)(mcp|api\.agents|agents)\.leanscope\.ai/g;
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: kit,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .filter((f) => f !== 'RELEASES.md'); // history may name the old host
  for (const file of files) {
    let text;
    try {
      text = read(kit, file);
    } catch {
      continue; // deleted but still in the index
    }
    for (const [url, stage] of text.matchAll(services)) {
      assert.equal(stage, STAGE, `${file}: ${url} — set the stage in scripts/setup-mcp/catalog.mjs only`);
    }
  }
});

test('the README links the agent API docs of the catalog stage', () => {
  assert.ok(read(here, '..', 'README.md').includes(AGENT_API_DOCS), AGENT_API_DOCS);
});

test('the root plugin.json is Agent Plugins 1.0 and declares no servers', () => {
  const kit = join(here, '..');
  const manifest = json(kit, 'plugin.json');
  assert.equal(manifest.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(manifest.mcpServers, undefined);
  // Agent Plugins' mcp.json has no `inputs` and expands no ${input:…}: it can't ask for a token.
  assert.throws(() => read(kit, 'mcp.json'));
});

// --- CLI ---------------------------------------------------------------------------------------

test('--vendors still works as the old name of --clients', () => {
  const { dir } = run(['--vendors', 'cursor']);
  assert.ok(json(dir, '.cursor', 'mcp.json').mcpServers['leanscope-admin']);
});

test('a missing token is reported per env client, naming the variable and the file', () => {
  const { out, stderr } = runAll(['--clients', 'vscode,cursor']);
  assert.match(stderr, /Cursor reads LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN .*\.cursor\/mcp\.json/s);
  assert.doesNotMatch(stderr, /VS Code/); // VS Code prompts
  assert.match(out, /VS Code \(Local sessions\): In a Local session.*VS Code asks/);
});

test('no warning when the token is set', () => {
  const { stderr } = runAll(['--clients', 'cursor'], {
    LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN: 'set',
  });
  assert.equal(stderr, '');
});

test('unknown clients and keys fail', () => {
  assert.throws(() => run(['--clients', 'emacs']), /unknown client "emacs"/);
  assert.throws(() => run(['--clients', 'vscode', '--keys', 'token']), /unknown --keys token/);
});

test('dry run writes nothing', () => {
  const { dir, out } = run(['--vendors', 'cursor', '--dry-run']);
  assert.match(out, /would write .*\.cursor\/mcp\.json/);
  assert.throws(() => read(dir, '.cursor', 'mcp.json'));
});

// --- several repositories: --repository-path-name / --repository ------------------------------------------------
// Named as in LeanScope classic's MCP installation instructions: server `leanscope-<repositoryPathName>-<id>`
// (at most 64 characters), token `LEANSCOPE_MCP_TOKEN_<id>`.

/** Run the setup for copilot-cli against one shared COPILOT_HOME, as two projects would. */
function copilotSetup(home, args, env = {}) {
  return spawnSync(process.execPath, [script, '--project', mkdtempSync(join(tmpdir(), 'setup-mcp-')), '--clients', 'copilot-cli', ...args], {
    env: { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot'), ...env },
    encoding: 'utf8',
  });
}

/** What LeanScope classic hands out for repository 1234 (VS Code format). */
const CLASSIC = 'leanscope-acme-research-customer-study-nationwide-group-1234';
const classicConfig = (host = 'https://api.leanscope.ai') => ({
  servers: {
    [CLASSIC]: {
      type: 'http',
      url: `${host}/mcp/1234`,
      headers: { Authorization: 'Bearer ${env:LEANSCOPE_MCP_TOKEN_1234}' },
    },
  },
});

test('repository server names: leanscope-<repositoryPathName>-<id>, cut to 64 characters, a classic name works as --repository-path-name', async () => {
  const { repositoryServerName, repositoryTokenEnv, repositoryOfServer } = await import('./setup-mcp/catalog.mjs');
  assert.equal(repositoryServerName({ repositoryPathName: 'acme-intake', repositoryId: 4321 }), 'leanscope-acme-intake-4321');
  assert.equal(repositoryTokenEnv(1234), 'LEANSCOPE_MCP_TOKEN_1234');
  // The full name copied from classic gives the same server, not leanscope-leanscope-…-1234-1234.
  assert.equal(repositoryServerName({ repositoryPathName: CLASSIC, repositoryId: 1234 }), CLASSIC);
  // Too long: the name part is cut (and no trailing hyphen is left), the id stays.
  const long = repositoryServerName({ repositoryPathName: 'a-very-long-project-name-that-goes-on-and-on-and-on-and-on-forever', repositoryId: 123456 });
  assert.ok(long.length <= 64, `${long} has ${long.length} characters`);
  assert.match(long, /^leanscope-a-very-long-.*[a-z0-9]-123456$/);
  assert.equal(repositoryServerName({ repositoryPathName: 'x'.repeat(80), repositoryId: 7 }).length, 64);
  // Which names are repository servers, and for which repository.
  assert.equal(repositoryOfServer(CLASSIC), 1234);
  assert.equal(repositoryOfServer('leanscope-admin'), undefined);
  assert.equal(repositoryOfServer('leanscope-agents'), undefined);
  assert.equal(repositoryOfServer('other-server-12'), undefined);
});

test('--repository-path-name: two repositories get their own server and token variable in the Copilot user config', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  mkdirSync(join(home, '.copilot'));
  writeFileSync(
    join(home, '.copilot', 'mcp-config.json'),
    JSON.stringify({ mcpServers: { 'open-knowledge': { command: 'ok' } } }),
  );
  const a = copilotSetup(home, ['--repository-path-name', 'acme-intake', '--repository', '4321']);
  assert.equal(a.status, 0, a.stderr);
  copilotSetup(home, ['--repository-path-name', 'other-project', '--repository', '7']);
  const { mcpServers } = json(home, '.copilot', 'mcp-config.json');
  assert.deepEqual(mcpServers['open-knowledge'], { command: 'ok' });
  const intake = mcpServers['leanscope-acme-intake-4321'];
  assert.equal(intake.url, `${HOST}/mcp/4321`);
  assert.equal(intake.headers.Authorization, 'Bearer ${LEANSCOPE_MCP_TOKEN_4321}');
  assert.equal(intake.headers['X-LeanScope-Key-OpenAI'], '${LEANSCOPE_OPENAI_API_KEY:-}'); // keys are shared
  const other = mcpServers['leanscope-other-project-7'];
  assert.equal(other.url, `${HOST}/mcp/7`);
  assert.equal(other.headers.Authorization, 'Bearer ${LEANSCOPE_MCP_TOKEN_7}');
  assert.equal(mcpServers['leanscope-admin'], undefined); // one server per project, not the generic four
  // The note for the project's AGENTS.md names the server, the repository and the variable.
  assert.match(a.stdout, /## LeanScope/);
  assert.match(a.stdout, /`leanscope-acme-intake-4321` \(repository 4321\)/);
  assert.match(a.stdout, /`LEANSCOPE_MCP_TOKEN_4321`/);
  assert.match(a.stdout, /lacks 4321, stop and report a repository\/token mismatch/);
  // No inspect warning about the derived variable.
  assert.doesNotMatch(a.stderr, /doesn't define/);
});

test('--repository-path-name replaces an entry for the same repository copied from LeanScope classic', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  mkdirSync(join(home, '.copilot'));
  const classic = { mcpServers: { ...classicConfig().servers, 'leanscope-other-7': { url: 'x' } } };
  writeFileSync(join(home, '.copilot', 'mcp-config.json'), JSON.stringify(classic));
  const r = copilotSetup(home, ['--repository-path-name', 'study', '--repository', '1234']);
  assert.equal(r.status, 0, r.stderr);
  const { mcpServers } = json(home, '.copilot', 'mcp-config.json');
  assert.deepEqual(Object.keys(mcpServers).sort(), ['leanscope-other-7', 'leanscope-study-1234']);
  assert.equal(mcpServers['leanscope-study-1234'].headers.Authorization, 'Bearer ${LEANSCOPE_MCP_TOKEN_1234}');
});

test('--repository-path-name in VS Code: its own masked input; the other set’s inputs survive', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  run(['--clients', 'vscode'], { dir });
  run(['--clients', 'vscode', '--repository-path-name', 'acme-intake', '--repository', '4321'], { dir });
  const config = json(dir, '.vscode', 'mcp.json');
  assert.equal(
    config.servers['leanscope-acme-intake-4321'].headers.Authorization,
    'Bearer ${input:leanscope-token-4321}',
  );
  const ids = config.inputs.map((i) => i.id).sort();
  assert.deepEqual(ids, ['leanscope-openai', 'leanscope-token', 'leanscope-token-4321']);
  assert.ok(config.inputs.every((i) => i.password === true));
  // Rewriting the default set keeps the project's token input.
  run(['--clients', 'vscode'], { dir });
  assert.ok(json(dir, '.vscode', 'mcp.json').inputs.some((i) => i.id === 'leanscope-token-4321'));
  // With --secrets env, the entry is exactly what LeanScope classic hands out (but for the host).
  run(['--clients', 'vscode', '--secrets', 'env', '--keys', '', '--repository-path-name', CLASSIC, '--repository', '1234'], { dir });
  const entry = json(dir, '.vscode', 'mcp.json').servers[CLASSIC];
  assert.equal(entry.url, `${HOST}/mcp/1234`);
  assert.equal(entry.headers.Authorization, classicConfig().servers[CLASSIC].headers.Authorization);
});

test('--repository-path-name in Cursor and Codex: the derived variable, and a Codex block per repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  run(['--clients', 'cursor,codex'], { dir });
  run(['--clients', 'cursor,codex', '--repository-path-name', 'a', '--repository', '7'], { dir });
  run(['--clients', 'codex', '--repository-path-name', 'a-b', '--repository', '8'], { dir });
  const cursor = json(dir, '.cursor', 'mcp.json').mcpServers;
  assert.equal(cursor['leanscope-a-7'].headers.Authorization, 'Bearer ${env:LEANSCOPE_MCP_TOKEN_7}');
  assert.ok(cursor['leanscope-admin']);
  const toml = read(dir, '.codex', 'config.toml');
  assert.ok(toml.includes(CODEX_BLOCK)); // the default block is untouched
  assert.match(toml, /\[mcp_servers\.leanscope-a-7\]\nurl = ".*\/mcp\/7"\nbearer_token_env_var = "LEANSCOPE_MCP_TOKEN_7"/);
  assert.match(toml, /\[mcp_servers\.leanscope-a-b-8\]\nurl = ".*\/mcp\/8"\nbearer_token_env_var = "LEANSCOPE_MCP_TOKEN_8"/);
  // Running again, even under another name, replaces that repository's block in place.
  run(['--clients', 'codex', '--repository-path-name', 'renamed', '--repository', '7'], { dir });
  const again = read(dir, '.codex', 'config.toml');
  assert.ok(!again.includes('[mcp_servers.leanscope-a-7]'));
  assert.equal(again.split('[mcp_servers.leanscope-renamed-7]').length, 2);
});

test('--repository-path-name and --repository are validated; Claude Code refuses them', () => {
  for (const args of [
    ['--clients', 'copilot-cli', '--repository-path-name', ' / ', '--repository', '1'], // nothing left of it
    ['--clients', 'copilot-cli', '--repository-path-name', 'ok', '--repository', 'abc'],
    ['--clients', 'copilot-cli', '--repository-path-name', 'ok', '--repository', '0'],
    ['--clients', 'copilot-cli', '--repository-path-name', 'ok'], // the token variable needs the id
    ['--clients', 'copilot-cli', '--repository', '12'], // the server name needs the project
  ]) {
    assert.equal(runAll(args).status, 1, args.join(' '));
  }
  assert.match(runAll(['--clients', 'copilot-cli', '--repository-path-name', 'ok']).stderr, /--repository-path-name needs --repository/);
  const claude = runAll(['--clients', 'claude-code', '--repository-path-name', 'ok', '--repository', '1']);
  assert.equal(claude.status, 1);
  assert.match(claude.stderr, /not available for Claude Code/);
  assert.ok(!existsSync(join(claude.dir, '.claude', 'settings.json')));
});

test('inspect accepts a repository server’s own variable and classic entries, flags literals and foreign variables', async () => {
  const { leanscopeEntries, isOurs } = await import('./setup-mcp/inspect.mjs');
  const entries = leanscopeEntries(
    JSON.stringify({
      mcpServers: {
        'leanscope-a-1': { headers: { Authorization: 'Bearer ${LEANSCOPE_MCP_TOKEN_1}' } },
        'leanscope-b-2': { headers: { Authorization: 'Bearer ${LEANSCOPE_MCP_TOKEN_1}' } },
        'leanscope-c-3': { headers: { Authorization: 'Bearer not-a-real-token-0000' } },
        'leanscope-d-4': { headers: { Authorization: 'Bearer ${input:leanscope-token-4}' } },
        ...classicConfig().servers,
      },
    }),
  );
  const problems = Object.fromEntries(entries.map((e) => [e.name, e.problems]));
  assert.deepEqual(problems['leanscope-a-1'], []);
  assert.match(problems['leanscope-b-2'].join(), /LEANSCOPE_MCP_TOKEN_1}, which this kit doesn't define/);
  assert.match(problems['leanscope-c-3'].join(), /literal value/);
  assert.ok(!problems['leanscope-c-3'].join().includes('not-a-real-token'));
  assert.deepEqual(problems['leanscope-d-4'], []);
  assert.deepEqual(problems[CLASSIC], []);
  assert.ok(isOurs(CLASSIC) && isOurs('leanscope-admin') && !isOurs('open-knowledge'));
});

test('--check --repository-path-name: a token for another repository is a mismatch, not a setup problem', async () => {
  const stub = await adminStub(permissions([1]));
  try {
    const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
    const env = { LEANSCOPE_MCP_TOKEN_2: FAKE_TOKEN };
    copilotSetup(home, ['--repository-path-name', 'acme', '--repository', '2'], env);
    const args = ['--clients', 'copilot-cli', '--repository-path-name', 'acme', '--repository', '2', '--probe-url', stub.url];
    const { out, status } = await runCheck(args, { home, env });
    assert.equal(status, 1);
    assert.match(out, /registers leanscope-acme-2/);
    assert.match(out, /token for a different repository\. It reaches 1, but this server is bound to repository 2/);
    assert.match(out, /LEANSCOPE_MCP_TOKEN_2/);
    assert.doesNotMatch(out, /run the setup/);
    assert.ok(!out.includes(FAKE_TOKEN), 'the token was printed');

    // The right token: ok.
    const good = await adminStub(permissions([2]));
    try {
      const ok = await runCheck(['--clients', 'copilot-cli', '--repository-path-name', 'acme', '--repository', '2', '--probe-url', good.url], { home, env });
      assert.match(ok.out, /leanscope-acme-2 with that token: ok, the token reaches repository 2/);
    } finally {
      good.close();
    }
  } finally {
    stub.close();
  }
});

test('--check --repository finds an entry copied from LeanScope classic, at its host', async () => {
  const stub = await adminStub(permissions([1234]));
  try {
    const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
    mkdirSync(join(home, '.copilot'));
    const { servers } = classicConfig();
    const copilot = { mcpServers: { [CLASSIC]: { ...servers[CLASSIC], headers: { Authorization: 'Bearer ${LEANSCOPE_MCP_TOKEN_1234}' } } } };
    writeFileSync(join(home, '.copilot', 'mcp-config.json'), JSON.stringify(copilot));
    const env = { LEANSCOPE_MCP_TOKEN_1234: FAKE_TOKEN };
    const { out, status } = await runCheck(['--clients', 'copilot-cli', '--repository', '1234', '--probe-url', stub.url], { home, env });
    assert.equal(status, 0, out);
    assert.match(out, new RegExp(`registers ${CLASSIC}\\.`)); // api.leanscope.ai is not a stale host
    assert.match(out, /LEANSCOPE_MCP_TOKEN_1234: set/);
    assert.match(out, /ok, the token reaches repository 1234/);

    // No server for that repository yet: the setup command, with the variable it will use.
    const none = await runCheck(['--clients', 'copilot-cli', '--repository', '5', '--probe-url', stub.url], { home, env: {} });
    assert.equal(none.status, 1);
    assert.match(none.out, /lacks leanscope-<repository-path-name>-5/);
    assert.match(none.out, /LEANSCOPE_MCP_TOKEN_5/);
  } finally {
    stub.close();
  }
});

test('--check: a repository server\'s rejected token is replaced with --connect, never in the profile', async () => {
  const { check } = await import('./setup-mcp/check.mjs');
  const { CLIENTS } = await import('./setup-mcp/clients/index.mjs');
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const context = { project: mkdtempSync(join(tmpdir(), 'setup-mcp-')), home, kit };
  copilotSetup(home, ['--repository-path-name', 'acme', '--repository', '5'], {});
  writeFileSync(join(home, '.zshrc'), 'export LEANSCOPE_MCP_TOKEN_5="$(security find-generic-password -s LEANSCOPE_MCP_TOKEN_5 -w 2>/dev/null)"\n');
  const saved = process.env.COPILOT_HOME;
  process.env.COPILOT_HOME = join(home, '.copilot');
  const fetch = async (_url, init) => {
    const { id, method } = JSON.parse(init.body);
    if (init.headers.Authorization !== `Bearer ${FAKE_TOKEN}`) return new Response('', { status: 401 });
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result: permissions([5])(undefined, method).result }));
  };
  const run = async (env, profile) => {
    const r = await check(context, CLIENTS['copilot-cli'], { repositoryId: 5 }, { env, platform: 'darwin', fetch, profileValue: () => profile });
    return { ok: r.ok, text: r.lines.join('\n') };
  };
  try {
    // Set or only stored: one window, no profile edit, no "nothing needs to change".
    for (const { ok, text } of [await run({ LEANSCOPE_MCP_TOKEN_5: 'old' }, 'old'), await run({}, 'old')]) {
      assert.equal(ok, false);
      assert.match(text, /--connect --clients copilot-cli --repository 5 /);
      assert.doesNotMatch(text, /between the quotes|open -e|[Nn]othing (in the file )?needs to/);
    }
    // No entry in the file either: the one command is listed once.
    const bare = await check({ ...context, home: context.project }, CLIENTS.cursor, { repositoryId: 5 }, { env: { LEANSCOPE_MCP_TOKEN_5: 'old' }, platform: 'darwin', fetch });
    assert.equal(bare.lines.join('\n').match(/--connect/g).length, 1);
    // Replaced since the client started: only the reload is missing.
    const stale = await run({ LEANSCOPE_MCP_TOKEN_5: 'old' }, FAKE_TOKEN);
    assert.equal(stale.ok, false);
    assert.match(stale.text, /is newer, and it works/);
    assert.match(stale.text, /then reload/);
    assert.doesNotMatch(stale.text, /--connect|fresh/);
    assert.ok(!stale.text.includes(FAKE_TOKEN), 'the value was printed');
    // VS Code Local sessions keep the token themselves: --connect would not replace it.
    const local = await check(context, CLIENTS.vscode, { repositoryPathName: 'acme', repositoryId: 5, secrets: 'prompt' }, { env: {}, fetch });
    assert.match(local.lines.join('\n'), /hover the .*\$\{input:leanscope-token-5\}/);
  } finally {
    if (saved === undefined) delete process.env.COPILOT_HOME;
    else process.env.COPILOT_HOME = saved;
  }
});

test('the token check is the first LeanScope call, and the project note says so', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  assert.match(skill.match(/^description: (.*)$/m)[1], /BEFORE calling any LeanScope tool, also when leanscope-\* MCP servers are already registered/);
  assert.match(skill, /\*\*as the first LeanScope call\*\*/);
  assert.match(skill, /### Token rejected: enter it again/);
  assert.match(read(kit, 'AGENTS.md'), /the first LeanScope call of a session is\s+`get_credential_permissions`/);
});

test('--check on Windows: user environment instead of profiles, a masked PowerShell prompt, no value', async () => {
  const { check } = await import('./setup-mcp/check.mjs');
  const { CLIENTS } = await import('./setup-mcp/clients/index.mjs');
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const context = { project: mkdtempSync(join(tmpdir(), 'setup-mcp-')), home, kit };
  const saved = process.env.COPILOT_HOME;
  delete process.env.COPILOT_HOME;
  const fetch = async () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }));
  const target = { repositoryPathName: 'acme', repositoryId: 5 };
  try {
    // Nowhere (generic setup): the PowerShell line; no profile, no ⌘Q.
    const none = await check(context, CLIENTS['copilot-cli'], {}, {
      env: {}, platform: 'win32', userEnv: () => '', fetch,
    });
    const text = none.lines.join('\n');
    assert.equal(none.ok, false);
    assert.match(text, /not set in your Windows user environment/);
    assert.match(text, /Read-Host -AsSecureString 'LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN'/);
    assert.match(text, /SetEnvironmentVariable\('LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN', .*'User'\)/);
    assert.doesNotMatch(text, /\.zshrc|⌘Q|setx/);

    // Set for the user, but the client started before: restart it; the probe uses that value.
    let sent;
    const probeFetch = async (_url, init) => {
      sent = init.headers.Authorization;
      const { id, method } = JSON.parse(init.body);
      const result = permissions([5])(undefined, method).result;
      return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: { 'Content-Type': 'application/json' } });
    };
    const later = await check(context, CLIENTS['copilot-cli'], target, {
      env: {}, platform: 'win32', userEnv: (n) => (n === 'LEANSCOPE_MCP_TOKEN_5' ? FAKE_TOKEN : ''), fetch: probeFetch,
    });
    const laterText = later.lines.join('\n');
    assert.equal(sent, `Bearer ${FAKE_TOKEN}`);
    assert.match(laterText, /set in your Windows user environment/);
    assert.match(laterText, /started before it was/);
    assert.match(laterText, /File → Exit/);
    assert.ok(!laterText.includes(FAKE_TOKEN), 'the value was printed');
  } finally {
    if (saved === undefined) delete process.env.COPILOT_HOME;
    else process.env.COPILOT_HOME = saved;
  }
});

test('the quickstart is for setup and repair only, not the entry point of every LeanScope task', () => {
  const skill = read(kit, 'skills', 'leanscope-quickstart', 'SKILL.md');
  const description = skill.match(/^description: (.*)$/m)[1];
  assert.doesNotMatch(description, /Use first whenever/i);
  assert.match(description, /^Use to set up or repair/);
  assert.match(description, /Not for ordinary LeanScope tasks/);
  const agents = read(kit, 'AGENTS.md');
  assert.doesNotMatch(agents, /Start with \*\*`leanscope-quickstart`\*\* whenever/);
  // Each task skill checks the connection itself and continues when it works.
  for (const name of ['model-a-choreo', 'run-a-choreo', 'write-a-worker']) {
    const text = read(kit, 'skills', name, 'SKILL.md');
    assert.match(text, /## LeanScope/, `${name} doesn't look for the project's server`);
    assert.match(text, /mismatch|straight on/, `${name}`);
  }
  // A wrong repository is its own state, never a reason to set up again.
  assert.match(skill, /\*\*wrong repository\*\*/);
  assert.match(skill, /Don't run the setup again, don't add a configuration/);
  assert.match(skill, /## One server per repository/);
  // The project's own server is the default setup, the generic one the fallback (issue #3).
  assert.ok(skill.indexOf('--connect --clients <id>') < skill.indexOf('The fallback: one server for all repositories'));
  assert.match(agents, /--connect --clients <id>/);
});

// --- `--connect` (issue #3): the token is the only input; id, group and name come from admin. ---

/** Run `--connect` with a token file instead of the OS window and a store log instead of the Keychain. */
function runConnect(args, { token = FAKE_TOKEN, dir = mkdtempSync(join(tmpdir(), 'setup-mcp-')), home, env = {} } = {}) {
  home ??= mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const stubFile = join(home, 'token.stub');
  writeFileSync(stubFile, token);
  const storeLog = join(home, 'store.log');
  return new Promise((done) => {
    const child = spawn(
      process.execPath,
      [script, '--project', dir, '--connect', '--token-stub-file', stubFile, '--store-stub', storeLog, ...args],
      { env: { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot'), SHELL: '/bin/zsh', ...env } },
    );
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => done({ out, status, dir, home, storeLog }));
  });
}

const withPathName = (repositoryIds, repositoryPathName) => (token, method) =>
  method === 'initialize'
    ? { result: { protocolVersion: '2025-03-26', capabilities: {}, serverInfo: { name: 'stub', version: '1' } } }
    : token !== FAKE_TOKEN
      ? { status: 401 }
      : { result: { content: [{ type: 'text', text: '{}' }], structuredContent: { kind: repositoryIds.length === 1 ? 'access-token' : 'personal-service-token', repositoryIds, repositoryPathName } } };

test('slugify: a repositoryPathName, umlauts spelled out, anything else one hyphen', async () => {
  const { slugify, repositoryServerName } = await import('./setup-mcp/catalog.mjs');
  assert.equal(slugify('Acme Research / Customer Study'), 'acme-research-customer-study');
  assert.equal(slugify('Acme / Intake (Schäden) – Größe'), 'acme-intake-schaeden-groesse');
  assert.equal(slugify('Café', ''), 'cafe');
  assert.equal(slugify(undefined, '  '), '');
  const long = repositoryServerName({ repositoryPathName: slugify('A very long group name indeed / and an even longer repository name here'), repositoryId: 123456 });
  assert.ok(long.length <= 64 && long.endsWith('-123456'), long);
});

test('--connect: one token → the server leanscope-<repositoryPathName>-<id>, token stored, note printed, no value anywhere', async (t) => {
  const stub = await adminStub(withPathName([1234], 'Acme Research / Customer'));
  t.after(stub.close);
  const { out, status, home, storeLog } = await runConnect(['--clients', 'copilot-cli', '--probe-url', stub.url]);
  assert.equal(status, 0, out);
  assert.match(out, /repository 1234 \(Acme Research \/ Customer\)/);
  const config = json(home, '.copilot', 'mcp-config.json');
  const server = config.mcpServers['leanscope-acme-research-customer-1234'];
  assert.equal(server.url, `${HOST}/mcp/1234`);
  assert.equal(server.headers.Authorization, 'Bearer ${LEANSCOPE_MCP_TOKEN_1234}');
  assert.deepEqual(JSON.parse(read(storeLog)), { repositoryId: 1234, length: FAKE_TOKEN.length });
  assert.match(out, /## LeanScope/);
  assert.match(out, /\(repository 1234, Acme Research \/ Customer\)/);
  assert.match(out, /first LeanScope call of every session[^]*Token rejected[^]*`leanscope-quickstart`/);
  assert.match(out, /Next: /);
  assert.doesNotMatch(out, /isn't set in this shell/); // the variable is stored, not missing
  assert.ok(!out.includes(FAKE_TOKEN));
  assert.ok(!JSON.stringify(config).includes(FAKE_TOKEN));
});

test('--connect: no repositoryPathName → the project folder name; --repository-path-name wins', async (t) => {
  const stub = await adminStub(withPathName([31], undefined));
  t.after(stub.close);
  const dir = join(mkdtempSync(join(tmpdir(), 'setup-mcp-')), 'Kunden Projekt');
  mkdirSync(dir);
  const folder = await runConnect(['--clients', 'cursor', '--probe-url', stub.url], { dir });
  assert.equal(folder.status, 0, folder.out);
  assert.ok(json(dir, '.cursor', 'mcp.json').mcpServers['leanscope-kunden-projekt-31']);
  assert.match(folder.out, /doesn't tell this repository's path name/);
  const named = await runConnect(['--clients', 'cursor', '--repository-path-name', 'acme', '--probe-url', stub.url]);
  assert.ok(json(named.dir, '.cursor', 'mcp.json').mcpServers['leanscope-acme-31']);
});

test('--connect: rejected token, cancelled window, mismatch with the project note → nothing written or stored', async (t) => {
  const stub = await adminStub(withPathName([5], 'G / Five'));
  t.after(stub.close);
  const rejected = await runConnect(['--clients', 'copilot-cli', '--probe-url', stub.url], { token: 'wrong-token' });
  assert.equal(rejected.status, 1);
  assert.match(rejected.out, /rejected/);
  const cancelled = await runConnect(['--clients', 'copilot-cli', '--probe-url', stub.url], { token: '' });
  assert.equal(cancelled.status, 2);
  assert.match(cancelled.out, /Cancelled/);
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  writeFileSync(join(dir, 'AGENTS.md'), '# P\n\n## LeanScope\n- MCP server: `leanscope-p-9` (repository 9). Use only this one.\n');
  const mismatch = await runConnect(['--clients', 'copilot-cli', '--probe-url', stub.url], { dir });
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.out, /mismatch.*opens repository 5.*expects 9/);
  for (const r of [rejected, cancelled, mismatch]) {
    assert.ok(!existsSync(join(r.home, '.copilot', 'mcp-config.json')));
    assert.ok(!existsSync(r.storeLog));
  }
});

test('--connect: several repositories → exit 3 with the choices; --repository picks one', async (t) => {
  const stub = await adminStub(withPathName([1, 2], undefined));
  t.after(stub.close);
  const choose = await runConnect(['--clients', 'codex', '--probe-url', stub.url]);
  assert.equal(choose.status, 3);
  const last = choose.out.trim().split('\n').at(-1);
  assert.deepEqual(JSON.parse(last), { choose: [{ id: 1 }, { id: 2 }] });
  const picked = await runConnect(['--clients', 'codex', '--repository', '2', '--probe-url', stub.url]);
  assert.equal(picked.status, 0, picked.out);
  assert.match(read(picked.dir, '.codex', 'config.toml'), /\[mcp_servers\.leanscope-[a-z0-9-]+-2\]/);
});

test('--connect for VS Code Local sessions stores nothing: VS Code asks for the token itself', async (t) => {
  const stub = await adminStub(withPathName([4], 'G / N'));
  t.after(stub.close);
  const { out, status, dir, storeLog } = await runConnect(['--clients', 'vscode', '--probe-url', stub.url]);
  assert.equal(status, 0, out);
  assert.ok(json(dir, '.vscode', 'mcp.json').servers['leanscope-g-n-4']);
  assert.ok(!existsSync(storeLog));
  assert.match(out, /asks for the token itself/);
});

test('--connect needs one client and refuses Claude Code', () => {
  assert.equal(runAll(['--connect', '--clients', 'cursor,codex']).status, 1);
  const claude = runAll(['--connect', '--clients', 'claude-code']);
  assert.equal(claude.status, 1);
  assert.match(claude.stderr, /not available for Claude Code/);
});

test('token store: the value goes to stdin only, and the profile reads it from the Keychain', async () => {
  const { storeToken } = await import('./setup-mcp/token-store.mjs');
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args, input: options.input });
    return { status: 0, stderr: '' };
  };
  const env = { SHELL: '/bin/zsh', USER: 'u' };
  const mac = storeToken(12, FAKE_TOKEN, { platform: 'darwin', run, home, env });
  assert.ok(mac.ok);
  storeToken(12, FAKE_TOKEN, { platform: 'darwin', run, home, env }); // again: one line, not two
  const profile = read(home, '.zshrc');
  assert.equal(profile.split('LEANSCOPE_MCP_TOKEN_12=').length, 2);
  assert.match(profile, /export LEANSCOPE_MCP_TOKEN_12="\$\(security find-generic-password -s LEANSCOPE_MCP_TOKEN_12 -w 2>\/dev\/null\)"/);
  assert.ok(!profile.includes(FAKE_TOKEN));
  storeToken(12, FAKE_TOKEN, { platform: 'win32', run, home, env });
  for (const call of calls) {
    assert.ok(!call.args.join(' ').includes(FAKE_TOKEN), `${call.command} got the value as an argument`);
    if (call.args[0] !== 'delete-generic-password') assert.ok(call.input.includes(FAKE_TOKEN));
  }
  // Stored under the variable's name; the old `leanscope-token-<id>` item is deleted, by name only.
  assert.match(calls[0].input, /add-generic-password -U -s "LEANSCOPE_MCP_TOKEN_12"/);
  assert.deepEqual(calls.map((c) => [c.command, c.args[0]]), [
    ['security', '-i'], ['security', 'delete-generic-password'],
    ['security', '-i'], ['security', 'delete-generic-password'],
    ['powershell.exe', '-NoProfile'],
  ]);
  assert.deepEqual(calls[1].args, ['delete-generic-password', '-s', 'leanscope-token-12']);
});

test('token dialog: macOS and Windows windows return the value; cancel is cancel; no window is unavailable', async () => {
  const { askToken } = await import('./setup-mcp/token-dialog.mjs');
  const answer = (result) => () => result;
  assert.deepEqual(await askToken({ platform: 'darwin', spawn: answer({ status: 0, stdout: `${FAKE_TOKEN}\n` }) }), { status: 'ok', value: FAKE_TOKEN });
  assert.deepEqual(await askToken({ platform: 'darwin', spawn: answer({ status: 1, stderr: 'User canceled. (-128)' }) }), { status: 'cancelled' });
  assert.deepEqual(await askToken({ platform: 'win32', spawn: answer({ status: 2 }) }), { status: 'cancelled' });
  const none = await askToken({ platform: 'linux', spawn: answer({ error: { code: 'ENOENT' } }) });
  assert.equal(none.status, 'unavailable');
});

test('token dialog: a pasted "Bearer …", header or quotes is reduced to the token; asking again says why', async () => {
  const { askToken, cleanToken } = await import('./setup-mcp/token-dialog.mjs');
  for (const pasted of [`Bearer ${FAKE_TOKEN}`, `bearer  ${FAKE_TOKEN}\n`, `Authorization: Bearer ${FAKE_TOKEN}`, `"Bearer ${FAKE_TOKEN}"`, ` ${FAKE_TOKEN} `]) {
    assert.equal(cleanToken(pasted), FAKE_TOKEN, pasted);
  }
  assert.equal(cleanToken('bearerish-token'), 'bearerish-token');
  const problem = 'LeanScope did not accept that token.';
  for (const platform of ['darwin', 'win32', 'linux']) {
    let shown = '';
    const spawn = (command, args) => {
      shown = command === 'powershell.exe' ? Buffer.from(args.at(-1), 'base64').toString('utf16le') : args.join(' ');
      return { status: 0, stdout: 'Bearer' };
    };
    assert.deepEqual(await askToken({ platform, spawn, problem }), { status: 'cancelled' }); // no token in it
    assert.ok(shown.includes(problem), platform);
  }
});

test('--connect asks again after a rejected or another repository\'s token, and gives up after three', async () => {
  const { connect } = await import('./setup-mcp/connect.mjs');
  const { CLIENTS } = await import('./setup-mcp/clients/index.mjs');
  const context = { project: mkdtempSync(join(tmpdir(), 'setup-mcp-')), home: mkdtempSync(join(tmpdir(), 'setup-mcp-home-')), kit };
  const answers = { good: { ok: true, ids: [5] }, other: { ok: true, ids: [6] }, bad: { ok: false, rejected: true, text: 'rejected' }, down: { ok: false, text: 'no connection' } };
  const go = async (tokens, options = {}) => {
    const problems = [];
    const stored = [];
    const result = await connect(context, CLIENTS['copilot-cli'], options, {
      ask: ({ problem }) => {
        problems.push(problem);
        const value = tokens.shift();
        return value ? { status: 'ok', value } : { status: 'cancelled' };
      },
      probe: (_url, token) => answers[token],
      store: (id, token) => (stored.push([id, token]), { ok: true, where: 'a stub' }),
    });
    return { code: result.code, problems, stored };
  };
  const second = await go(['bad', 'good']);
  assert.equal(second.code, 0);
  assert.deepEqual(second.stored, [[5, 'good']]);
  assert.match(second.problems[1], /did not accept/);
  const mismatch = await go(['other', 'good'], { repositoryId: 5 });
  assert.equal(mismatch.code, 0);
  assert.match(mismatch.problems[1], /opens repository 6.*needs repository 5/);
  const cancelled = await go(['bad']);
  assert.deepEqual([cancelled.code, cancelled.stored], [2, []]);
  const never = await go(['bad', 'bad', 'bad', 'good']);
  assert.deepEqual([never.code, never.problems.length, never.stored], [1, 3, []]);
  const offline = await go(['down', 'good']); // another token can't fix the network
  assert.deepEqual([offline.code, offline.problems.length], [1, 1]);
});

test('--name is the old name of --repository-path-name and still works; free text becomes a slug', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  assert.equal(copilotSetup(home, ['--name', 'acme-intake', '--repository', '4321']).status, 0);
  assert.equal(copilotSetup(home, ['--repository-path-name', 'Acme Research / Customer', '--repository', '1234']).status, 0);
  const servers = Object.keys(json(home, '.copilot', 'mcp-config.json').mcpServers);
  assert.deepEqual(servers.sort(), ['leanscope-acme-intake-4321', 'leanscope-acme-research-customer-1234']);
});

test('a long repositoryPathName is cut at a hyphen, never in a word', async () => {
  const { repositoryServerName, slugify } = await import('./setup-mcp/catalog.mjs');
  const name = repositoryServerName({
    repositoryPathName: slugify('acme research / customer study nationwide - group discussion'),
    repositoryId: 1234,
  });
  assert.equal(name, 'leanscope-acme-research-customer-study-nationwide-group-1234');
  // Exactly fitting stays whole; a hyphen right after the room is a clean cut too.
  assert.equal(repositoryServerName({ repositoryPathName: `${'a'.repeat(49)}-b`, repositoryId: 7 }), `leanscope-${'a'.repeat(49)}-b-7`);
  assert.equal(repositoryServerName({ repositoryPathName: `${'a'.repeat(52)}-bbb`, repositoryId: 7 }), `leanscope-${'a'.repeat(52)}-7`);
});

test('--connect warns about the generic servers; --remove-generic drops exactly those', async (t) => {
  const stub = await adminStub(withPathName([4], 'G / N'));
  t.after(stub.close);
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  // The generic setup first, plus someone else's server.
  copilotSetup(home, []);
  const file = join(home, '.copilot', 'mcp-config.json');
  const config = JSON.parse(read(file));
  config.mcpServers.other = { type: 'http', url: 'https://example.com/mcp' };
  writeFileSync(file, JSON.stringify(config));
  const { out, status } = await runConnect(['--clients', 'copilot-cli', '--probe-url', stub.url], { home });
  assert.equal(status, 0, out);
  assert.match(out, /still registers leanscope-admin, leanscope-graphql, leanscope-agents, leanscope-catalog/);
  assert.match(out, /shared by all your projects/);
  assert.match(out, /--remove-generic --clients copilot-cli/);

  const env = { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot') };
  const dry = spawnSync(process.execPath, [script, '--remove-generic', '--clients', 'copilot-cli', '--dry-run'], { env, encoding: 'utf8' });
  assert.equal(dry.status, 0);
  assert.ok(json(file).mcpServers['leanscope-admin'], 'dry run changed the file');
  const real = spawnSync(process.execPath, [script, '--remove-generic', '--clients', 'copilot-cli'], { env, encoding: 'utf8' });
  assert.equal(real.status, 0, real.stderr);
  assert.deepEqual(Object.keys(json(file).mcpServers).sort(), ['leanscope-g-n-4', 'other']);
  const again = spawnSync(process.execPath, [script, '--remove-generic', '--clients', 'copilot-cli'], { env, encoding: 'utf8' });
  assert.match(again.stdout, /no generic leanscope servers/);
});

test('--remove-generic in VS Code keeps the inputs a repository server still uses; in Codex only the generic block goes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  run(['--clients', 'vscode'], { dir });
  run(['--clients', 'vscode', '--repository-path-name', 'p', '--repository', '9'], { dir });
  run(['--remove-generic', '--clients', 'vscode'], { dir });
  const vscode = json(dir, '.vscode', 'mcp.json');
  assert.deepEqual(Object.keys(vscode.servers), ['leanscope-p-9']);
  assert.deepEqual(vscode.inputs.map((i) => i.id).sort(), ['leanscope-openai', 'leanscope-token-9']);

  run(['--clients', 'codex'], { dir });
  run(['--clients', 'codex', '--repository-path-name', 'p', '--repository', '9'], { dir });
  run(['--remove-generic', '--clients', 'codex'], { dir });
  const toml = read(dir, '.codex', 'config.toml');
  assert.doesNotMatch(toml, /leanscope-admin|leanscope agent-kit \(managed/);
  assert.match(toml, /\[mcp_servers\.leanscope-p-9\]/);

  // Only the generic servers in the file: it goes.
  const only = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  run(['--clients', 'cursor'], { dir: only });
  run(['--remove-generic', '--clients', 'cursor'], { dir: only });
  assert.ok(!existsSync(join(only, '.cursor', 'mcp.json')));
});

test('--check --repository judges only that server’s host, not the generic servers next to it', async (t) => {
  const stub = await adminStub(permissions([12]));
  t.after(stub.close);
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  copilotSetup(home, ['--repository-path-name', 'p', '--repository', '12']);
  // Old generic servers at another host next to it.
  const file = join(home, '.copilot', 'mcp-config.json');
  const config = JSON.parse(read(file));
  config.mcpServers['leanscope-admin'] = { type: 'http', url: 'https://old.leanscope.ai/mcp/admin' };
  writeFileSync(file, JSON.stringify(config));
  const env = { LEANSCOPE_MCP_TOKEN_12: FAKE_TOKEN };
  const fine = await runCheck(['--clients', 'copilot-cli', '--repository', '12', '--probe-url', stub.url], { home, env });
  assert.match(fine.out, /✓ .*registers leanscope-p-12\./);
  assert.doesNotMatch(fine.out, /old\.leanscope\.ai|instead of/);
  // The checked server itself at another host is still reported.
  config.mcpServers['leanscope-p-12'].url = 'https://old.leanscope.ai/mcp/12';
  writeFileSync(file, JSON.stringify(config));
  const stale = await runCheck(['--clients', 'copilot-cli', '--repository', '12', '--probe-url', stub.url], { home, env });
  assert.match(stale.out, /leanscope-p-12, but at https:\/\/old\.leanscope\.ai instead of/);
});

test('--remove-repository: only that repository’s server goes, the rest stays; dry run changes nothing', () => {
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  copilotSetup(home, ['--repository-path-name', 'a', '--repository', '1']);
  copilotSetup(home, ['--repository-path-name', 'b', '--repository', '2']);
  const file = join(home, '.copilot', 'mcp-config.json');
  const config = JSON.parse(read(file));
  config.mcpServers.other = { type: 'http', url: 'https://example.com/mcp' };
  // A classic entry for repository 1 under another name goes too.
  config.mcpServers['leanscope-classic-name-1'] = { type: 'http', url: 'https://api.leanscope.ai/mcp/1' };
  writeFileSync(file, JSON.stringify(config));
  const env = { PATH: process.env.PATH, HOME: home, COPILOT_HOME: join(home, '.copilot'), SHELL: '/bin/zsh' };
  const go = (...extra) =>
    spawnSync(process.execPath, [script, '--remove-repository', '1', '--clients', 'copilot-cli', '--keep-token', ...extra], { env, encoding: 'utf8' });
  const dry = go('--dry-run');
  assert.equal(dry.status, 0, dry.stderr);
  assert.ok(json(file).mcpServers['leanscope-a-1'], 'dry run changed the file');
  const real = go();
  assert.equal(real.status, 0, real.stderr);
  assert.match(real.stdout, /removed leanscope-a-1, leanscope-classic-name-1; everything else is kept/);
  assert.match(real.stdout, /token for repository 1 is kept/);
  assert.deepEqual(Object.keys(json(file).mcpServers).sort(), ['leanscope-b-2', 'other']);
  assert.match(go().stdout, /has no server for repository 1/);
});

test('--remove-repository in VS Code drops its token input; in Codex only its block; a bad id or client fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-mcp-'));
  run(['--clients', 'vscode', '--repository-path-name', 'a', '--repository', '1'], { dir });
  run(['--clients', 'vscode', '--repository-path-name', 'b', '--repository', '2'], { dir });
  run(['--remove-repository', '1', '--clients', 'vscode', '--keep-token'], { dir });
  const vscode = json(dir, '.vscode', 'mcp.json');
  assert.deepEqual(Object.keys(vscode.servers), ['leanscope-b-2']);
  assert.deepEqual(vscode.inputs.map((i) => i.id).sort(), ['leanscope-openai', 'leanscope-token-2']);

  run(['--clients', 'codex', '--repository-path-name', 'a', '--repository', '1'], { dir });
  run(['--clients', 'codex'], { dir });
  run(['--remove-repository', '1', '--clients', 'codex', '--keep-token'], { dir });
  const toml = read(dir, '.codex', 'config.toml');
  assert.doesNotMatch(toml, /leanscope-a-1|repository 1 /);
  assert.match(toml, /\[mcp_servers\.leanscope-admin\]/);

  // The project note naming that repository is pointed out, not edited.
  writeFileSync(join(dir, 'AGENTS.md'), '## LeanScope\n- MCP server: `leanscope-b-2` (repository 2). Use only this one.\n');
  const noted = run(['--remove-repository', '2', '--clients', 'vscode', '--keep-token'], { dir });
  assert.match(noted.out, /AGENTS\.md still names repository 2/);
  assert.ok(!existsSync(join(dir, '.vscode', 'mcp.json')), 'an empty file is left behind');

  assert.equal(runAll(['--remove-repository', 'abc', '--clients', 'cursor']).status, 1);
  assert.equal(runAll(['--remove-repository', '1', '--clients', 'claude-code']).status, 1);
  assert.equal(runAll(['--remove-repository', '1', '--clients', 'cursor,codex']).status, 1);
});

test('forgetToken: Keychain items under both names and the profile line go; only names reach the commands', async () => {
  const { forgetToken } = await import('./setup-mcp/token-store.mjs');
  const home = mkdtempSync(join(tmpdir(), 'setup-mcp-home-'));
  writeFileSync(join(home, '.zshrc'), 'export A=1\n\n# LeanScope agent kit: LEANSCOPE_MCP_TOKEN_3\nexport LEANSCOPE_MCP_TOKEN_3="$(security find-generic-password -s LEANSCOPE_MCP_TOKEN_3 -w 2>/dev/null)"\nexport B=2\n');
  const calls = [];
  const run = (command, args) => {
    calls.push([command, ...args]);
    return { status: 0 };
  };
  const env = { SHELL: '/bin/zsh' };
  const dry = forgetToken(3, { platform: 'darwin', run, home, env, dryRun: true });
  assert.equal(dry.length, 3);
  assert.ok(!calls.some((c) => c[1] === 'delete-generic-password'), 'dry run deleted something');
  assert.match(read(home, '.zshrc'), /LEANSCOPE_MCP_TOKEN_3/);
  const removed = forgetToken(3, { platform: 'darwin', run, home, env });
  assert.deepEqual(removed.slice(0, 2), ['the Keychain item LEANSCOPE_MCP_TOKEN_3', 'the Keychain item leanscope-token-3']);
  assert.deepEqual(calls.filter((c) => c[1] === 'delete-generic-password').map((c) => c[3]), ['LEANSCOPE_MCP_TOKEN_3', 'leanscope-token-3']);
  assert.equal(read(home, '.zshrc'), 'export A=1\n\nexport B=2\n');
  // Nothing stored: nothing to say.
  assert.deepEqual(forgetToken(3, { platform: 'darwin', run: () => ({ status: 44 }), home, env }), []);
});
