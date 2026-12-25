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

/** Hosts that serve the same MCP endpoints: LeanScope classic's installation instructions use this one. */
export const MCP_HOST_ALIASES = [`https://${STAGE}api.leanscope.ai`];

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
  { name: 'leanscope-catalog', path: '/mcp/catalog', headers: { Authorization: bearer } },
];

/**
 * A repository's own server (`--repository-path-name <repositoryPathName> --repository <id>`): ONE server, the MCP root channel
 * bound to that repository (`/mcp/<id>`), which serves admin, graphql-v2, agents and catalog together. No
 * tool then takes a repositoryId, and a token for another repository is refused.
 *
 * It follows the convention of the MCP installation instructions in LeanScope classic, so an entry
 * copied from there and one the kit writes are the same server:
 *   server name    `leanscope-<repositoryPathName>-<id>`, `<repositoryPathName>` being the slug of the
 *                  repository's path name (group plus repository name, as the admin channel's
 *                  `repositoryPathName` says it); at most 64 characters (the path name part is cut, never
 *                  the id), e.g. `leanscope-acme-research-customer-study-1234`;
 *   token variable `LEANSCOPE_MCP_TOKEN_<id>`, e.g. `LEANSCOPE_MCP_TOKEN_1234`.
 * The repository id identifies the server: one server per repository. The LLM keys stay shared.
 */
export const REPOSITORY_PATH_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_SERVER_NAME = 64;
const REPOSITORY_SERVER = /^leanscope-[a-z0-9]+(?:-[a-z0-9]+)*-(\d+)$/;

/** The repository id in a repository server's name (`leanscope-<repositoryPathName>-<id>`), or undefined. */
export function repositoryOfServer(serverName) {
  if (SERVERS.some((s) => s.name === serverName)) return undefined;
  const match = REPOSITORY_SERVER.exec(serverName);
  return match ? Number(match[1]) : undefined;
}

/**
 * The path name part of `--repository-path-name`: lowercased, and a full server name copied from
 * LeanScope classic (`leanscope-<repositoryPathName>-<id>`) works too.
 */
export function repositoryPathNameSlug(repositoryPathName, repositoryId) {
  let slug = String(repositoryPathName).trim().toLowerCase();
  if (slug.startsWith('leanscope-')) slug = slug.slice('leanscope-'.length);
  if (repositoryId !== undefined && slug.endsWith(`-${repositoryId}`)) slug = slug.slice(0, -`-${repositoryId}`.length);
  return slug;
}

/**
 * A `--repository-path-name` from free text, such as the admin channel's `repositoryPathName`
 * ("Acme Research / Customer Study") or a project folder: German umlauts and ß spelled out, other
 * accents dropped, lowercase, anything else a single hyphen. '' when nothing is left.
 */
export function slugify(...parts) {
  return parts
    .filter((p) => typeof p === 'string' && p.trim())
    .join('-')
    .replace(/[äÄ]/g, 'ae')
    .replace(/[öÖ]/g, 'oe')
    .replace(/[üÜ]/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** `leanscope-<repositoryPathName>-<id>`, the path name part cut so the whole stays within 64 characters. */
export function repositoryServerName({ repositoryPathName, repositoryId }) {
  const suffix = `-${repositoryId}`;
  const room = MAX_SERVER_NAME - 'leanscope-'.length - suffix.length;
  const full = repositoryPathNameSlug(repositoryPathName, repositoryId);
  // Too long: cut at the last hyphen that fits, so no word is cut in half; one endless word is cut hard.
  const head = full.slice(0, room + 1);
  const hyphen = head.lastIndexOf('-');
  const cut = full.length <= room ? full : hyphen > 0 ? head.slice(0, hyphen) : full.slice(0, room);
  const slug = cut.replace(/-+$/, '');
  return `leanscope-${slug}${suffix}`;
}

/** The variable a repository server's token lives in: `LEANSCOPE_MCP_TOKEN_<id>`. */
export const repositoryTokenEnv = (repositoryId) => `LEANSCOPE_MCP_TOKEN_${repositoryId}`;

/** The VS Code input that holds a repository server's token (Local sessions, `--secrets prompt`). */
export const repositoryTokenInput = (repositoryId) => `leanscope-token-${repositoryId}`;

export function repositoryServer(options) {
  const agents = SERVERS.find((s) => s.name === 'leanscope-agents');
  return {
    name: repositoryServerName(options),
    path: `/mcp/${options.repositoryId}`,
    headers: agents.headers,
  };
}

export function repositoryTokenSecret({ repositoryId }) {
  return {
    id: 'token',
    env: repositoryTokenEnv(repositoryId),
    label: `LeanScope personal team-repos access token for repository ${repositoryId}`,
    help: secret('token').help,
    required: true,
  };
}

/** The servers a setup writes: the generic four, or the one repository server with `--repository-path-name`. */
export const serversFor = (options = {}) =>
  options.repositoryPathName ? [repositoryServer(options)] : SERVERS;

/** The secrets those servers use: with `--repository-path-name`, the repository's token replaces the shared one. */
export const secretsFor = (options = {}) =>
  options.repositoryPathName ? SECRETS.map((s) => (s.id === 'token' ? repositoryTokenSecret(options) : s)) : SECRETS;

export const secret = (id, options) => {
  const found = secretsFor(options).find((s) => s.id === id);
  if (!found) throw new Error(`unknown secret "${id}"`);
  return found;
};

export const url = (server) => `${MCP_HOST}${server.path}`;

/**
 * The secrets a config should reference: every required one plus the optional ones in `keys`
 * (`undefined` = all of them). `options` picks the repository's token with `--repository-path-name`.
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
