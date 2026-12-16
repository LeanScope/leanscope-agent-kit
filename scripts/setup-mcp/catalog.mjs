// The one place that says which LeanScope MCP servers exist, where they live (dev or prod), and
// which secret each header carries. Every client writer renders this catalog in its own syntax.

/**
 * THE dev/prod switch, and the only one in the kit. `''` is production; `'dev.'` points the kit at
 * the dev host for testing. After changing it, run
 * `node scripts/setup-mcp.mjs --clients claude-plugin` and `npm test` (the tests name any other
 * file that still points at the old stage).
 */
export const STAGE = '';

/** The MCP host. */
export const MCP_HOST = `https://${STAGE}mcp.leanscope.ai`;

/** The agent server's REST API docs (linked from the README). */
export const AGENT_API_DOCS = `https://${STAGE}api.agents.leanscope.ai/api/v1/docs`;

/** Where the kit lives on GitHub, and its Claude Code marketplace and plugin names. */
export const KIT_REPO = 'leanscope/leanscope-agent-kit';
export const MARKETPLACE = 'leanscope';
export const PLUGIN = 'leanscope-agent-kit';

/**
 * The secrets the servers need. `id` is how writers refer to one; `env` is the variable name for
 * clients that read the environment; `required` ones are always included, optional ones only when
 * asked for (see `selectedSecrets`).
 */
export const SECRETS = [
  {
    id: 'token',
    env: 'LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN',
    label: 'LeanScope personal team-repos access token',
    help: 'Get it at https://app.leanscope.ai/ via your avatar (top-right). It names the repository your choreos live in.',
    required: true,
  },
  { id: 'openai', env: 'LEANSCOPE_OPENAI_API_KEY', label: 'OpenAI API key', help: 'Needed by most choreos and for voice calls. Leave empty if you have none yet.', required: false },
  { id: 'anthropic', env: 'LEANSCOPE_ANTHROPIC_API_KEY', label: 'Anthropic API key', help: 'Optional: leave empty if your choreos don\'t use it.', required: false },
  { id: 'mistral', env: 'LEANSCOPE_MISTRAL_API_KEY', label: 'Mistral API key', help: 'Optional: leave empty if your choreos don\'t use it.', required: false },
  { id: 'google', env: 'LEANSCOPE_GOOGLE_API_KEY', label: 'Google Gemini API key', help: 'Optional: Gemini chat, speech and voices (a Google AI Studio key). Leave empty if your choreos don\'t use it.', required: false },
  { id: 'elevenlabs', env: 'LEANSCOPE_ELEVENLABS_API_KEY', label: 'ElevenLabs API key', help: 'Optional: leave empty if your choreos don\'t use it.', required: false },
  { id: 'typesafe', env: 'LEANSCOPE_TYPESAFE_API_KEY', label: 'TypeSafe API key', help: 'Optional: for 🎯 Decision Model steps. Leave empty if your choreos don\'t use them.', required: false },
];

/** The optional keys a prompting client asks for unless told otherwise (each one is a dialog). */
export const DEFAULT_PROMPTED_KEYS = ['openai'];

const bearer = { secret: 'token', prefix: 'Bearer ' };
const key = (secret) => ({ secret, prefix: '' });

/** The servers, in the order they are written. Header order is kept too. */
export const SERVERS = [
  { name: 'leanscope-admin', path: '/mcp/admin', headers: { Authorization: bearer } },
  { name: 'leanscope-graphql', path: '/mcp/graphql-v2', headers: { Authorization: bearer } },
  {
    name: 'leanscope-agents',
    path: '/mcp/agents',
    headers: {
      Authorization: bearer,
      'X-LeanScope-Key-OpenAI': key('openai'),
      'X-LeanScope-Key-Anthropic': key('anthropic'),
      'X-LeanScope-Key-Mistral': key('mistral'),
      'X-LeanScope-Key-Google': key('google'),
      'X-LeanScope-Key-ElevenLabs': key('elevenlabs'),
      'X-LeanScope-Key-TypeSafe': key('typesafe'),
    },
  },
];

/**
 * A project's own server (`--name`): ONE server, the MCP root channel, which serves admin,
 * graphql-v2 and agents together. Bound to `repositoryId` when one is given (`/mcp/<id>`: no tool
 * then takes a repositoryId, and a token for another repository is refused), else unbound (`/mcp`).
 * Its token has its own variable, named after the server, so the user remembers one string:
 * `leanscope-mcp-huk-erfassung` → `LEANSCOPE_MCP_HUK_ERFASSUNG`. The LLM keys stay shared.
 */
export const PROJECT_PREFIX = 'leanscope-mcp-';
export const PROJECT_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const projectServerName = (name) => `${PROJECT_PREFIX}${name}`;

/** The variable a project server's token lives in: the server name, uppercased, `-` → `_`. */
export const projectTokenEnv = (name) => projectServerName(name).toUpperCase().replaceAll('-', '_');

export function projectServer({ name, repositoryId }) {
  const agents = SERVERS.find((s) => s.name === 'leanscope-agents');
  return {
    name: projectServerName(name),
    path: repositoryId === undefined ? '/mcp' : `/mcp/${repositoryId}`,
    headers: agents.headers,
  };
}

export function projectTokenSecret(name) {
  return {
    id: 'token',
    env: projectTokenEnv(name),
    label: `LeanScope personal team-repos access token for ${projectServerName(name)}`,
    help: secret('token').help,
    required: true,
  };
}

/** The servers a setup writes: the default three, or the one project server with `--name`. */
export const serversFor = (options = {}) =>
  options.name ? [projectServer(options)] : SERVERS;

/** The secrets those servers use: with `--name`, the project's token replaces the shared one. */
export const secretsFor = (options = {}) =>
  options.name ? SECRETS.map((s) => (s.id === 'token' ? projectTokenSecret(options.name) : s)) : SECRETS;

export const secret = (id, options) => {
  const found = secretsFor(options).find((s) => s.id === id);
  if (!found) throw new Error(`unknown secret "${id}"`);
  return found;
};

export const url = (server) => `${MCP_HOST}${server.path}`;

/**
 * The secrets a config should reference: every required one plus the optional ones in `keys`
 * (`undefined` = all of them). `options` picks the project's token with `--name`.
 */
export function selectedSecrets(keys, options) {
  return secretsFor(options).filter((s) => s.required || keys === undefined || keys.includes(s.id));
}

/**
 * Each server with its headers resolved through `reference(secret)` — the client's syntax for
 * "the value of this secret". Headers whose secret isn't selected are left out.
 */
export function renderServers(reference, keys, options) {
  const ids = new Set(selectedSecrets(keys, options).map((s) => s.id));
  return serversFor(options).map((server) => ({
    name: server.name,
    url: url(server),
    headers: Object.fromEntries(
      Object.entries(server.headers)
        .filter(([, h]) => ids.has(h.secret))
        .map(([name, h]) => [name, `${h.prefix}${reference(secret(h.secret, options))}`]),
    ),
  }));
}
