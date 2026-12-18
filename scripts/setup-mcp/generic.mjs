// The generic servers (`leanscope-admin`, `leanscope-graphql`, `leanscope-agents`, one token for
// every repository) next to a repository's own server. `--connect` warns when a client's file still
// registers them; `--remove-generic` takes exactly those three out of it, and nothing else:
// repository servers, other servers and other keys stay. In VS Code, an input goes only when no
// server left in the file still uses it (the LLM key inputs are shared with repository servers).

import { existsSync, readFileSync } from 'node:fs';
import { SERVERS } from './catalog.mjs';
import { parse, stringify } from './json.mjs';

const GENERIC = new Set(SERVERS.map((s) => s.name));
const CODEX_BEGIN = '# >>> leanscope agent-kit (managed by scripts/setup-mcp.mjs) >>>';
const CODEX_END = '# <<< leanscope agent-kit <<<';

/** The generic servers registered in `client`'s file, by name; [] when none or no file. */
export function genericServers(client, context) {
  const file = client.target(context);
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  if (client.id === 'codex') {
    return text.includes(CODEX_BEGIN) ? [...GENERIC].filter((n) => text.includes(`[mcp_servers.${n}]`)) : [];
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch {
    return [];
  }
  const servers = config.servers ?? config.mcpServers ?? {};
  return Object.keys(servers).filter((n) => GENERIC.has(n));
}

/**
 * `client`'s file without the generic servers: { file, content } with `content` undefined when the
 * file would be left empty (the caller deletes it), or `null` when there is nothing to remove.
 */
export function withoutGeneric(client, context) {
  const file = client.target(context);
  if (genericServers(client, context).length === 0) return null;
  const text = readFileSync(file, 'utf8');
  if (client.id === 'codex') {
    const start = text.indexOf(CODEX_BEGIN);
    const end = text.indexOf(CODEX_END, start);
    const rest = `${text.slice(0, start)}${text.slice(end + CODEX_END.length)}`.replace(/\n{3,}/g, '\n\n');
    return { file, content: rest.trim() ? `${rest.trim()}\n` : undefined };
  }
  const config = parse(text, file);
  const key = config.servers ? 'servers' : 'mcpServers';
  const servers = Object.fromEntries(Object.entries(config[key]).filter(([n]) => !GENERIC.has(n)));
  const next = { ...config, [key]: servers };
  if (Object.keys(servers).length === 0) delete next[key];
  if (Array.isArray(next.inputs)) {
    const used = JSON.stringify(servers);
    const inputs = next.inputs.filter((i) => !i?.id?.startsWith('leanscope-') || used.includes(`\${input:${i.id}}`));
    if (inputs.length > 0) next.inputs = inputs;
    else delete next.inputs;
  }
  return { file, content: Object.keys(next).length > 0 ? stringify(next) : undefined };
}
