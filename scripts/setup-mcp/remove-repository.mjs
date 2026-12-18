// `--remove-repository <id>`: take one repository's server out of a client's file again: every
// entry bound to that repository (`leanscope-<repositoryPathName>-<id>`, also one copied from
// LeanScope classic under another name), and in VS Code its token input when nothing else uses it.
// Everything else in the file stays; the file is deleted only when nothing is left. The stored
// token is forgotten separately (token-store.mjs, `forgetToken`).

import { existsSync, readFileSync } from 'node:fs';
import { repositoryOfServer } from './catalog.mjs';
import { parse, stringify } from './json.mjs';

const codexMarkers = (id) => ({
  begin: `# >>> leanscope agent-kit repository ${id} (managed by scripts/setup-mcp.mjs) >>>`,
  end: `# <<< leanscope agent-kit repository ${id} <<<`,
});

/** The server names in `client`'s file bound to repository `id`; [] when none or no file. */
export function repositoryServers(client, context, id) {
  const file = client.target(context);
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  if (client.id === 'codex') {
    const { begin, end } = codexMarkers(id);
    const start = text.indexOf(begin);
    if (start < 0) return [];
    const block = text.slice(start, text.indexOf(end, start));
    return [...block.matchAll(/^\[mcp_servers\.([^\]]+)\]$/gm)].map((m) => m[1]);
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch {
    return [];
  }
  return Object.keys(config.servers ?? config.mcpServers ?? {}).filter((n) => repositoryOfServer(n) === id);
}

/**
 * `client`'s file without repository `id`'s server: { file, content } with `content` undefined when
 * the file would be left empty (the caller deletes it), or `null` when there is nothing to remove.
 */
export function withoutRepository(client, context, id) {
  const file = client.target(context);
  if (repositoryServers(client, context, id).length === 0) return null;
  const text = readFileSync(file, 'utf8');
  if (client.id === 'codex') {
    const { begin, end } = codexMarkers(id);
    const start = text.indexOf(begin);
    const stop = text.indexOf(end, start);
    const rest = `${text.slice(0, start)}${text.slice(stop + end.length)}`.replace(/\n{3,}/g, '\n\n');
    return { file, content: rest.trim() ? `${rest.trim()}\n` : undefined };
  }
  const config = parse(text, file);
  const key = config.servers ? 'servers' : 'mcpServers';
  const servers = Object.fromEntries(Object.entries(config[key]).filter(([n]) => repositoryOfServer(n) !== id));
  const next = { ...config, [key]: servers };
  if (Object.keys(servers).length === 0) delete next[key];
  if (Array.isArray(next.inputs)) {
    // Our inputs go when no server left in the file uses them (the token input, and LLM key inputs
    // only this server used); everyone else's stay.
    const used = JSON.stringify(servers);
    const inputs = next.inputs.filter((i) => !i?.id?.startsWith('leanscope-') || used.includes(`\${input:${i.id}}`));
    if (inputs.length > 0) next.inputs = inputs;
    else delete next.inputs;
  }
  return { file, content: Object.keys(next).length > 0 ? stringify(next) : undefined };
}
