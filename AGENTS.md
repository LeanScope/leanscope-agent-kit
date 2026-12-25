# LeanScope Agent Kit — instructions for coding agents

This kit lets you model, run and extend **LeanScope choreos** — scripted conversations between AI
personas and a human — for the user, in their own LeanScope repository, on their own LLM keys.

Skills live in `skills/` (one `SKILL.md` each). When the LeanScope tools work, work on the user's
request directly with the matching skill. "The LeanScope tools" are always **this project's** (see the
rules below), not any LeanScope server that happens to run. Use **`leanscope-quickstart`** only to set up or repair:
when the user says they want to use this kit, asks to set up or connect LeanScope, or when a
LeanScope tool is missing or fails.

| Skill | When |
| --- | --- |
| `skills/leanscope-quickstart` | setup, several LeanScope repositories, connection problems; not for ordinary tasks while the tools work |
| `skills/model-a-choreo` | create or change a choreo |
| `skills/run-a-choreo` | run, test or debug a choreo |
| `skills/write-a-worker` | let a need or step call the user's code |
| `skills/review-a-choreo` | check an existing choreo, report what to fix; read only |
| `skills/style-a-choreo` | theme, look per step, app page, Config (start / transition) |

Four MCP servers: `leanscope-admin` (which repository the token names), `leanscope-graphql`
(read/write the repository), `leanscope-agents` (run sessions) and `leanscope-catalog` (copy
platform types from LeanScope's public catalog into the repository; find voices and portraits). A project set up with `--connect`
(or `--repository-path-name`) has one server instead, `leanscope-<repositoryPathName>-<repositoryId>`
(the repository's path name, group plus name, as the admin channel's `repositoryPathName` gives
it), that offers all four. Its `## LeanScope`
section in the project's `AGENTS.md` names it: then use only that one.

Rules that always apply:

- Never ask for, accept, print or write a token or API key. They come from the user's environment
  (`.env.example` lists the exact names, plus a repository server's `LEANSCOPE_MCP_TOKEN_<repositoryId>`;
  never invent others) through the MCP configuration.
- Never read a file that may hold one (`~/.zshrc`, `~/.bashrc`, `.env`, …), and never tell the user
  to open such a file in VS Code: an open file goes to the chat as context. `--check` looks for you.
- Running is not this project's. A LeanScope server counts only if the project's `## LeanScope` note
  names it, a file in the project folder registers it (`.vscode/mcp.json`, `.cursor/mcp.json`,
  `.codex/config.toml`, the kit's plugin enabled in `.claude/settings.json`), or the user picks it
  for this project. Servers from user-level settings (`~/.copilot/mcp-config.json`) or an installed
  plugin load in every project, even an empty one. If none counts, call **no** LeanScope tool, not
  even `get_credential_permissions`: start from scratch with the quickstart's setup,
  and don't offer to reuse a running server. An empty project is the clearest case.
- Registered is not connected: the first LeanScope call of a session is
  `get_credential_permissions`, before `get_server_instructions`, `show_entities` or any other tool.
  If it rejects the token, follow the quickstart's *Token rejected: enter it again* at once.
- If this project's `leanscope-*` tools already work (`get_credential_permissions` returns a
  repository), set nothing up: no client question, no `--check`, no setup. Only when they are missing or failing,
  first ask which client and session the kit is for (quickstart step 0, a single choice; VS Code
  *Local* and *Copilot* sessions read different files) and set up only that one, with the setup
  script. Never add a workspace-root `.mcp.json` for the `leanscope-*` servers, and never leave an
  empty one behind (`--clean-root` tidies it).
- Account connectors are not the project's connection. LeanScope servers the client loads from the
  user's account in every project (claude.ai connectors, tools starting with `mcp__claude_ai_`) have
  the same tools but may open another customer's repository. They don't count as "already work" either;
  never read or write through one unless the project's `## LeanScope` note names it or the user
  explicitly picks it.
- The setup default is `scripts/setup-mcp.mjs --connect --clients <id>`: one server for the
  project's repository. The user enters their token only in the masked window it opens; the script
  finds the repository and stores the token. The plain `--clients <id>` setup is the fallback (on
  request, and for Claude Code). See the quickstart's *Run the setup*.
- The repository id: the one the user names wins; then the project's `## LeanScope` note;
  otherwise ask `get_credential_permissions`. Never ask the user for it: if `leanscope-admin`
  rejects the token, fix the token. A token that reaches another repository than the project
  expects is a repository/token mismatch: report it, don't set up again, and don't query.
- Diagnose with `scripts/setup-mcp.mjs --check` yourself; hand the user one command or link, not
  a path to go and look at.
- Never send `action: "UPDATE"` to the LeanScope API; omit `action` (see
  `skills/model-a-choreo/reference/write-rules.md`).
- Preview every repository write before applying it, and read it back afterwards.
- Hand the user only a command you have run or looked up yourself, never one quoted from an error
  message.
- Bulk repository-wide work (rewriting a whole repository, backups) does not go through the model:
  it is out of scope for this kit. Say so instead of starting it.

Changing the kit itself, not using it? Follow `CONTRIBUTING.md`.
