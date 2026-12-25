# LeanScope Agent Kit

Model, run and extend **LeanScope choreos** — scripted conversations between AI personas and humans:
interviews, onboardings, panel discussions — straight from your coding agent.

Works with **Claude Code**, **GitHub Copilot** (VS Code *Agent* sessions and Copilot CLI), **OpenAI
Codex** and **Cursor**.

Out of the box, batteries not included: everything runs in **your** LeanScope repository, with
**your** personal team-repos access token and **your own LLM keys**. The hosted agent server holds
your keys in memory for a session and never stores them.

## Start here

1. Install the plugin for your client: [Claude Code](#claude-code),
   [VS Code](#github-copilot-in-vs-code), [Copilot CLI](#github-copilot-cli),
   [Codex](#openai-codex) or [Cursor](#cursor).
2. Open your project (an empty folder is fine), start a **new** chat with your agent and type:

   > Use the quickstart skill of the leanscope-agent-kit plugin to get me started with LeanScope

The sentence names the skill and its plugin, so your agent doesn't go looking through other LeanScope tools first.
The quickstart then takes over: your agent checks the connection, helps you set it up if needed, and
then asks what you want to build. If nothing LeanScope-specific happens, the plugin isn't loaded in
this chat: check step 1. In Claude Code you can also start it directly with
`/leanscope-agent-kit:leanscope-quickstart`.

## What your agent can do with it

| Skill | Your agent… |
| --- | --- |
| `leanscope-quickstart` | gets you started: sets up or repairs the connection, also for several repositories |
| `model-a-choreo` | creates or changes a choreo: steps, personas, questions, branches, remembered answers |
| `run-a-choreo` | starts a session, lets you answer it turn by turn, reads the transcript and the log |
| `write-a-worker` | scaffolds an endpoint in your project that a step calls while the session runs |
| `review-a-choreo` | checks an existing choreo against current authoring rules and reports what to fix, without changing it |
| `style-a-choreo` | changes a choreo's look and pace: derives a theme, a look per step, an app's page, its Config |

## 1. The batteries

| Secret | |
| --- | --- |
| LeanScope personal team-repos access token | required; it names the repository your choreos live in |
| OpenAI key | for most choreos, and for live voice calls |
| Anthropic, Mistral, ElevenLabs keys | optional, as your choreos need them |

At least one completion-model key is needed to run a choreo. Never paste any of them into a chat.

**Claude Code and VS Code *Local* sessions ask for them** and store them themselves (OS credential
store, or encrypted by VS Code). Nothing to set up beforehand.

**Copilot CLI, VS Code *Copilot* sessions, Codex and Cursor read them from environment
variables**, with exactly these names; they can't ask. The LeanScope token is the exception: the
default setup (`--connect`, below) asks for it in a masked window and stores it for you. For the
LLM keys, and for the fallback setup, add them to your shell
profile (`~/.zshrc` or `~/.bashrc`; `.env.example` lists the names), then restart the client from a
new terminal. Edit the profile outside VS Code (for example `open -e ~/.zshrc` on macOS): a file
open in VS Code is attached to the chat, token included. A project `.env` doesn't work: no MCP client reads it.

```sh
export LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN=…
export LEANSCOPE_OPENAI_API_KEY=…
# optional: LEANSCOPE_ANTHROPIC_API_KEY, LEANSCOPE_MISTRAL_API_KEY, LEANSCOPE_GOOGLE_API_KEY,
#           LEANSCOPE_ELEVENLABS_API_KEY, LEANSCOPE_TYPESAFE_API_KEY
```

## 2. Install

**The short way:** install the plugin for your client (below), then ask your agent *"Set up
LeanScope in this project."* It connects the MCP servers for you: a small window asks for your
LeanScope token, and the project gets its own server, bound to the token's repository.

To do the same by hand, run the setup script in your project; it needs Node.js, no clone:

```sh
npx -y github:leanscope/leanscope-agent-kit --connect --clients <client>
```

It opens the masked window, asks LeanScope which repository the token opens, stores the token as
`LEANSCOPE_MCP_TOKEN_<id>` (macOS Keychain, Windows user environment, Linux keyring) and writes one
server, `leanscope-<repositoryPathName>-<id>`: the repository's path name (group plus name, as
LeanScope gives it) and its id. Not for Claude Code yet (see
[One server per repository](#one-server-per-repository)).

If your client's file still has the generic servers from an earlier setup, `--connect` says so;
`--remove-generic --clients <client>` takes out just those (`--dry-run` previews it).
`--remove-repository <repositoryId> --clients <client>` takes one repository's server away again,
with the token the kit stored for it (`--keep-token` keeps the token).

The fallback, one set of servers for all repositories with one token
(`LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN`), and the only setup for Claude Code:

```sh
npx -y github:leanscope/leanscope-agent-kit --clients <client>
```

It writes references only, never a secret, and keeps every other server in the file. From a clone,
`node <path-to-agent-kit>/scripts/setup-mcp.mjs` takes the same options.

### Claude Code

```
/plugin marketplace add leanscope/leanscope-agent-kit
/plugin install leanscope-agent-kit@leanscope
```

In the **VS Code extension** these subcommands don't run: send `/plugin` on its own, add the
marketplace `leanscope/leanscope-agent-kit` under **Marketplaces**, and install
`leanscope-agent-kit` from it.

The plugin brings the skills and all four MCP servers, and asks for the token and keys while it
installs. To change them later: `/plugin configure leanscope-agent-kit@leanscope` (CLI); in the VS Code extension, send `/plugin` on its own → **Installed** → `leanscope-agent-kit` → **Configure**. (The shell command
`claude plugin install` doesn't ask; configure it afterwards.)

This also applies to the **Claude Code extension in VS Code**: a plugin installed for GitHub
Copilot in VS Code does not reach Claude Code. Each needs its own install.

Your agent can't run `/plugin`, but it can enable the plugin for the project:
`npx -y github:leanscope/leanscope-agent-kit --clients claude-code` adds this to `.claude/settings.json`, and
Claude Code offers the install when the next session starts:

```json
{
  "extraKnownMarketplaces": {
    "leanscope": { "source": { "source": "github", "repo": "leanscope/leanscope-agent-kit" } }
  },
  "enabledPlugins": { "leanscope-agent-kit@leanscope": true }
}
```

### GitHub Copilot in VS Code

The chat's **Session Target** control picks the harness, and each reads its own configuration:

- **Local** (once called *Agent*): reads the project's `.vscode/mcp.json`, and can ask for the
  token in a masked dialog (`${input:…}`). Set it up as below.
- **Copilot** (the Copilot harness, once called *Copilot CLI*): reads `~/.copilot/mcp-config.json`
  and your environment variables. It can't ask for anything, and VS Code doesn't hand it servers
  that need an input, so a prompting `.vscode/mcp.json` doesn't reach it. Set it up as in
  [Copilot CLI](#github-copilot-cli) below, then quit VS Code (⌘Q), start it from a new terminal
  (`code .`) and open a new Copilot session. Reload Window or reopening VS Code from the Dock is
  not enough: then Copilot sessions don't get the variables from your shell profile.

Set up the one you use. If you use both, VS Code Local sessions can list the servers twice; the
setup script warns when that happens. Don't add a workspace-root `.mcp.json` for the kit: VS Code
and Copilot CLI load it on top and the servers show up twice. If one is already there (or an empty
one is left over), `npx -y github:leanscope/leanscope-agent-kit --clean-root` removes the `leanscope-*`
entries and deletes the file once nothing else is in it.

For *Local* sessions:

1. Install the plugin: Command Palette → **Chat: Install Plugin From Source** →
   `https://github.com/leanscope/leanscope-agent-kit` (or add `"chat.plugins.marketplaces": ["leanscope/leanscope-agent-kit"]`
   to your settings). VS Code also discovers the skills when this repository is cloned into
   `.agents/skills`.
2. Ask your agent *"Use the quickstart skill of the leanscope-agent-kit plugin to set up LeanScope in this project for repository <id>."* It writes `.vscode/mcp.json` for you (or run
   `npx -y github:leanscope/leanscope-agent-kit --clients vscode` yourself). A plugin can't ask for secrets
   (the Agent Plugins format has no inputs), which is why the servers live in your project. Then
   Command Palette → **MCP: List Servers**, start the `leanscope-*` servers: VS Code asks for your
   token and OpenAI key in a masked dialog and stores them encrypted. For other keys add
   `--keys openai,anthropic,mistral,google,elevenlabs,typesafe` (each key is one dialog); to use environment
   variables instead, add `--secrets env`.

**Updating the plugin.** VS Code keeps the version you installed and doesn't update it on its own.
Pull the newest one with
`git -C ~/.vscode/agent-plugins/github.com/LeanScope/agent-kit pull`, or uninstall the plugin and
install it again, then reload the window. If the `leanscope-*` servers show up twice, or every one
of them reports "Unknown MCP channel", you still have a plugin that brings its own servers (0.1.x,
or 0.3.1 with its root `mcp.json`): update it.

### GitHub Copilot CLI

1. Optional, for the skills: `copilot plugin install leanscope/leanscope-agent-kit`.
2. `npx -y github:leanscope/leanscope-agent-kit --clients copilot-cli`
   → adds the servers to `~/.copilot/mcp-config.json` (or `$COPILOT_HOME`), for every project and
   for VS Code *Copilot* sessions too.
   They reference your environment variables (`${LEANSCOPE_…}`), so set them first (see
   [the batteries](#1-the-batteries)).

### OpenAI Codex

1. `codex plugin marketplace add leanscope/leanscope-agent-kit`, then install **leanscope-agent-kit** from `/plugins`
   (CLI). In the IDE extension, plugins are not available yet: clone this repository and copy
   `skills/*` into your project's `.agents/skills/`.
2. `npx -y github:leanscope/leanscope-agent-kit --clients codex`
   → writes the `[mcp_servers.leanscope-*]` block into `.codex/config.toml`, which Codex reads only
   in trusted projects. Token and keys come from your environment variables
   (`bearer_token_env_var`, `env_http_headers`).

### Cursor

1. Install the plugin from the marketplace, or copy this repository to
   `~/.cursor/plugins/local/agent-kit`.
2. `npx -y github:leanscope/leanscope-agent-kit --clients cursor`
   → writes `.cursor/mcp.json`, referencing your environment variables (`${env:…}`).

## 3. First steps

Tell your agent: *"Use the quickstart skill of the leanscope-agent-kit plugin to get me started with LeanScope."* Once the servers work, just ask for what you
want: the agent goes straight to work, without setup questions. Otherwise it first asks which
client you use (VS Code Local or Copilot session, Claude Code, Copilot CLI, Codex, Cursor), checks
each server, and sets up the project's own server: you only paste your token into the window it
opens. It finds your repository from the token; it never asks for its id.

Only servers that your project names count: in the `## LeanScope` section of its `AGENTS.md`, or in
a configuration file in the project folder. Copilot and plugins load LeanScope servers in every
project, even an empty one. There, your agent doesn't use them: it starts from scratch and sets up
the project's own connection. To use an existing server anyway, tell your agent which.

LeanScope connectors in your claude.ai account show up in Claude Code in every project, even an
empty one. The kit doesn't treat them as this project's connection, because they may open another
repository. To use one anyway, tell your agent which.

Something not working? This diagnoses it without changing anything and without printing a secret.
It shows whether the token is set and exported in your shell profile, what LeanScope says to it, and
what to do next:

```sh
npx -y github:leanscope/leanscope-agent-kit --check --clients <client>
```

### One server per repository

`--connect` gives each project the server of its repository, so several LeanScope repositories,
each with its own token, stay apart. When you know the repository's path name and id, you can also
write that server without the window, and store its token yourself:

```sh
npx -y github:leanscope/leanscope-agent-kit --clients <client> --repository-path-name acme-intake --repository 4321
```

This writes one server, `leanscope-acme-intake-4321`, bound to repository 4321, with the admin,
graphql and agents tools together. Its token goes into `LEANSCOPE_MCP_TOKEN_4321` (on Windows a user
environment variable; VS Code *Local* sessions ask for it in a masked dialog instead). The names:
server `leanscope-<repositoryPathName>-<id>`, at most 64 characters, token
`LEANSCOPE_MCP_TOKEN_<id>`, as LeanScope classic's MCP installation instructions use them. An entry copied from there is the same server.
The setup replaces it, and the server name copied from there works as `--repository-path-name` too (`--name` is its old name and still works). Each repository
gets its own server next to the others. The setup prints a short `## LeanScope` section for the
project's `AGENTS.md`: the server and repository to use, the variable name, and the rule to stop on
a token for another repository. `--check --clients <client> --repository <id>` tests it, also an
entry copied from LeanScope classic. Not yet available for Claude Code.

Then, for example:

- *"Show me the choreos in my repository."*
- *"Run the interview choreo and let me answer the questions."*
- *"Add a step that asks for the participant's role, and remember the answer for next time."*
- *"When the guide is uploaded, call my endpoint to summarise it."*
- *"Review the onboarding choreo: what would you change?"*
- *"Give the onboarding choreo a darker theme and slower speech."*

## How it fits together

```
your coding agent ──MCP──▶ leanscope-admin    ──▶ which repository your token names
                  ├─MCP──▶ leanscope-graphql  ──▶ your LeanScope repository   (model)
                  ├─MCP──▶ leanscope-catalog  ──▶ LeanScope's public catalog (types, voices)
                  └─MCP──▶ leanscope-agents   ──▶ hosted agent server        (run, your keys)
                                                        │
                                                        └──HTTP──▶ your worker  (optional)
```

The agent server's REST API is documented at `https://api.agents.leanscope.ai/api/v1/docs`.

## Example

`examples/interview-from-guide/` — an interview led by an AI persona over a live voice call, whose
questions come from an uploaded guide and whose answers are kept in the choreo's Inventory.

## Starter templates

- [leanscope-agent-kit-angular-quickstart](https://github.com/LeanScope/leanscope-agent-kit-angular-quickstart):
  fork it to build an Angular MVP on a choreo. The kit is already enabled for Claude Code, and the
  app has a client for the agent server's REST + SSE API.

## Security

- No secret ever lives in this repository or in the files the setup script writes.
- Keys reach the agent server as request headers that your client fills in, from its credential
  store or your environment; they never pass through your agent's context.
- CI scans every push for secrets (`.github/workflows/secret-scan.yml`).
