---
name: leanscope-quickstart
description: Use to set up or repair the LeanScope connection. Read it BEFORE calling any LeanScope tool, also when leanscope-* MCP servers are already registered, if the user wants to use or start with this agent kit ("I want to use the LeanScope agent kit") or asks to set up, connect or install LeanScope: registered tools don't prove that they belong to this project or that the token works. Only a server that the project's own files name counts; an empty project starts from scratch. Also use it as soon as a LeanScope MCP tool is missing or a call fails with "LeanScope did not accept the token", a wrong repository or a connection error, and for separate servers for several repositories. It checks the token first, has the user re-enter a rejected one in a masked window, and gives a project without a connection its own server. Not for ordinary LeanScope tasks (choreos, personas, scenarios) while the LeanScope tools work — use model-a-choreo, run-a-choreo, write-a-worker, review-a-choreo or style-a-choreo directly then.
---

# LeanScope quickstart

LeanScope runs **choreos**: scripted conversations between AI personas and a human — an interview,
an onboarding, a panel discussion — authored as data in a LeanScope repository and run by the
hosted agent server. This kit lets you, a coding agent, do these things for the user:

| The user wants to…                                   | Skill            | MCP server          |
| ---------------------------------------------------- | ---------------- | ------------------- |
| create or change a choreo, its personas or questions | `model-a-choreo` | `leanscope-graphql` |
| try it out, answer it turn by turn, debug it         | `run-a-choreo`   | `leanscope-agents`  |
| let a step call their own code                       | `write-a-worker` | both                |
| check an existing choreo without changing it         | `review-a-choreo` | `leanscope-graphql` |
| change its theme, look per step or Config            | `style-a-choreo` | `leanscope-graphql` |
| fill a new repository with LeanScope's types, find a voice or portrait | `model-a-choreo` | `leanscope-catalog` |

Everything runs **as the user**: their LeanScope repository, their personal team-repos access
token, their own LLM keys.
Nothing is billed to anyone else, and the engine never stores their keys.

Three rules for the whole skill:

- **Never read a file that may hold a secret.** No `cat`, `view`, `head`, `grep` or reading tool on
  `~/.zshrc`, `~/.bashrc`, `~/.zprofile`, `~/.zshenv`, `.env` or similar, not even "to check the
  spelling". Never tell the user to open one **in VS Code** either: a file open in VS Code's editor
  is attached to the chat as context, and every token in it goes to the model. `--check` (step 2)
  looks into the profiles for you and never prints a value. If such a file shows up in the chat
  anyway, don't quote from it, and tell the user to close that editor tab and treat the token and
  keys in it as exposed: revoke and replace them.
- **Diagnose it yourself, then hand over one action.** Run the checks below yourself. When the user
  has to do something, give them **one command to run or one link to click** (`open -e ~/.zshrc` in
  Terminal, a markdown link to a config file without secrets), never "go and look in directory X".
- **Never ask for the repository id.** The token decides the repository (step 3).

## Already connected? Skip the setup

**Check this first, before step 0, and before calling any LeanScope tool.** A server that is
running is not yet this project's server: clients also load servers from the user's own settings,
from plugins and from their account, in every project, even an empty one. Look in the project
folder, not in your tool list. A server belongs to this project only if one of these is true:

1. the project's `AGENTS.md` names it under `## LeanScope`;
2. a file **in the project folder** registers it: `.vscode/mcp.json`, `.cursor/mcp.json`,
   `.codex/config.toml`, or, for Claude Code, `.claude/settings.json` enabling the kit's plugin.
   Look for the server names only (`leanscope-…`), and don't print the rest of the file;
3. the user picked it for this project in this conversation.

`~/.copilot/mcp-config.json`, VS Code's user settings and an installed plugin are **not** in the
project: they prove nothing, whatever the server is called (`leanscope-admin`, `-graphql`,
`-agents`, `-catalog` included).

**None of them is true: start from scratch.** An empty folder, or a project without an `AGENTS.md`,
is the clearest case. Don't call any LeanScope tool, not even `get_credential_permissions`: it would
open a repository that has nothing to do with this project. Don't offer a running server either, and
don't ask whether to reuse one: it is left over from another project or an earlier run. Say in one
line "This project has no LeanScope connection yet, so I'll set one up", and go to step 0, then
straight to step 2, *Run the setup*.

Only if the user asks for an existing server **on their own**: call `get_credential_permissions` on
it, name the repository, and have the user confirm it before anything else. Then offer a
`## LeanScope` note for the project's `AGENTS.md` with that server and `(repository <id>)`, so that
the next session knows.

**One is true:** with several registered and no note, ask which one to use. Call
`get_credential_permissions` there, **as the first LeanScope call**: not
`get_server_instructions`, `get_platform_context`, `search_schema` or `show_entities`. Those can
answer, or fail with an unrelated error, while the token is rejected. If it returns
`repositoryIds`, the kit works: say so in one line ("LeanScope is connected, repository …", with
its path name when you got one) and go straight to step 3 and step 4. Don't ask
the client question, don't run `--check` or the setup, and don't touch any config file.
An existing, working configuration of this project is never a reason to set up again.

If it returns a repository other than the one the project's note expects, that is a **wrong
repository** (step 1), not a missing setup. If the tools are missing, or that call fails,
continue with step 0. If it says the token is rejected, the server is set up and only the token is
wrong: after step 0, go to *Token rejected: enter it again*.

### Account connectors are not this project's connection

Some clients also load servers from the user's **account**, in every project, even an empty one.
In Claude Code these are the claude.ai connectors: their tools start with `mcp__claude_ai_`. A
LeanScope connector there has the same tools as the kit, `get_credential_permissions` included, and
answers with a repository that may have nothing to do with this project, such as another
customer's. So the server decides, not the tool's name:

- **Never count one as "connected"**, and never read or write through one, unless the project's
  `## LeanScope` note names it or the user explicitly picks it for this project.
- **Only account connectors there, no kit server:** this project is not connected. Say so in
  plain words and list the connectors by name: "This project has no LeanScope connection yet. I can
  see LeanScope connectors from your claude.ai account (…), but they belong to your account, not to
  this project." Offer to set up the kit's own connection, and continue with step 0. Don't call
  each connector to find out its repository.
- **The user picks a connector:** call `get_credential_permissions` on it, name the repository, and
  have them confirm it before anything else. Offer a `## LeanScope` note for the project's
  `AGENTS.md` with that server and repository, so the next session knows.

## 0. Which client and session are you in?

**Ask this once per conversation, before any check or setup step below**: one question, a single choice, with what
you detected marked as *(suggested)*. Once the user has answered, or has named their client, that
is the answer for the rest of the conversation: **don't ask again**, also not when you read this
skill again or the user says "check again" or "I restarted". Use the client's choice dialog where
it has one. Your system prompt or tool list usually names the client; in VS Code, the chat's **Session Target** control
shows Local, Copilot, Claude, Codex or Cloud. Detection alone has been wrong before, and one click
costs the user nothing.

> Which client should the kit work with?
> VS Code, Local session · VS Code, Copilot session · Claude Code (CLI or VS Code extension) ·
> Copilot CLI in a terminal · Codex · Cursor

Each choice is one `--clients` id, one file and one way to get the secrets:

| You are running in                                                         | `--clients`   | It reads                                                                 | Masked prompt for secrets? |
| -------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------ | -------------------------- |
| Claude Code (CLI or VS Code extension)                                     | `claude-code` | the kit's plugin (enabled in `.claude/settings.json`)                    | yes, at plugin install     |
| VS Code, **Local** session (Session Target "Local"; once called *Agent*)   | `vscode`      | `.vscode/mcp.json` (`servers`, `${input:…}`)                             | yes, when a server starts  |
| VS Code, **Copilot** session (Session Target "Copilot", the Copilot harness; once called *Copilot CLI*) | `copilot-cli` | `~/.copilot/mcp-config.json` (`mcpServers`, `${VAR}`). VS Code doesn't forward `.vscode/mcp.json` servers that need an input | **no**: environment variables |
| Copilot CLI in a terminal                                                  | `copilot-cli` | `~/.copilot/mcp-config.json`; never `.vscode/mcp.json`                   | **no**: environment variables |
| Codex                                                                      | `codex`       | `.codex/config.toml` (trusted projects only)                             | no: environment variables  |
| Cursor                                                                     | `cursor`      | `.cursor/mcp.json`                                                       | no: environment variables  |

Work with **only that client** from here on. Every extra file is a second registration of the same
servers. If the user also uses another session type, say so and ask before adding a second client.

## 1. Check the connection

Check only this project's servers (*Already connected?* above), each on its own, and report each one
by name. Never say just "the tools aren't available". No server belongs to this project → it is
*not configured*: call none, go to step 2, *Run the setup*.

| Server              | Connected when…                                                                  |
| ------------------- | -------------------------------------------------------------------------------- |
| `leanscope-admin`   | `get_credential_permissions` returns `repositoryIds`                              |
| `leanscope-graphql` | `search_schema` answers **and** admin accepted the token (see below)              |
| `leanscope-agents`  | `session_start` is there                                                         |
| `leanscope-catalog` | `catalog_get_resources` is there                                                 |

**`get_credential_permissions` is the token check for all four servers.** They all send the same
personal team-repos access token. `search_schema` answers even when that token is wrong, so on its
own it proves only that `leanscope-graphql` is reachable, not that it can read the repository. If
admin says the token is rejected (401/403, "LeanScope did not accept the token"), say so **once
for all four servers**: "the token is missing or rejected". Then go to step 2. Don't ask for a
repository id, because a repository needs a token graphql accepts.

Each server is in one of three states. Tell the user which one, because the fixes differ:

- **connected**: as in the table.
- **not configured in this client**: its tools aren't there at all (tools of
  an account connector, or of a server this project doesn't name, don't count). This is missing
  configuration *for the session you are in*, even if a file elsewhere lists the server (a VS Code
  Copilot session skips `.vscode/mcp.json` servers that need an input). Go to step 2, *Run the
  setup*. **Exception, Claude Code:** the kit's plugin is installed and enabled, but its
  `leanscope-*` servers are missing from `/mcp` (grey dots in `/plugin`). Then its token is empty,
  typically after an uninstall and reinstall, and Claude Code silently doesn't start the servers.
  Don't run the setup: tell the user to send `/plugin` on its own → **Installed** →
  `leanscope-agent-kit` → ⚙︎ **Configure** → enter the token, then start a new session.
- **wrong repository**: the token is accepted, but `repositoryIds` lacks the repository the
  project expects (its `## LeanScope` note, or the one the user named). That's a repository/token
  mismatch: the variable holds another repository's token, or the user is in the wrong project.
  Say exactly that, with both ids. Don't run the setup again, don't add a configuration, and don't
  query or write anything until it is fixed. The fix is the right repository's token in that variable
  (*Token rejected: enter it again*), then a reload.
- **configured but failing**: the tool exists, or the client lists the server, but the call or the
  start fails. That's authentication or startup, not missing configuration: don't run the setup
  again, and don't add a second configuration. Run `--check` (step 2) and name the cause:
  - **401/403, a rejected token, or a server that won't start because a variable is empty**: the
    token is missing or wrong where this client reads it (step 2, *Token rejected: enter it again*).
  - **the literal text `${input:…}` or `${…}` in an error, or "unsupported" next to the server**:
    the client can't resolve that reference. You are in a session that doesn't prompt: recheck
    step 0.
  - **"Unknown MCP channel … Configured channels: default"** (often for all four servers at
    once): the server is reachable, but the host it points at doesn't serve the kit's channels.
    Almost always an outdated configuration: an old plugin install or an old setup still pointing
    at another host. Update the plugin and rerun the setup. In VS Code, also check whether the
    `leanscope-*` servers are listed twice (see step 2).
  - **404 / "Unknown MCP channel"** for one server only, with a current setup: that channel isn't
    deployed on the host. Nothing the user can fix. Say so and carry on with the other servers.
  - **network error / timeout**: the host isn't reachable from here.

`leanscope-graphql` with an accepted token is enough to read and model a choreo.
`leanscope-agents` is needed only to run one, `leanscope-catalog` only when the repository lacks a
platform type (every new one does) or a persona needs a voice or portrait. Only `leanscope-catalog` is
missing: the setup is from before kit 0.12.0. Run it again for this client, or update the plugin in
Claude Code. A repository server has the catalog tools itself.

**Until the token is accepted, don't start the user's actual task.** Don't ask what the choreo
should do, who it is for, or anything else about it: that is wasted effort while nothing can be
read or written. Fix the connection first (step 2), then ask.

## 2. Fix what is missing

**Never ask the user to paste a token or key into the chat**, and never write one into a file.
The setup gives the project **its own server**, bound to its repository (*One server per
repository* below), unless the user asks for one server for all repositories.

### Diagnose first: `--check`

Run it yourself, for the client from step 0. It is read-only and never prints a value:

```sh
node <kit>/scripts/setup-mcp.mjs --check --clients <id>
```

(`<kit>` is two folders up from this `SKILL.md`. Without a copy of the kit:
`npx -y github:leanscope/leanscope-agent-kit --check --clients <id>`.)

It reports: whether the client's file registers the four servers, whether each variable is set in
this shell and exported in a shell profile (yes/no, the name only), and what `leanscope-admin` says
to that token (ok and the repository, rejected, channel missing, no connection). Then it lists the
next steps as commands. **Relay its findings in one or two sentences and pass on its `Next:` steps
as they are**: they are already commands the user can run or files they can open.

Run by you, `--check` sees the client's own environment. **"not set in this shell, exported in
~/.zshrc"** means the client was started without the profile (VS Code opened from the Dock or
Spotlight, or not restarted): the file is fine, and only the reload step (below) is needed.
`--check` then also tests the token from the profile, read by an interactive shell and never
printed: "ok, the token reaches repository …" confirms it.

### Token rejected: enter it again

The server is registered, but LeanScope doesn't accept its token. **Never stop at the error, and go
through these steps right away, without waiting for the user to ask.** Don't conclude that the user
entered a wrong token: after `--connect` had accepted it, the usual cause is a client that was not
restarted and sends the unresolved `${LEANSCOPE_MCP_TOKEN_<id>}`, or an old value. Don't call other
LeanScope tools in the meantime, and don't send the user to a file to edit: on macOS the shell profile holds only a
Keychain lookup, not the token.

1. Run `--check --clients <id> --repository <repositoryId>` (without `--repository` for the generic
   servers). The id is the number at the end of the server's name. If it says the **stored token
   works**, the client runs with an old or empty value: only the reload is missing. Say "your
   token is fine, only the restart is missing", pass the reload step on, and don't ask for the token again.
2. Otherwise the token has to be replaced, by client:
   - **Copilot (CLI and VS Code Copilot session), Cursor, Codex, repository server:** say that a
     masked window will ask for a fresh token (app.leanscope.ai → avatar, top-right, with that
     repository open), then run it yourself, with a long timeout:
     `node <kit>/scripts/setup-mcp.mjs --connect --clients <id> --repository <repositoryId>`.
     It tests the token first, asks again in the same window when it is wrong, and replaces the
     stored one only if LeanScope accepts it.
   - **VS Code, Local session:** VS Code saved the token and doesn't ask again, so neither a restart
     nor `--connect` replaces it. Pass on the step `--check` prints: in `.vscode/mcp.json` (no
     secret in it), hover the `= **********` after `${input:leanscope-token-<repositoryId>}`, click
     **Edit**, enter the token, then restart the server.
   - **Claude Code:** `/plugin configure leanscope-agent-kit@leanscope` (CLI); in the VS Code extension, send `/plugin` on its own → **Installed** → `leanscope-agent-kit` → **Configure**.
   - **Generic servers** elsewhere: the steps `--check` prints.
3. Reload (below), then call `get_credential_permissions` again. Only when it returns
   `repositoryIds`, go on.

### Run the setup

When step 1 found a server **not configured**, **run the setup yourself; don't hand the user a
command.** The user doesn't need to know any flag, repository id or variable name: their token is
the only thing they enter, and they enter it in a window of their OS, never in the chat.

`<kit>` is two folders up from this `SKILL.md` (a plugin install or a clone). Without a copy of the
kit, use `npx -y github:leanscope/leanscope-agent-kit` instead of `node <kit>/scripts/setup-mcp.mjs`.
Run it from the user's project folder (the default `--project`).

**The default: the project's own server.** For every client except Claude Code. Say in one or two
plain sentences what happens, then run it, with a long timeout (10 minutes: the user may first have
to fetch the token):

> This project gets its own LeanScope connection, bound to its repository, so nothing can
> accidentally touch another one. A small window will now ask for your LeanScope token
> (app.leanscope.ai → avatar, top-right). It goes straight to your system's keychain or settings;
> I never see it.

```sh
node <kit>/scripts/setup-mcp.mjs --connect --clients <id>
```

The script opens a masked window (macOS dialog, Windows dialog, Linux zenity/kdialog), asks
LeanScope which repository the token opens (`repositoryIds`) and its path name
(`repositoryPathName`: group plus name, in one string), stores the token
as `LEANSCOPE_MCP_TOKEN_<id>` (macOS Keychain plus a line in the shell profile that reads it,
Windows user environment variable, Linux keyring), and writes one server,
`leanscope-<repositoryPathName>-<id>`, e.g. `leanscope-acme-research-customer-1234`.
repositoryPathName and repositoryId are all that identifies it. It never prints the token. Relay its result by exit code:

- **0, done**: LeanScope accepted the token. **Don't call the new server in this session** when the
  script printed a `Next:` reload step: the running client doesn't have the token yet, so the call fails
  with "LeanScope did not accept the token" although the token is right. Name the server and the file it wrote, pass on its `Next:` reload step as it is, and
  offer the `## LeanScope` section it printed for the project's `AGENTS.md` (*One server per
  repository*). For Copilot, say why it matters: its config is shared by every project, so without
  the note the next session can't tell that this server is this project's, and starts from scratch. If it warns that the file **still registers the generic servers**
  (`leanscope-admin`, `-graphql`, `-agents`, `-catalog`), say so and offer to remove them. Run the
  `--remove-generic` command it prints only once the user agrees, with `--dry-run` first. In the
  Copilot config (`~/.copilot/mcp-config.json`, shared by every project) ask first whether another
  project still uses them.
- **2, cancelled**: the user closed the window. Ask whether to try again; change nothing.
- **3, several repositories** (a personal service token, which opens more than one and comes
  without a path name): its last line is `{"choose":[{"id": …}, …]}`. Ask **one** single-choice
  question with those ids, then run it again with `--repository <the chosen id>`. The window asks for the token once more.
- **1, an error**: relay its `✗` line. The window has already asked three times for a wrong token;
  offer to open it again. A rejected token or a repository/token mismatch (the project
  note expects another repository) means a different token, not another setup. If no window can
  open (a Linux machine without a desktop), it prints one command with `--tty` for the user to
  run in their own terminal: pass that on as it is.

In a **VS Code Local** session the script stores nothing: VS Code asks for the token itself, in
its own masked dialog, when the server starts, so the user enters it a second time there. Tell them to paste only the token, without `Bearer`
in front: the configuration adds that itself, and VS Code doesn't check what was pasted.

**The fallback: one server for all repositories.** Only when the user asks for it explicitly, and
always for **Claude Code**: its plugin carries one set of servers with one token, so it can't have
a server per repository yet. Tell a Claude Code user exactly that in one sentence. Add `--dry-run`
first when the file already exists, to preview the change:

```sh
node <kit>/scripts/setup-mcp.mjs --clients <id>
```

It writes references to the secrets, never a secret, and keeps every other server in the file.
Tell the user which file it wrote, and relay its `!` warnings. Once the token is accepted, offer a
`## LeanScope` note here too, with the four servers and `(repository <id>)`.

For Claude Code, `claude-code` enables the kit's plugin, which brings the servers. Claude Code offers
the install on the next session start (you can't run `/plugin` yourself), asks for the secrets and
keeps them in the OS credential store; `/plugin configure leanscope-agent-kit@leanscope` changes them
(CLI). In the **VS Code extension** `/plugin` subcommands don't run: tell the user to send `/plugin`
on its own and use **Installed** → `leanscope-agent-kit` → **Configure** (or **Marketplaces** →
`leanscope` → **Update**).

A plugin installed in **VS Code does not cover Claude Code** in the same editor, and the other way
round: each has its own install.

Rules for the configuration:

- **Never promise VS Code's masked dialog** unless you are in a VS Code Local session. In a Copilot
  session, a `.vscode/mcp.json` with `${input:…}` can't work, however often it is restarted: say
  "this is a VS Code Copilot session, which can't ask for the token; it reads
  `~/.copilot/mcp-config.json` and your environment variables", then set up `copilot-cli`.
- **Never create a workspace-root `.mcp.json`**, or any other file, by hand to work around a missing
  prompt. The setup script writes the right file for each client.
- **A workspace-root `.mcp.json` with `leanscope-*` servers, or an empty one**: the setup warns
  about both. Show the user what it found and, once they agree, run
  `node <kit>/scripts/setup-mcp.mjs --clean-root` (`--dry-run` first). It removes only the
  `leanscope-*` servers and inputs, keeps everything else, and **deletes the file if nothing is
  left**. Don't edit it by hand, and never leave an empty config file behind.
- **Never invent variable names**: no shorter aliases, no names without the `LEANSCOPE_` prefix.
  Use exactly the ones under *Secrets* below (from `.env.example`). The script warns about any
  other name.

**Servers listed twice in VS Code, or "Unknown MCP channel" for all four:** either two files
register them (the setup script names both; keep the one for the user's session type), or an old
copy of the kit's VS Code plugin still brings its own `leanscope-*` servers: 0.1.x, or the 0.3.1
build that shipped a root `mcp.json` by mistake. VS Code doesn't update plugins on its own. Tell
the user to update it (README, *GitHub Copilot in VS Code*), then reload the window.

### Secrets

**`--connect` stores the project's token for the user**: they only enter it in the window. Everything
below is for the fallback setup, the LLM keys, and repairs.

Where a client reads the environment, these are the variables, exactly as `.env.example` names
them (a repository server's token: `LEANSCOPE_MCP_TOKEN_<id>`, see below). The user sets them
themselves; you never see or write the values. A project `.env` is not read by any MCP client.
The value must never land on a command line, in shell history or in a file you read. Tell them
exactly what to do, **for their OS**. `--check` picks the right way, names the file or command,
and fills in the variable:

- **macOS / Linux**: a command that opens the shell profile **outside VS Code**: in Terminal,
  `open -e ~/.zshrc` (macOS, opens TextEdit) or `nano ~/.zshrc`. Then: add these lines at the
  very end, with the values between the quotes, and save:

  ```sh
  export LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN="…"
  export LEANSCOPE_OPENAI_API_KEY="…"
  ```

  On macOS the token can stay in the Keychain instead of the file. In Terminal,
  `security add-generic-password -s LEANSCOPE_MCP_TOKEN_<id> -a "$USER" -w` asks for it, masked.
  The profile line is then
  `export LEANSCOPE_MCP_TOKEN_<id>="$(security find-generic-password -s LEANSCOPE_MCP_TOKEN_<id> -w)"`.
  The Keychain item carries the variable's name (`--connect` names it so too).
- **Windows**: there is no profile file. The variable is a *user* environment variable
  (`--connect` sets `LEANSCOPE_MCP_TOKEN_<id>` this way itself), set in PowerShell (outside
  VS Code) from a masked prompt. Never use `setx`, which puts the value on the
  command line:

  ```powershell
  $t = Read-Host -AsSecureString 'LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN'; [Environment]::SetEnvironmentVariable('LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN', [Net.NetworkCredential]::new('', $t).Password, 'User')
  ```

  The same for each key, with its name. Apps started afterwards see it. Quit VS Code completely
  (File → Exit, every window) and start it again; the Start menu is fine.

| Variable                                                                                                               | What                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN`                                                                           | their LeanScope personal team-repos access token                  |
| `LEANSCOPE_OPENAI_API_KEY`, `LEANSCOPE_ANTHROPIC_API_KEY`, `LEANSCOPE_MISTRAL_API_KEY`, `LEANSCOPE_GOOGLE_API_KEY`     | their own LLM keys; at least one completion model to run a choreo |
| `LEANSCOPE_ELEVENLABS_API_KEY`                                                                                         | optional; for ElevenLabs voices                                   |
| `LEANSCOPE_TYPESAFE_API_KEY`                                                                                           | optional; for 🎯 Decision Model steps                              |

The token comes from https://app.leanscope.ai/ (avatar, top-right).

### Reload the servers

After a change to the MCP configuration or to the variables, the tools show up only once the client
reloads its servers. Tell the user the step for **their** client, as a command where there is one:

| Client                  | After a config change                                                                                         | After setting or changing a variable                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Claude Code             | start a new session (accept the plugin install); `/mcp` shows the servers                                     | none needed; configure the plugin (`/plugin configure leanscope-agent-kit@leanscope`; VS Code extension: `/plugin` → Installed → Configure), then start a new session |
| VS Code, Local session  | Command Palette → **MCP: List Servers** → each `leanscope-*` server → **Start** (or **Restart**); enter the token in the masked dialog | — (prompted). A server that fails: **MCP: List Servers** → server → **Show Output**        |
| VS Code, Copilot session | open a new Copilot session                                                                                   | quit VS Code completely (⌘Q), open a **new Terminal window**, run `code <project folder>` there, open a new Copilot session. Reload Window or reopening VS Code from the Dock is **not** enough: then VS Code doesn't hand the profile's variables to Copilot sessions |
| Copilot CLI             | start a new `copilot` session; `/mcp` shows the servers                                                       | open a new terminal, run `copilot`                                                          |
| Codex, Cursor           | restart the client                                                                                            | quit it, start it from a new terminal (`cursor <project folder>` for Cursor)                |
| any client, on Windows  | as above                                                                                                      | quit the client completely (VS Code: File → Exit, every window) and start it again; no terminal needed |

Then check again (step 1). Still no tools → configuration is missing for this session: recheck
step 0. Tools there but failing → authentication or startup: run `--check` again.

## One server per repository

This is what `--connect` sets up (*Run the setup*), and what keeps several LeanScope repositories
apart. `--connect` finds the repositoryPathName and repositoryId from the token. Without the
window, the same server can be written with
`--repository-path-name <repositoryPathName> --repository <id>`, when both are known: the ones the
user named, or the id in a URL they copied from LeanScope classic (`…/mcp/<id>`). Free text such
as `"Acme Research / Customer"` is turned into its slug. (`--name` is the old name of
`--repository-path-name` and still works.) The user then
stores the token themselves (*Secrets*):

```sh
node <kit>/scripts/setup-mcp.mjs --clients <id> --repository-path-name acme-intake --repository 4321
```

It writes **one** server, `leanscope-acme-intake-4321`, that offers the admin, graphql and agents
tools together. Bound to the repository (`https://mcp.leanscope.ai/mcp/4321`), its tools take no
`repositoryId`, and a token for another repository fails instead of reading the wrong one. Its
token lives in `LEANSCOPE_MCP_TOKEN_4321`. The LLM keys stay the shared `LEANSCOPE_*_API_KEY`
variables. Another repository gets its own server next to it: nothing is overwritten.

The names: server `leanscope-<repositoryPathName>-<id>` (at most 64 characters: the setup cuts the
path name, never the id), token `LEANSCOPE_MCP_TOKEN_<id>`, as in LeanScope classic's MCP
installation instructions. So a user who **copied an entry from
LeanScope classic** already has the repository's server: the id identifies it, whatever the name
part says.

- The project names or registers it and it works (`get_credential_permissions` answers): nothing to
  set up. Use it. Not named or registered there: start from scratch (*Already connected?*).
- It fails: `--check --clients <id> --repository <id>` finds that entry and tests it. Its host
  `https://api.leanscope.ai` is fine. `--connect` (or `--repository-path-name` with the same
  `--repository`) replaces the entry; the full name copied from classic also works as
  `--repository-path-name`.

Where it lands, per client (only files that client reads):

| Client | File | Token |
| --- | --- | --- |
| VS Code, Local session | the project's `.vscode/mcp.json` | masked prompt (input `leanscope-token-<id>`); with `--secrets env` `LEANSCOPE_MCP_TOKEN_<id>`, as LeanScope classic writes it |
| VS Code, Copilot session; Copilot CLI | `~/.copilot/mcp-config.json` (user-level: every repository's server is listed there, each with its own variable) | `LEANSCOPE_MCP_TOKEN_<id>` (*Secrets*) |
| Cursor / Codex | the project's `.cursor/mcp.json` / `.codex/config.toml` | `LEANSCOPE_MCP_TOKEN_<id>` |
| Claude Code | not yet: its plugin carries one token (use the fallback setup) | — |

Because Copilot lists every repository's server in every local project, the project has to say
which one it uses. After the setup, the script prints a short `## LeanScope` section: the server, the
repository, the variable name (never a value), and the rule "call `get_credential_permissions`
first; a different repository is a mismatch". **Offer to add it to the project's `AGENTS.md`**.
Show the text, and write it only once the user agrees. Then `--check --clients <id>
--repository <id>` confirms the token reaches that repository.

**Removing a repository's server again** (the user no longer works with it, or it was a test):

```sh
node <kit>/scripts/setup-mcp.mjs --remove-repository <repositoryId> --clients <id> --dry-run
```

Show the user what it would remove, and run it without `--dry-run` only once they agree. It takes
that repository's server out of the client's file (also an entry copied from LeanScope classic),
keeps everything else, and removes the token the kit stored for it: the Keychain or keyring item
and its profile line, or the Windows user variable. Add `--keep-token` when another project's
server for the same repository still uses that token. Never edit the profile yourself for this. If
the project's `AGENTS.md` names that repository under `## LeanScope`, the script says so: offer to
remove or update that section.

## 3. The repository id

Pass the id as `repositoryId` to every `leanscope-graphql` tool:

1. **The user named one** ("repository 12345"): use it.
2. Otherwise the project's `## LeanScope` note in its `AGENTS.md`.
3. Otherwise take it from `get_credential_permissions` on `leanscope-admin` (or the repository's
   server). A personal team-repos access token returns exactly one repository id.

On a repository server, the tools take no `repositoryId` at all: leave it out.
If the token reaches another repository than 1 or 2 name, that is a **wrong repository** (step 1):
report it and stop.

**Never ask the user for it.** If admin rejects the token, the token is the problem, and graphql
can't read any repository with it either: fix the token (step 2). If admin can't be reached for
another reason (channel missing, no network), say so with the cause and carry on with what works.

## 4. Find out what they want

Only now, with an accepted token: ask what the choreo should achieve, for whom, and whether one
exists already. If they have one, find it: with `leanscope-graphql`, list the repository's
choreos with `get_server_instructions` once, then `query_graphql`:
`scenarios(where: { type: { eq: Choreo } }) { _guid title }` (`Choreo` is an enum value, unquoted;
recorded sessions are scenarios too), and let the user pick. Then hand over to the matching skill
above.

## Verify

Before handing over: the server you use belongs to this project (its note, its files or
the user's choice); you asked which client (step 0), unless the project was already connected; admin accepted the token and gave you the
repository id (or the user named it); `search_schema` returns entries; the user knows the state of
each server you checked (and the cause for any that failed); and they know which choreo (scenario
`_guid`) you are working on. No empty or leftover config file is left behind.
