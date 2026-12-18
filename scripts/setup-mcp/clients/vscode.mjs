// VS Code, *Local* sessions (the Local harness, formerly "Agent"): `.vscode/mcp.json` in the
// project. `--secrets prompt` (default): VS Code asks for each secret once, with a masked dialog,
// and keeps it encrypted (`inputs` + `${input:…}`). `--secrets env`: `${env:…}` references.
// VS Code doesn't forward servers that need an input to *Copilot* sessions (the Copilot harness),
// which read the portable files instead: those need `copilot-cli`.

import { join } from 'node:path';
import { DEFAULT_PROMPTED_KEYS, repositoryTokenInput, renderServers, selectedSecrets } from '../catalog.mjs';
import { mergeServers, parse, stringify } from '../json.mjs';

const INPUT_PREFIX = 'leanscope-';
// A repository server's token (`--repository-path-name`) gets its own input, named after its repository; the LLM keys are shared.
const inputId = (secret, options) =>
  options.repositoryPathName && secret.id === 'token' ? repositoryTokenInput(options.repositoryId) : `${INPUT_PREFIX}${secret.id}`;

const keysFor = (options) =>
  options.keys ?? (options.secrets === 'env' ? undefined : DEFAULT_PROMPTED_KEYS);

export default {
  id: 'vscode',
  name: 'VS Code (Local sessions)',
  target: ({ project }) => join(project, '.vscode', 'mcp.json'),

  render(options) {
    const prompt = options.secrets !== 'env';
    const keys = keysFor(options);
    const reference = prompt ? (s) => `\${input:${inputId(s, options)}}` : (s) => `\${env:${s.env}}`;
    const servers = Object.fromEntries(
      renderServers(reference, keys, options).map(({ name, url, headers }) => [
        name,
        { type: 'http', url, headers },
      ]),
    );
    const inputs = prompt
      ? selectedSecrets(keys, options).map((s) => ({
          type: 'promptString',
          id: inputId(s, options),
          description: `${s.label}. ${s.help}`,
          password: true,
        }))
      : [];
    return { servers, inputs };
  },

  merge(text, { servers, inputs }, file) {
    const config = mergeServers(parse(text, file), 'servers', servers);
    // Ours are rewritten; an older one of ours stays only while a server in the file still uses
    // it (another repository's token, a key the other set prompts for). Switching to env drops them.
    // Everyone else's inputs stay as they are.
    const used = JSON.stringify(config.servers);
    const fresh = new Set(inputs.map((i) => i.id));
    const kept = (config.inputs ?? []).filter(
      (i) => !i.id?.startsWith(INPUT_PREFIX) || (!fresh.has(i.id) && used.includes(`\${input:${i.id}}`)),
    );
    const nextInputs = [...kept, ...inputs];
    if (nextInputs.length > 0) config.inputs = nextInputs;
    else delete config.inputs;
    return stringify(config);
  },

  envSecrets: (options) => (options.secrets === 'env' ? selectedSecrets(keysFor(options), options) : []),

  after: (options) =>
    (options.secrets === 'env'
      ? 'VS Code reads the variables from the environment it was started from: quit it and start it from a terminal (`code .`).'
      : 'In a Local session, MCP: List Servers → start each leanscope-* server: VS Code asks for the token (and each key) once, masked, and stores them encrypted.') +
    ' This covers Local sessions only. Copilot sessions (Session Target "Copilot") and Copilot CLI never show this prompt and skip these servers: they need --clients copilot-cli.',
};
