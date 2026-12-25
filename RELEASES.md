# Release notes

## 0.12.0 — 2026-12-25

Needs agent server 0.218.1 and MCP server 0.19.0.

- **A missing platform type is no longer a dead end.** A new repository holds none. Until now the agent
  stopped and you had to ask for them. Now it previews what is missing from LeanScope's public catalog,
  shows you the result, and copies it into your repository once you agree. It never changes what is
  already there, and never creates a type by hand.
- **Default Theme and Default Config** come from the catalog too, when a repository has neither
  (`style-a-choreo`).
- **Voices and portraits by description.** Ask for "a calm woman in her fifties"; the agent looks for the
  closest entry in the catalog, checks that it fits and shows you the choice.
- **New MCP server `leanscope-catalog`** in the setup with one token for all repositories. **What you have to
  do:** Claude Code: update the plugin. Other clients: run the setup again with `--clients <client>`. A
  project with its own repository server (`--connect`) needs nothing, that server already has the tools.
- **Your access token** must read and write all resources, relationships and resource types to copy from
  the catalog, for the preview too. If it doesn't, the agent tells you what is missing.

## 0.11.0 — 2026-12-24

Checked against agent server 0.216 and MCP server 0.17. Choreos written with an older kit keep
running; ask your agent to use `review-a-choreo` on them to see what it would change.

- **New skill `review-a-choreo`.** Reads an existing choreo and reports every pattern the kit no
  longer writes (facets on the step instead of the need, edges without predicate, loops built with
  back links, a form on the last step, …), each with its fix. It changes nothing.
- **New skill `style-a-choreo`.** Themes and Config in one place: derive a theme from the Default
  Theme with only the values you change, a different look for one step, an app's page
  (`uiBaseUrl`), and the start and transition switches.
- **A step's facet and workers go on its need.** When a step has a need, `model-a-choreo` and
  `write-a-worker` attach the form and the worker to the need, so a choice option keeps its own form.
- **Every edge gets a predicate.** Attachments are `REFERENCES`; an edge without predicate to a type
  would count as `IS`. A sub-type points at its parent type with `IS`.
- **Remembered answers, asked again pre-filled** (agent server 0.215.0): `default = {{keptInput}}` on
  the Inventory's slot edge. Without it a kept answer is submitted without asking. `askAgain` and the
  Config's `keepInputs` are gone.
- **`autoTransition = false`** holds only the moves the engine makes by itself, not the move after a
  submit or a pick.
- **New in the authoring guide:** how to write a step's `line`, the loop exit through a step two needs
  revisit, `back` on every question of a task, why one task can't rely on another task's answers,
  the facet keyword `examples`, the MCP Server, Decision Model and Agenda types, the GraphQL read
  limits (no OR, query size), and the write limits (100 entities, 250 KB per write).
- **`run-a-choreo` has a debugging checklist**, and lists only choreos, not recorded sessions.
- `model-a-choreo/reference/deprecated.md` lists every *Don't* with its *Do instead*; the kit's tests
  check its own skills against it.
- Examples use neutral names (`acme-research-1234`) instead of real repositories.
- **Claude Code in VS Code:** the extension runs `/plugin` only on its own. The kit now says so
  wherever it hands out `/plugin configure` or `/plugin install`: open `/plugin` and use its menus.
- **Plugin installed, servers missing** (Claude Code): the quickstart now recognises an empty token
  after a reinstall, which makes Claude Code skip the servers without an error, and sends you to
  *Configure* instead of running the setup again.

## 0.10.2 — 2026-12-21

- **The app brings its Config** (agent server 0.209.0). `model-a-choreo` attaches the Config to the
  app resource, next to its theme; a hub app's choreos attach none and run under the app's.

## 0.10.1 — 2026-12-21

- **The app brings its theme** (agent server 0.208.0). `model-a-choreo` attaches the Theme to the
  app resource and sets the page (`--uiBaseUrl`) on that edge; a hub app's choreos attach none.
  `run-a-choreo` notes that such a choreo run directly opens in the agent server's own UI.
- The app parameter table lists `supportMode` (agent server 0.207.0).

## 0.10.0 — 2026-12-21

- **Epics are linked from the choreo that refines them, never from the need.** `model-a-choreo` now
  teaches the back reference: the task choreo starts with a silent section step whose
  `epicUserBookletRefs` names the need, and the need names no choreo. The agent server 0.205.0 reads
  only this link; a forward `solvedScenarioRef` to another choreo is ignored and reported. Before,
  the kit taught the forward link, which LeanScope does not show anywhere.

## 0.9.5 — 2026-12-18

- **New sentence to start the kit:** *"Use the quickstart skill of the leanscope-agent-kit plugin to
  get me started with LeanScope"*. It names the plugin, too. The old ones still work.
- **The token window asks again.** When LeanScope rejects the token, or it belongs to another
  repository than the project's, the window opens again and says why, up to three times. Before, the
  setup ended with an error.
- **`Bearer` in front of the token no longer matters** in that window: it is removed, as are quotes.
  In VS Code's own dialog (Local sessions), paste only the token.
- **"LeanScope did not accept the token" right after the setup** usually means that the client wasn't
  restarted, not that the token is wrong. Your agent is now told not to call the new server before the
  restart, and to check the stored token at once when this error appears: it then asks for the
  restart, or opens the token window.
- What you have to do: update the plugin, then start a new chat.

## 0.9.4 — 2026-12-18

- **An empty project always starts from scratch.** If nothing in the project folder names a LeanScope
  server, your agent is told to go straight to the setup. It no longer offers to reuse a server left
  over from another project or an earlier run. To use one anyway, say so.
- What you have to do: update the plugin (VS Code doesn't do it on its own, see the README), then
  start a new chat. If your project uses a server from your user settings, add the `## LeanScope`
  section to its `AGENTS.md`; without it, the agent sets up the project again.

## 0.9.3 — 2026-12-18

- **A LeanScope server that happens to run no longer counts as your project's connection.** Copilot
  and plugins load their servers in every project, so the quickstart could start reading another
  repository from an empty folder. Now a server counts only if your project's `AGENTS.md` names it
  under `## LeanScope`, a configuration file in the project folder registers it, or you pick it.
  Otherwise your agent is told to call no LeanScope tool and to ask: set up the project's own
  connection, or use the existing one. All four skills follow this rule.
- What you have to do: update the plugin (VS Code doesn't do it on its own, see the README), then
  start a new chat. In a project that uses a server from your user settings, your agent asks once;
  let it add the `## LeanScope` section to `AGENTS.md`, so that it doesn't ask again.

## 0.9.2 — 2026-12-18

- **The sentence that starts the kit now names the skill:** *"Use the leanscope-quickstart skill to get me
  started with LeanScope"*. With the old one, an agent could go looking through
  LeanScope tools that were already registered. The old sentence still works, but less reliably.
- **The token is checked first.** With LeanScope servers already registered, your agent could skip
  the quickstart, call other LeanScope tools and only then notice that the token was rejected.
  *"I want to use the LeanScope agent kit"* now asks for the quickstart in that case too, and the
  token check comes before any other LeanScope call.
- **A rejected token is entered again in the masked window.** Your agent opens it for you
  (`--connect --clients <client> --repository <id>`). `--check` used to send you to your shell profile to
  replace the value there, where `--connect` had only written a Keychain lookup. In VS Code Local
  sessions, which keep the token themselves, `--check` says where to change it.
- **`--check` notices when only a restart is missing**: if your client still runs with an old token
  and the stored one works, it says so instead of asking for another token.
- What you have to do: update the plugin, then start a new chat. If your project's `AGENTS.md` has a
  `## LeanScope` section, let your agent add the new lines: *"`get_credential_permissions` is the
  first LeanScope call of every session. If the token is rejected, follow `leanscope-quickstart`."*

## 0.9.1 — 2026-12-18

- **One sentence starts the kit:** *"I want to use the LeanScope agent kit"*. The README now opens
  with it, and the quickstart answers to it.
- **LeanScope connectors from your claude.ai account no longer count as the project's connection.**
  Claude Code loads them in every project, so the quickstart could report an empty project as
  connected, to a repository that had nothing to do with it. Now your agent names the connectors it
  sees and offers to set up the kit's own connection. The other skills don't use them
  either, unless you pick one or the project's `## LeanScope` note names it.
- **The setup script has `--help`, and stops at anything it doesn't know.** Before, `--help`, a typo
  or `--clients=cursor` was ignored and the default setup ran. Now it names the problem and changes
  nothing. Write options with a space: `--clients cursor`.
- What you have to do: update the plugin, then start a new chat.

## 0.9.0 — 2026-12-18

- **Setup gives the project its own server, without any flag.** *"Set up LeanScope in this
  project"* now ends with one server bound to the project's repository,
  `leanscope-<repositoryPathName>-<id>`, for Copilot CLI, VS Code (Local and Copilot sessions), Cursor and
  Codex (issue #3). You only enter your LeanScope token (usually a personal teamrepos access token), in a small masked window of your OS; the
  agent never sees it. The kit asks LeanScope which repository the token opens and its path name
  (`repositoryPathName`: group plus name), and stores the token as `LEANSCOPE_MCP_TOKEN_<id>`: in the macOS Keychain (with a line in
  your shell profile that reads it from there), as a Windows user environment variable, or in the
  Linux keyring. VS Code Local sessions keep asking in their own dialog. By hand:
  `npx -y github:leanscope/leanscope-agent-kit --connect --clients <client>`.
- **`--remove-repository <repositoryId> --clients <client>` takes a repository's server away
  again**: every entry bound to that repository in the client's file (also one copied from
  LeanScope classic), its VS Code token input, and the token the kit stored for it (Keychain or
  keyring item and profile line, or the Windows user variable). Everything else stays.
  `--keep-token` keeps the token, `--dry-run` previews it.
- **The Keychain item is named like the variable**, `LEANSCOPE_MCP_TOKEN_<id>` (the manual
  instructions used to say `leanscope-token-<id>`). `--connect` deletes an old `leanscope-token-<id>`
  item and rewrites the profile line to read the new one.
- **The generic setup is the fallback.** One set of servers with one token (`--clients <client>`
  alone) is still there when you ask for it, and it is what Claude Code gets: its plugin carries
  one token, so it has no per-repository servers yet. The quickstart says so.
- **`--name` is now `--repository-path-name`**, to tell the repository's path name apart from other
  names. `--name` still works for this release. Free text such as `"Acme Research / Customer"`
  is turned into its slug.
- **The `## LeanScope` note names the repository's path name**, next to its id.
- **A long path name is cut at a hyphen**, never in the middle of a word, to stay within 64
  characters; the id is never cut.
- **Leftover generic servers.** When the client's file still registers `leanscope-admin`,
  `leanscope-graphql` and `leanscope-agents` from an earlier setup, `--connect` warns: they load next
  to the project's own server. `--remove-generic --clients <client>` removes exactly those three
  (and VS Code inputs nothing else uses), keeps everything else, and honors `--dry-run`. In the
  Copilot user config, which every project shares, remove them only when no other project uses them.
- Needs LeanScope MCP server 0.16.4 or later, which returns `repositoryPathName`. A personal service
  token gets no path name; then the server is named after your project folder.

## 0.8.0 — 2026-12-16

- **The quickstart no longer interrupts ordinary tasks.** It is for setting up and repairing the
  connection only. When the LeanScope tools work, "summarize the personas" goes straight to work,
  without the client question (issue #1).
- **Several LeanScope repositories side by side.** `--name <repository> --repository <id>` sets up one
  server per repository: the admin, graphql and agents tools in one, bound to that repository. It
  is named as in LeanScope classic's MCP installation instructions: `leanscope-<repository>-<id>`
  (the repository's name; at most 64 characters, the name part is cut), token in `LEANSCOPE_MCP_TOKEN_<id>`. An entry
  copied from LeanScope classic is the same server: the setup replaces it instead of adding a
  second one, `--check --repository <id>` finds it, and its host `api.leanscope.ai` counts as
  current. Repositories don't overwrite each other, also not in the user-level Copilot config. The
  setup prints a `## LeanScope` section for the project's `AGENTS.md`. Not yet for Claude Code.
- **A token for the wrong repository is named as such.** `--check` and the skills report a
  repository/token mismatch instead of sending you through the setup again.
- **Windows.** `--check` reads the Windows user environment instead of shell profiles. It gives a
  PowerShell command that stores a token from a masked prompt, never on the command line, and the
  Windows way to restart the client.

## 0.7.0 — 2026-12-04

- **Production.** The kit now connects to `https://mcp.leanscope.ai` instead of the dev host, and
  the README links the production agent API docs. `--check` now also reports servers that are
  registered at another host and tells you to rerun the setup.
  - **To do:** rerun the setup command for your client
    (`npx -y github:leanscope/leanscope-agent-kit --clients <client>`). Claude Code: update the
    plugin (`/plugin update leanscope-agent-kit@leanscope`), then start a new session.
- **The quickstart doesn't redo a working setup.** When the `leanscope-*` tools are already there
  and LeanScope accepts the token, the quickstart only confirms your repository and moves on. It no
  longer asks which client you use, runs `--check` or reruns the setup in every fresh session.

## 0.6.0 — 2026-10-31

- **Google Gemini.** The kit can now send your own Google AI Studio key to the agent server, as
  `LEANSCOPE_GOOGLE_API_KEY` (environment clients) or the new optional "Google Gemini API key" field
  (Claude Code plugin). One key covers Gemini chat models, speech-to-text and Gemini voices.
  `model-a-choreo` attaches a Gemini model your repository already has, or creates the standard
  Gemini models (the same guids in every repository) when there is none. Live voice calls stay on
  OpenAI.
  - **To do:** to use it, set `LEANSCOPE_GOOGLE_API_KEY` and rerun the setup command for your
    client (VS Code *Local* sessions: add `google` to `--keys`). Claude Code asks for it when you
    update the plugin.

## 0.5.1 — 2026-10-30

- **Loops are authored on the need.** `model-a-choreo` now builds a loop with the need's
  `revisitingScenarioStepRefs`: the session asks the need again, with its own form, on the
  revisited step and then continues one step past the need's origin. It no longer builds loops
  with backward `successorRefs` or with `triggeringUserStoryRefs`, which is for forward choices
  only. The references show the two-step chat loop as an example.
- **Human needs get a form and read as needs.** A free-text answer is a human need with a Message
  facet attached (the repository's own, if it has one), and `userNeed` is phrased as the need
  ("Die Person möchte …"), not as an instruction or a button label.

## 0.5.0 — 2026-10-30

- **TypeSafe API key for 🎯 Decision Model steps.** The kit can now send your own TypeSafe key to
  the agent server, as `LEANSCOPE_TYPESAFE_API_KEY` (environment clients) or the new optional
  "TypeSafe API key" field (Claude Code plugin). Leave it empty if your choreos don't use Decision
  Model steps.
  - **To do:** to use it, set `LEANSCOPE_TYPESAFE_API_KEY` and rerun the setup command for your
    client (VS Code *Local* sessions: add `typesafe` to `--keys`). Claude Code asks for it when
    you update the plugin.

## 0.4.2 — 2026-10-30

- **New names: plugin `leanscope-agent-kit`, repository `leanscope/leanscope-agent-kit`.** Install
  with `/plugin marketplace add leanscope/leanscope-agent-kit` and
  `/plugin install leanscope-agent-kit@leanscope`; the setup command is now
  `npx -y github:leanscope/leanscope-agent-kit --clients <client>`. The old repository URL keeps
  working through GitHub's redirect.
  - **To do (Claude Code):** run `npx -y github:leanscope/leanscope-agent-kit --clients claude-code`
    once. It replaces `agent-kit@leanscope` in `.claude/settings.json` with the new id and points
    the marketplace at the new repository. Then run `/plugin uninstall agent-kit@leanscope` if the
    old plugin is still installed.
- **Starter template for Angular:**
  [leanscope-agent-kit-angular-quickstart](https://github.com/LeanScope/leanscope-agent-kit-angular-quickstart)
  is a repository to fork. It comes with the kit enabled and an Angular client for the agent
  server.

## 0.4.1 — 2026-10-26

- **Your token stays out of the chat.** The agent no longer reads your shell profile, not even to
  "check the spelling", and no longer tells you to open it in VS Code: a file open in VS Code's
  editor is attached to the chat, token included. To edit it, `--check` now gives you a Terminal
  command that opens it outside VS Code (`open -e ~/.zshrc` on macOS) and the exact lines to add.
  - **To do:** if your profile was open in VS Code while you chatted with an agent, or an agent
    showed its contents, revoke your LeanScope token and LLM keys and create new ones.
- **The client question is asked once per conversation.** After you answer it, the agent doesn't
  ask again, also not after "check again".
- **VS Code Copilot sessions: start VS Code from a terminal.** Opened from the Dock or Spotlight,
  VS Code doesn't hand your shell profile's variables to Copilot sessions, and LeanScope gets an
  empty token. Reload Window doesn't help either. `--check` now recognises this case (variable in
  the profile, not in the session), tests the token from your profile without printing it, and
  says what to do: quit VS Code (⌘Q), open a new Terminal window, run `code <project>`.

## 0.4.0 — 2026-10-26

- **The quickstart asks which client first.** Before it checks or changes anything, your agent
  asks which client the kit should work with (VS Code Local or Copilot session, Claude Code,
  Copilot CLI, Codex, Cursor) as one choice, with the one it detected suggested. It then sets up
  only that one.
- **No more question about the repository id.** The id comes from your token through
  `leanscope-admin`. If LeanScope rejects the token, the agent now says so for all three servers
  and helps you fix the token, instead of asking for an id that wouldn't work with that token
  anyway. It also no longer starts on your choreo while the token is rejected.
- **New: `--check` diagnoses the connection** without changing anything or printing a secret:
  `npx -y github:leanscope/agent-kit --check --clients <client>`. It shows whether the client's
  file registers the servers, whether the token is set and exported in your shell profile, and
  what LeanScope says to it (accepted with your repository, rejected, unreachable). It ends with
  the next steps as commands, such as `code ~/.zshrc`. The agent runs it for you and hands you one
  command or link instead of a path to go and look at.
- **New: `--clean-root` tidies a workspace-root `.mcp.json`.** It removes only the `leanscope-*`
  servers and inputs and deletes the file once nothing else is in it. The setup now also warns
  about an empty root `.mcp.json`, which an earlier cleanup could leave behind.
  - **To do:** if your project has an empty `.mcp.json` (`{"mcpServers": {}}`), delete it or run
    `npx -y github:leanscope/agent-kit --clean-root`.

## 0.3.2 — 2026-10-25

- **VS Code: the setup matches your session type.** VS Code's *Local* sessions read
  `.vscode/mcp.json` and ask for the token in a masked dialog. *Copilot* sessions (Session Target
  "Copilot") can't ask: VS Code doesn't hand them servers that need an input, so they read
  `~/.copilot/mcp-config.json` and your environment variables, like Copilot CLI. The quickstart now
  finds out which session you're in before it changes anything, sets up only that one
  (`--clients vscode` or `--clients copilot-cli`), and no longer promises the dialog in a Copilot
  session.
  - **To do:** if you use Copilot sessions in VS Code, ask your agent *"Set up LeanScope in this
    project."* again, set `LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN` (and
    `LEANSCOPE_OPENAI_API_KEY`) in your shell profile, quit VS Code, start it from a terminal
    (`code .`) and open a new Copilot session.
- **The setup warns about duplicate or misnamed servers.** After writing, it reads (never changes)
  the workspace-root `.mcp.json`, `.vscode/mcp.json` and the Copilot user config, and warns when
  `leanscope-*` servers would load twice, when one references a variable that isn't in
  `.env.example` (such as a shortened alias), or when a header holds a literal value. It never
  prints a value.
  - **To do:** if you added a root `.mcp.json` with `leanscope-*` servers yourself, remove those
    entries (keep the others).
- **No more root `mcp.json` in the plugin.** 0.3.1 shipped one by mistake, so VS Code could list
  the `leanscope-*` servers twice. Update the plugin as the README describes.
- The quickstart's troubleshooting separates *not configured for this session* from
  *authentication or startup errors*, and says how to reload the servers in each client.

## 0.3.1 — 2026-10-25

- **VS Code: the agent runs the setup again.** 0.3.0 assumed the plugin's own `mcp.json` would
  connect the servers, but a plugin can't ask for a token (the Agent Plugins format has no
  `inputs`), so nothing was connected and the agent told you to start servers that didn't exist.
  The plugin is skills-only again; ask your agent *"Set up LeanScope in this project."* and it
  writes `.vscode/mcp.json`. Then **MCP: List Servers** → start the `leanscope-*` servers → enter
  your token in VS Code's masked dialog.
  - **To do:** update the plugin (VS Code doesn't do it on its own): run
    `git -C ~/.vscode/agent-plugins/github.com/LeanScope/agent-kit pull`, or uninstall and
    reinstall it, then reload the window. An old copy (0.1.x) still talks about
    `LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN` and writes `${env:…}` servers.
- **Prompts say where to get your token** (app.leanscope.ai, avatar top-right), and which keys are
  optional.
- **The plugin is called "leanscope-agent-kit"** in VS Code's plugin list, with a description that
  starts "LeanScope Agent Kit" (VS Code shows the plugin's name, and the format has no title field).
- **The agent no longer interviews you before it's connected.** The quickstart and `model-a-choreo`
  skills now get the servers connected first.

## 0.2.1 — 2026-10-23

- **No clone needed for the setup.** `npx -y github:leanscope/agent-kit --clients <client>` runs
  the setup script in your project. And you don't have to run it yourself: after installing the
  plugin, ask your agent *"Set up LeanScope in this project."* The quickstart skill now runs the
  setup for you instead of handing you a command.
- **Claude Code in VS Code.** The README now says that a plugin installed for Copilot in VS Code
  doesn't reach the Claude Code extension. `--clients claude-code` enables the kit's plugin in the
  project's `.claude/settings.json`, so Claude Code offers to install it on the next start.
- **Updating the VS Code plugin.** VS Code doesn't update installed plugins on its own; the README
  says how. An old 0.1.x plugin brings its own servers, which show up twice or report "Unknown MCP
  channel". The quickstart now recognises that error.
  - **To do:** if you installed the plugin in VS Code before 0.2.0, update it as the README
    describes.
- `--clients vscode` now reminds you that *Copilot CLI* sessions need `--clients copilot-cli`.
- The token is called "personal team-repos access token" everywhere, as in LeanScope itself.
  Claude Code shows the new name when it asks for it.

## 0.2.0 — 2026-10-23

- **Claude Code asks for your token and keys.** The plugin now prompts for them when you install
  or update it, masked, and keeps them in your OS credential store. Environment variables are no
  longer read there.
  - **To do:** update the plugin and enter the token (and the keys you use) when asked, or later
    with `/plugin configure agent-kit@leanscope`.
- **VS Code asks too.** `setup-mcp.mjs --clients vscode` now writes prompts (`inputs`) for the
  token and the OpenAI key instead of `${env:…}`. VS Code asks once and stores them encrypted. Add
  other keys with `--keys openai,anthropic,…`; keep the old behaviour with `--secrets env`.
  - **To do:** rerun `node <path-to-agent-kit>/scripts/setup-mcp.mjs --project . --clients vscode`.
- **Copilot CLI is supported.** `--clients copilot-cli` writes `~/.copilot/mcp-config.json`. That's
  also the setup for the *Copilot CLI* session type in VS Code, which doesn't read
  `.vscode/mcp.json`.
- **No more duplicate servers in VS Code.** VS Code and Copilot CLI now get the plugin's skills
  only; their servers come from `setup-mcp.mjs`. The kit's root `.mcp.json` is gone.
- `--vendors` is now `--clients`. The old name still works in this release.
- The quickstart uses a repository id you name. When `leanscope-admin` can't be reached, it asks
  you for the id once instead of stopping, and it tells you which server failed and why.

## 0.1.1 — 2026-10-23

- **One LeanScope variable.** Setup needs only `LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN`, a repository access
  token. The agent works out the repository from the token, so `LEANSCOPE_REPOSITORY_ID` is gone.
  `LEANSCOPE_MCP_URL` is gone too: the kit always connects to `https://dev.mcp.leanscope.ai`.
  - **To do:** remove both variables from your environment, then rerun
    `scripts/setup-mcp.mjs` for your agent as the README describes (or update the plugin) to pick
    up the new `leanscope-admin` server.
- The Codex and Cursor plugins now carry the same version as the Claude Code plugin.

## 0.1.0

- First release: the `leanscope-quickstart`, `model-a-choreo`, `run-a-choreo` and
  `write-a-worker` skills, MCP setup for Claude Code, Codex, Cursor and VS Code.
