// OpenAI Codex: `.codex/config.toml` in the project (read in trusted projects only). Codex can't
// prompt; it reads the token via `bearer_token_env_var` and the keys via `env_http_headers`.
//
// Rather than parse and re-serialise a TOML file this script doesn't own, it owns ONE block between
// two marker lines and replaces exactly that block on every run. The rest of the file is never
// touched or reformatted. A repository server (`--repository-path-name`) gets a block of its own per repository,
// so sets never overwrite each other, and a new name for the same repository replaces it.

import { join } from 'node:path';
import { secret, selectedSecrets, serversFor, url } from '../catalog.mjs';

const markers = (options) => {
  const tag = options.repositoryPathName ? `leanscope agent-kit repository ${options.repositoryId}` : 'leanscope agent-kit';
  return { begin: `# >>> ${tag} (managed by scripts/setup-mcp.mjs) >>>`, end: `# <<< ${tag} <<<` };
};

export default {
  id: 'codex',
  name: 'Codex',
  target: ({ project }) => join(project, '.codex', 'config.toml'),

  render(options) {
    const ids = new Set(selectedSecrets(options.keys, options).map((s) => s.id));
    const sections = serversFor(options).map((server) => {
      const lines = [`[mcp_servers.${server.name}]`, `url = "${url(server)}"`];
      const extra = [];
      for (const [header, h] of Object.entries(server.headers)) {
        if (!ids.has(h.secret)) continue;
        if (header === 'Authorization' && h.prefix === 'Bearer ') {
          lines.push(`bearer_token_env_var = "${secret(h.secret, options).env}"`);
        } else {
          extra.push(`"${header}" = "${secret(h.secret, options).env}"`);
        }
      }
      if (extra.length > 0) lines.push(`env_http_headers = { ${extra.join(', ')} }`);
      return lines.join('\n');
    });
    const { begin, end } = markers(options);
    return [begin, sections.join('\n\n'), end].join('\n');
  },

  merge(current = '', block) {
    // The block's own first and last line are its markers.
    const lines = block.split('\n');
    const [BEGIN, END] = [lines[0], lines[lines.length - 1]];
    const start = current.indexOf(BEGIN);
    const end = start >= 0 ? current.indexOf(END, start) : -1;
    if (start >= 0 && end > start) {
      return `${current.slice(0, start)}${block}${current.slice(end + END.length)}`;
    }
    const gap = current ? (current.endsWith('\n') ? '\n' : '\n\n') : '';
    return `${current}${gap}${block}\n`;
  },

  envSecrets: (options) => selectedSecrets(options.keys, options),
  after: () => 'Codex reads a project .codex/config.toml only when you trust the project.',
};
