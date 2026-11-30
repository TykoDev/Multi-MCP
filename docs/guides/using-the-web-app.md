# Using the web app

The control plane at the server's address (`http://127.0.0.1:8787/` by default). It uses the same API and live-view
socket as any client; what you see follows your [scopes](managing-access.md#scopes). Its design (tokens, components,
every screen and its data source, accessibility): [UI design](../design/ui-design.md).

**Sign in** with a username and password, or paste an API key (`ttk_…`) into the first field: as soon as the value
starts with `ttk_` the password field folds away. The password is sent exactly as typed, spaces included; anything in
the first field that does not start with `ttk_` is a username and needs the password. After repeated failures the screen
counts down until you may try again. A sign-in lasts `TTK_LOGIN_TTL_S` (7 days) and, with a data directory, survives a
restart or redeploy (`logins.json`); browser sessions do not, so a redeploy starts with none open. A fresh sign-in opens
Sessions when the credential can watch, otherwise Agents when it can run agent tasks, otherwise Resources › Tools.

**Layout.** The dock on the left holds the five sections: **Sessions**, **Resources**, **Agents**, **Users** and
**System**; its logo button widens it to show their names. The bar along the top holds the section's tabs, the screen's
buttons, the command palette (**Ctrl K**, **⌘K** on a Mac, or `/` outside a text field), a dot showing whether the
gateway is online, the theme picker (**Dark**, **Shade**, **Light**, **Dawn**; remembered in this browser) and the
account menu (who you are, how you signed in, your scopes, **Password** to change it where the account allows, and
**Sign out**). On a narrow screen the dock moves to the bottom. An address the app does not know opens Sessions; a tab
left open across a redeploy reloads itself once when the screen it opens is no longer there.

## Sessions, Live View and Workspaces

The Sessions section has three tabs. A strip along the top counts what is stored — sessions, profiles, storage states,
recordings, files, skills, prompts, workspaces, agent tasks, model providers, memory items, surfaces — and the data
directory's size; each count appears only when the server reports it.

- **Sessions** (needs `admin`; without it, Live View opens your `default` session) lists every browser session you can
  reach as a card: viewers, tabs, when it was last used, its browser's memory and, when nobody watches it, when the idle
  timer closes it. **Watch** opens it in Live View; **Close** closes it; **New session** starts one (an optional label
  and browser profile, then **Launch**). Above the cards, three memory meters (the container, the browser sessions, the
  gateway heap, each against its limit) and **Close all sessions**.
- **Live View** streams the selected session; the tab returns to the session you last watched. Type an address and press
  Enter to go there, or use the back button; while you hold control the tab picker switches tabs. **Take control** gives
  you the mouse and keyboard (the button becomes **Release control**): while you hold it, the model's changing tools
  wait with `human-has-control` until you release it. **Toggle inspector** opens a side panel with the session's tools —
  **Screenshot**, **Full page**, **Page state**, **Session info**, **Frames**, **Audit log**, **Go back**, **Close
  session** — and **Record**, which starts a WebM recording; **Stop recording** downloads it (needs ffmpeg and a data
  directory). A model's `browser_request_human` link opens this view directly (`#/view/<session>`). A dropped view keeps
  reconnecting for up to ten minutes, then offers **Reconnect**.
- **Workspaces** lists your coding workspaces (needs `sandbox:execute`); **New workspace** creates one. An open
  workspace has two tabs. **Files & shell** shows its file tree and an editor beside a live shell: click a file to open
  it, or type a path and save to create one; choose **No network** or **Package registries** before opening the shell.
  The tree follows saves, shell commands and files an agent adds. **Surfaces** renders the A2UI surfaces attached to the
  workspace (**Detach from this workspace**, **Delete surface**), offers **Attach here** for surfaces in no workspace,
  and **New surface** opens a builder. In the header, **Diff** shows the changes since the workspace was created,
  **Delete workspace** removes it, and the task icon opens Agents › Tasks narrowed to the tasks that used it.

## Resources

One tree of everything your credential reaches, beside a viewer for what is selected. Eight groups, each with the count
of what was added to it: **Server** (capabilities, templates), **Browser** (each session's state, screenshot, page and
files), **Files** (the share, `<TTK_DATA_DIR>/share`), **Skills**, **Prompts**, **Sandbox** (coding workspaces),
**Agents** (the A2A card, SlopLord, model providers, peers) and **Surfaces**. Each group's tools sit in its **Tools**
branch: a tool opens with its schema, its hints (read-only, mutating, destructive, idempotent, open world) and a form
that runs it (**Run**), or **Arguments as JSON**. A search above the tree matches names, URIs and descriptions; the
**Resources** · **Tools** toggles and one toggle per group narrow it. Calling tools needs `mcp:invoke`; changing files
needs `files:write`.

## Agents

![Agents](../assets/screens/agents.jpg)

Two tabs: **Chat** and **Tasks**. Every route needs `agent:invoke`; an administrator signed in to an account without it
is offered **Grant agent scopes to my account**. For an administrator, **Agent settings** opens System › Agents in a
panel beside the chat.

- **Chat**: choose **Ask agent**, **Run tool** or **Delegate** (an A2A peer). To ask, type a message, choose a target —
  **SlopLord (coding)** or a model provider and model — and **Send to agent**; a tool runs with **Run as task**, a
  delegation goes with **Delegate to peer**. Every send starts a new task, and the chat moves to it
  (`#/agents/chat/<task>`) and follows it until it ends; **Cancel task** stops it and **New task** clears the chat. When
  SlopLord asks to run an approval-gated tool (`sandbox_delete`), the chat shows the question with one button per option
  it offers and **Deny permission** ([SlopLord](coding-sandbox-and-agents.md#sloplord)). Tasks are kept for a day.
- **Tasks** (`#/agents/tasks[/<task>]`): every task with its run log — provider requests, tool calls and results,
  approvals and state changes — and, from a workspace's task icon, only the tasks that used that workspace. **Open in
  chat** returns a task to the Chat tab.

A2UI surfaces live with their workspace (Sessions › Workspaces › **Surfaces**); Resources › Surfaces lists them all.

## Users

Every password account as a card (needs `admin`): its role, open sign-ins, API keys, when it changed and its scopes; a
strip above counts accounts, administrators and sign-ins. **Add user** creates one; an account's card opens its scopes
(**Save scopes**), its API keys (issue with **Create key** and revoke; a new key is shown once), its password and
sign-ins (**Reset password**, **Sign out everywhere**) and its state on the **Overview** tab (**Disable account** or
**Enable account**, **Delete** followed by the username; you cannot disable or delete your own account).

## System

Needs `admin`. Six tabs, each its own route (`#/system`, `#/system/mcp`, `#/system/agents`, `#/system/config`,
`#/system/compose`, `#/system/diagnostics`); **Raw capabilities** sits in the bar:

- **Overview**: uptime, memory, sessions, viewers and tools; every capability on or off, grouped, with what it does and
  while off the setting that turns it on; the network facts (bind, public URL, browser reach, allowed origins).
- **MCP**: **Connect a client** first — the exact endpoint (`/mcp` under `TTK_PUBLIC_URL`, with a copy button), the
  transport (Streamable HTTP, `type: http`; the legacy HTTP+SSE transport is not served), the credential
  (`Authorization: Bearer ttk_<your-key>`, a key holding `mcp:invoke`) and a ready configuration per client (Claude
  Code, VS Code, Cursor and others, curl, stdio), each with the key as a placeholder and **Create an API key** linking
  to Users. Then the tools this credential is served and the ones withheld with why, the event stream, the protocol
  facts, and the live-view origins: the process-wide list and your own credential's overlay, which **Save overlay**
  narrows (`PUT /api/v1/live/origins`; needs a data directory).
- **Agents**: the model providers the agents run on — **Add provider** starts from a preset (OpenAI, Anthropic, Ollama,
  vLLM / llama.cpp, OpenRouter) or a custom one. The editor takes a **Name** (the id is derived from it once and then
  fixed), the endpoint and the key, then **Load models** lists what the provider serves; a new provider at a host no
  saved provider uses is saved first to do so, and removed again if you close the editor without saving. Press a model
  to keep it; each kept model reads **chat** or **embedding** (guessed by name, pressed to switch) and one chat model is
  the **default**. Each provider card has icon buttons to make it the default, edit it and remove it, and marks its
  embedding models; a key typed here is sealed in the database (needs `TTK_DB_KEY_FILE`) and never shown again — every
  agent (the built-in model agent, SlopLord, the peers) with **Edit** for its default model and A2A, A2UI and memory
  switches, **Agent memory** (the embedder new collections use, from any provider's embedding models), A2A and the agent
  runtime.
- **Configuration**: every setting with its running value and where it came from.
- **Compose**: drafts a `.env`, a Compose override and a providers file from presets (loopback dev, LAN with API keys,
  agents + sandbox, model providers) or the running values (**Start from running**), with the diff against the running
  values beside the form; nothing is written on the server — apply by restarting with the values.
- **Diagnostics**: live checks you run to test the configuration, each with its last result, latency and facts — **MCP
  endpoint** (a `ping` and a fresh `tools/list` from the page), **Model provider** (one tiny call to a saved provider's
  chat model, or one embedding from an embedding model), **Browser reach** (whether `browser_navigate` may open a URL
  under `TTK_ALLOWED_DOMAINS`; nothing is requested) and **Coding sandbox** (the service's health). **Run all** runs
  them together; nothing runs until pressed.

## Related

- [UI design](../design/ui-design.md): tokens, components, screens, navigation, accessibility.
- [Managing access](managing-access.md): accounts, API keys and scopes.
- [Coding sandbox and agents](coding-sandbox-and-agents.md).
- [API endpoints](../reference/api-endpoints.md), [Environment variables](../reference/environment-variables.md).
