# UI design

The design of the Multi-MCP web app (the control plane served at `/`) and its three MCP Apps embeds, taken from
`packages/web`. It records what the code does today: tokens, components, screens, navigation, states and accessibility.
How to use the app: [Using the web app](../guides/using-the-web-app.md). The routes it calls:
[API endpoints](../reference/api-endpoints.md). Where it sits in the system:
[Architectural overview](../concepts/architectural-overview.md).

## Stack

| Aspect     | Implementation                                                                                                                                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language   | Vanilla TypeScript, no framework; DOM built with `el()` (`dom.ts`)                                                                                                                                                                                                   |
| Bundling   | `deno bundle` (`deno task build:web`) into `packages/web/dist/`; lazy screens are separate chunks                                                                                                                                                                    |
| Components | Web Awesome 3 custom elements (`@awesome.me/webawesome`), imported one by one in `kit.ts`, `kit_forms.ts`, `kit_more.ts`, `kit_overlay.ts`                                                                                                                           |
| Icons      | An SVG sprite built from `lucide-static` by `scripts/build_icons.ts`; names in `icon_names.ts`                                                                                                                                                                       |
| Styles     | `styles/app.css` (kit theme, tokens, base, shell, shared components, Connect, Sessions, Live View); per-screen sheets under `/assets/screens/` loaded with their chunk (`styles.ts` `SCREEN_SHEETS`)                                                                 |
| Routing    | Hash routes (`app.ts`)                                                                                                                                                                                                                                               |
| Policy     | CSP in `static/index.html`: `default-src 'self'; img-src 'self' blob: data:; media-src 'self' data: blob:; connect-src 'self' ws: wss:; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'` — no inline script or style, no third-party origin |

## Design tokens

Defined in `packages/web/src/styles/tokens.css`. The kit's own tokens are tuned there; the app's are `--ttk-*`; pre-kit
names (`--bg`, `--surface`, `--accent`, …) remain as aliases. Every colour derives from the kit palette, so the four
themes come from one definition.

### Colour (meaning)

| Token             | Dark / Shade value                                                                    | Light / Dawn value      | Used for                          |
| ----------------- | ------------------------------------------------------------------------------------- | ----------------------- | --------------------------------- |
| `--ttk-brand`     | `--wa-color-brand-60`                                                                 | `--wa-color-brand-50`   | Primary actions, selection, focus |
| `--ttk-brand-2`   | `--wa-color-purple-60`                                                                | `--wa-color-purple-50`  | Secondary brand accent            |
| `--ttk-brand-ink` | `--wa-color-brand-70`                                                                 | `--wa-color-brand-40`   | Brand-coloured text               |
| `--ttk-live`      | `--wa-color-success-60`                                                               | `--wa-color-success-50` | Live / connected / human control  |
| `--ttk-locked`    | `--wa-color-warning-60`                                                               | `--wa-color-warning-50` | Takeover lock, warnings           |
| `--ttk-danger`    | `--wa-color-danger-60`                                                                | `--wa-color-danger-50`  | Destructive actions, errors       |
| `--ttk-agent`     | `--wa-color-purple-60`                                                                | `--wa-color-purple-50`  | Agent activity                    |
| `--ttk-info`      | `--wa-color-brand-60`                                                                 | `--wa-color-brand-50`   | Informational tone                |
| `--ttk-gradient`  | blue-50 → indigo-50 → purple-50, 135° (Shade: blue → cyan; Dawn: iris → rose → amber) |                         | Brand marks                       |

### Colour (surfaces)

| Token                                                     | Definition                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| `--ttk-canvas`                                            | `--wa-color-surface-lowered`                                         |
| `--ttk-card`                                              | `--wa-color-surface-raised`                                          |
| `--ttk-card-hover`                                        | raised surface mixed with 4% text colour                             |
| `--ttk-sunken`                                            | lowered surface mixed with 12% black (light schemes: 40% neutral-90) |
| `--ttk-hairline`, `--ttk-hairline-strong`                 | text colour at 9% / 15% (light: 10% / 17%)                           |
| `--ttk-row-hover`, `--ttk-selected`                       | text 5% / brand 15% (light: 4.5% / 11%)                              |
| `--ttk-glass`, `--ttk-glass-strong`, `--ttk-glass-border` | raised surface at 82% / 94% opacity; text 10%                        |
| `--ttk-ambient-1`, `--ttk-ambient-2`                      | blue-50 14% / purple-50 10% background washes (light: 8% / 6%)       |
| `--ttk-swatch-<theme>-{canvas,card,brand}`                | The theme picker's previews, drawn the same in every theme           |

### Typography

| Token / rule                     | Value                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `--wa-font-family-body`, heading | `'Inter', 'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', sans-serif` |
| `--wa-font-family-code`          | `ui-monospace, 'Cascadia Code', 'JetBrains Mono', 'SF Mono', Consolas, monospace`                               |
| `--wa-font-size-scale`           | `1` (the kit's 16 px scale)                                                                                     |
| Body (`base.css`)                | `var(--wa-font-size-s)` (14 px), line-height 1.45                                                               |
| Headings (`base.css`)            | weight 650, letter-spacing −0.01em                                                                              |

No web font is bundled; Inter is used only when installed locally (the CSP admits no font origin).

### Spacing, radii, shadows, motion

| Token                                                | Value                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `--wa-space-scale`                                   | `0.95` (denser than the kit default)                                         |
| `--gap`                                              | `8px` (pre-kit alias)                                                        |
| `--ttk-gutter`                                       | `18px`                                                                       |
| `--ttk-dock`                                         | `56px` (dock width, collapsed)                                               |
| `--ttk-bar`                                          | `52px` (context-bar height)                                                  |
| `--wa-border-radius-scale`                           | `1.15`                                                                       |
| `--ttk-radius-s` / `--ttk-radius` / `--ttk-radius-l` | `7px` / `11px` / `16px`                                                      |
| `--ttk-shadow`                                       | 1 px inset highlight + `0 8px 22px -14px` (light: softer neutral-10 shadows) |
| `--ttk-shadow-pop`                                   | `0 20px 48px -16px` + 1 px ring (menus, dialogs)                             |
| `--ttk-glow`                                         | `0 4px 16px -6px` brand-50 at 60%                                            |
| `--ttk-ease`                                         | `cubic-bezier(0.2, 0.8, 0.2, 1)`                                             |
| `--ttk-spring`                                       | `cubic-bezier(0.34, 1.56, 0.64, 1)`                                          |

### z-index

| Layer                               | Value      | Where                   |
| ----------------------------------- | ---------- | ----------------------- |
| Ambient background / app root       | 0 / 1      | `base.css`              |
| Dock                                | 5          | `shell.css`             |
| Toast stack                         | 1000       | `components.css`        |
| Live View layers                    | 1, 2, 5, 6 | `screens/viewer.css`    |
| Agents side panel (narrow screens)  | 20         | `screens/agents.css`    |
| Files drop veil (Resources › Files) | 3          | `screens/resources.css` |

Kit overlays (dialog, drawer, popover, tooltip) use the top layer and need no z-index.

## Iconography

- One SVG sprite from `lucide-static`, built by `scripts/build_icons.ts`; `icon(name)` (`icons.ts`) emits a `<svg><use>`
  reference, so icons need no inline style or script under the CSP.
- `kit.ts` registers the sprite as the kit's `default` and `system` icon libraries (`#<name>` and `#wa-<name>`), so Web
  Awesome's own glyphs come from the same sprite.
- `.icon` is 16 px, stroke width 2 (`base.css`). Glyphs are decorative unless they carry meaning alone; icon-only
  buttons (`iconButton`) always take an accessible name and a tooltip.
- The brand logo is `/assets/brand/multi-mcp-logo.png` (`ui.ts` `BRAND_LOGO_URL`).

## Layout and breakpoints

The shell (`shell.ts`, `styles/shell.css`) is a grid: a floating **dock** on the left (56 px, widened by its logo button
to show section names; the choice is kept in `ttk.dock`), a **context bar** along the top (52 px) and one scrolling
**main** region. `ShellOptions.flush` lets the Live View fill the frame; `wide` drops the centred column.

| Breakpoint                                                                         | Where                           | Effect                                                                                                                                              |
| ---------------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `max-width: 720px`                                                                 | shell, components, most screens | Main mobile breakpoint: the dock becomes a bottom bar of 36 px items (brand, maker mark, indicator and labels hidden); grids collapse to one column |
| `max-width: 520px` / `560px` / `600px`                                             | agents, system, users           | Phone refinements                                                                                                                                   |
| `max-width: 760px` / `767px` / `900px`                                             | resources                       | Tree and viewer stack                                                                                                                               |
| `max-width: 860px` / `1100px`                                                      | viewer                          | The inspector moves from beside the screencast to an overlay (z-index 6)                                                                            |
| `max-width: 960px`                                                                 | agents                          | The settings panel becomes an overlay (z-index 20)                                                                                                  |
| `max-width: 1000px`                                                                | tools                           | Tool form layout                                                                                                                                    |
| `min-width: 1000px` / `1100px` / `1600px`                                          | system                          | Multi-column System grids                                                                                                                           |
| `@container rx-pane (max-width: 320px)`, `@container rx-viewer (min-width: 860px)` | tools                           | Container queries on the Resources panes                                                                                                            |
| `hover: none`                                                                      | agents, resources, sessions     | Hover-only affordances shown permanently on touch screens                                                                                           |
| `prefers-reduced-motion: reduce`                                                   | `base.css`, `embed.css`         | Animations and transitions cut to 0.001 ms                                                                                                          |

## Component inventory

### Primitives

Web Awesome elements imported by the kit files: `wa-avatar`, `wa-badge`, `wa-callout`, `wa-card`, `wa-details`,
`wa-dialog`, `wa-drawer`, `wa-icon`, `wa-input`, `wa-option`, `wa-popover`, `wa-relative-time`, `wa-select`,
`wa-skeleton`, `wa-spinner`, `wa-split-panel`, `wa-switch`, `wa-tab-group`, `wa-tab`, `wa-tab-panel`, `wa-tag`,
`wa-textarea`, `wa-tooltip`, `wa-tree`, `wa-tree-item`. Buttons are native `<button>` elements styled by the kit's
native styles.

App primitives in `ui.ts`:

| Primitive                                                                    | Purpose                                                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `button(options)`, `iconButton(glyph, label, onClick?, options)`             | Labelled and icon-only buttons; variants neutral, brand, success, warning, danger |
| `busy(node, work)`                                                           | Disables a button and shows a spinner while `work` runs                           |
| `confirmAt(anchor, question, glyph)`, `confirmButton(options, run)`          | Inline confirmation popover before a destructive action                           |
| `toast(message, kind)`                                                       | Transient notice; `error` stays 7 s, `ok` / `info` 3.5 s; dismissable             |
| `tip(node, text)`, `installTooltips()`                                       | Tooltips that also open on keyboard focus                                         |
| `badge`, `tag`, `dot`, `avatar`, `scopeChips`                                | Status and identity marks                                                         |
| `statTile`, `meterRing`, `meterBar`                                          | Counters and gauges (`role="meter"`)                                              |
| `empty(icon, title, hint, action)`, `illustration`, `skeleton`               | Empty and loading states                                                          |
| `panel(title, icon, body, actions)`, `factGroup`                             | Titled sections and key/value groups                                              |
| `segmented`, `menuButton`                                                    | Segmented control; button with a menu                                             |
| `openModal(title, body, wide)`                                               | Dialog                                                                            |
| `jsonView`, `textView`, `diffView`, `media`, `imageOf`                       | Content viewers                                                                   |
| `copyButton`, `downloadData`, `ago`, `when`, `formatBytes`, `formatDuration` | Utilities                                                                         |
| `poll(alive, ms, tick)`                                                      | Polling bound to a node's lifetime                                                |

### Composites

| Composite                                                                         | Module                                            | What it is                                                                                                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell (dock, context bar, page tabs, account popover, theme menu, health dot) | `shell.ts`, `session_tabs.ts`, `agent_tabs.ts`    | Frame of every signed-in screen                                                                                                                 |
| Command palette                                                                   | `palette.ts`                                      | Ctrl K / ⌘K (or `/` outside a text field): fuzzy search over sections, themes and what the current screen registers; never runs a mutating tool |
| Screencast canvas                                                                 | `canvas.ts`                                       | Live View frame with pointer and keyboard forwarding                                                                                            |
| Inspector                                                                         | `inspector.ts`                                    | Live View side panel: session tools, event stream                                                                                               |
| Schema form                                                                       | `schema_form.ts`                                  | A form generated from a tool's JSON Schema                                                                                                      |
| File tree                                                                         | `workspace_tree.ts`                               | Keyboard-navigable tree for a workspace                                                                                                         |
| A2UI renderer                                                                     | `a2ui.ts`                                         | Renders agent-published surfaces; picks text colour by contrast (`textOn`)                                                                      |
| Surface builder                                                                   | `surface_builder.ts`, `surface_templates.ts`      | Template, style and action editor for a new A2UI surface                                                                                        |
| Task composer, chat, run log                                                      | `task_composer.ts`, `agent_chat.ts`, `run_log.ts` | Agent request entry, conversation, task history                                                                                                 |
| Config composer                                                                   | `config_composer.ts`                              | Drafts a `.env` and Compose override from presets (System › Compose)                                                                            |
| Password dialog                                                                   | `password_dialog.ts`                              | Change your own password                                                                                                                        |
| Overview tiles                                                                    | `overview_tiles.ts`                               | The "Stored data" strip                                                                                                                         |

### Pages

The route-level screens are listed below with their data sources.

## Screens

Twelve route-level screens, plus two legacy redirects and three MCP Apps embeds. Paths are relative to the gateway;
every `/api/v1/*` call is documented in [API endpoints](../reference/api-endpoints.md).

| Screen                 | Route                                   | Module                                               | Data source                                                                                                                                         | Needs                               |
| ---------------------- | --------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Connect                | `#/connect`                             | `connect_view.ts`                                    | `POST /api/v1/auth/login`; then `POST /api/v1/live/ticket`, `GET /api/v1/agent/tasks` to choose home                                                | —                                   |
| Sessions               | `#/sessions`                            | `sessions_view.ts`                                   | `GET/POST /api/v1/sessions`, `DELETE /api/v1/sessions/:id`, `GET /api/v1/overview`, `GET /api/v1/system/usage`                                      | `admin` to list (else a notice)     |
| Live View              | `#/view/:sessionId`                     | `viewer_view.ts`, `inspector.ts`, `canvas.ts`        | `POST /api/v1/live/ticket`, WebSocket `/live/:session/ws`; inspector tools over `POST /mcp`; recordings from `/api/v1/sessions/:id/files/:file`     | `live:view`, `mcp:invoke` for tools |
| Workspaces             | `#/workspaces[/:id[/surfaces]]`         | `workspaces_view.ts`, `workspace_surfaces.ts`        | Sandbox tools over `/mcp`; `/api/v1/sandbox/sessions` (shell, input, events); `/api/v1/a2ui/surfaces`; `GET /api/v1/agent/tasks?workspace=`         | `sandbox:execute`                   |
| Resources              | `#/resources[/:uri \| /:group[/:rest]]` | `resources_view.ts` and `resources_*.ts`             | MCP `resources/list`, `resources/read`, `tools/list`, `tools/call` over `/mcp`; `/api/v1/share*`; `/api/v1/overview`                                | per group                           |
| Agents › Chat          | `#/agents[/chat/:task]`                 | `agent_view.ts`, `agent_chat.ts`, `task_composer.ts` | `POST /api/v1/agent/tasks`, `/api/v1/agent/tasks/:id/events` (stream), `/cancel`, `/permission`; `GET /api/v1/agent/providers`; `/a2a` for messages | `agent:invoke`                      |
| Agents › Tasks         | `#/agents/tasks[/:task]`                | `tasks_view.ts`, `run_log.ts`                        | `GET /api/v1/agent/tasks`, `/api/v1/agent/tasks/:id`, `/log`, `/cancel`                                                                             | `agent:invoke`                      |
| Users                  | `#/users`                               | `users_view.ts`                                      | `/api/v1/users`, `/users/:name`, `/keys`, `/password`, `/sessions`                                                                                  | `admin`                             |
| System › Overview      | `#/system`                              | `system_view.ts`, `system_facts.ts`                  | `GET /api/v1/system/diagnostics`; capabilities                                                                                                      | `admin`                             |
| System › MCP           | `#/system/mcp`                          | `system_view.ts`, `system_connect.ts`                | Diagnostics (the public URL for **Connect a client**); `GET/PUT /api/v1/live/origins`                                                               | `admin`                             |
| System › Agents        | `#/system/agents`                       | `system_agents.ts`                                   | `/api/v1/system/model-providers` (and `/models`), `/api/v1/system/agents`, `/api/v1/system/memory`, the A2A card, `/api/v1/a2ui/actions`            | `admin`                             |
| System › Configuration | `#/system/config`                       | `system_view.ts`, `config_catalog.ts`                | Diagnostics (running values and their sources)                                                                                                      | `admin`                             |
| System › Compose       | `#/system/compose`                      | `system_compose.ts`, `config_composer.ts`            | None (the diagnostics seed the form; the generators are pure)                                                                                       | `admin`                             |
| System › Diagnostics   | `#/system/diagnostics`                  | `system_diagnostics.ts`                              | `POST /mcp` (`ping`, `tools/list`), `POST /api/v1/system/diagnostics/checks`, `GET /api/v1/system/model-providers`                                  | `admin`                             |

Redirects: `#/library[/:tab]` → `#/resources/:tab` (default `files`); `#/tools[/:name]` → `#/resources/tools[/:name]`.
Any other address opens `#/sessions`; a signed-out visitor goes to `#/connect`.

MCP Apps embeds (rendered inside an MCP client, not the control plane; `embed_*.ts`, `styles/embed.css`):

| Resource                     | Module              | Shows                      |
| ---------------------------- | ------------------- | -------------------------- |
| `ui://tykotech/live-view`    | `embed_live.ts`     | A session's screencast     |
| `ui://tykotech/a2ui-surface` | `embed_a2ui.ts`     | An A2UI surface, read-only |
| `ui://tykotech/terminal`     | `embed_terminal.ts` | A workspace shell          |

The tools that open them are in [MCP reference](../reference/mcp.md).

## Sitemap

```mermaid
flowchart TD
  C["#/connect"] --> S
  subgraph Sessions
    S["#/sessions"] --- V["#/view/:id"] --- W["#/workspaces[/:id[/surfaces]]"]
  end
  R["#/resources[/…]"]
  subgraph Agents
    AC["#/agents[/chat/:task]"] --- AT["#/agents/tasks[/:task]"]
  end
  U["#/users"]
  subgraph System
    SO["#/system"] --- SM["#/system/mcp"] --- SA["#/system/agents"] --- SC["#/system/config"]
    SC --- SP["#/system/compose"] --- SD["#/system/diagnostics"]
  end
  L["#/library[/:tab]"] -. redirect .-> R
  T["#/tools[/:name]"] -. redirect .-> R
```

## Navigation

- **Dock** (`nav aria-label="Primary"`): five sections in order — Sessions, Resources, Agents, Users, System. The
  current item is `aria-current="page"`; a count badge is folded into the accessible name (`Sessions (3)`). The logo
  toggles the dock's labels (`aria-expanded`, "Expand menu" / "Collapse menu").
- **Page tabs** at the left of the context bar are links, not a tablist, because each view is a route: Sessions has
  Sessions / Live View / Workspaces (`Sessions views`; Live View returns to the session last watched, Workspaces to the
  workspace last open); Agents has Chat / Tasks; System has Overview / MCP / Agents / Configuration / Compose /
  Diagnostics (`System views`).
- **Context bar tools**: command palette (Ctrl K / ⌘K), gateway health dot (polls public `/healthz`), theme picker,
  account popover (identity, how you signed in, scopes, **Password** when the account can change it, **Sign out**).
- The page title is the highlighted dock item; the bar keeps it as a visually hidden heading.

## Guards and redirects

| Condition                                        | Result                                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Not signed in, any route but `#/connect`         | `#/connect`                                                                                                          |
| Fresh sign-in                                    | `#/sessions` if a live ticket can be minted; else `#/agents` if agent tasks can be listed; else `#/resources/tools`  |
| Unknown route                                    | `location.replace('#/sessions')`                                                                                     |
| `#/sessions` without `admin`                     | Notice "This credential cannot list sessions. Live View opens the default session."                                  |
| Agents without `agent:invoke`                    | "Agents need the agent:invoke scope"; an administrator on an account is offered **Grant agent scopes to my account** |
| Tasks without `agent:invoke`                     | Empty state "Needs agent:invoke"                                                                                     |
| Resources tools without `mcp:invoke`             | "Tools unavailable … calling tools needs the mcp:invoke scope."                                                      |
| A lazy chunk missing after a redeploy            | The tab reloads itself once                                                                                          |
| The server ends the sign-in (401 on any request) | Signed out; back to `#/connect`                                                                                      |

Scopes are explained in [Security model](../concepts/security-model.md); the UI hides what a credential cannot use but
the server enforces every check.

## User flows

1. **Sign in.** Type a username and password, or paste a `ttk_` key (the password field folds away). Enter in the
   identity field moves to the password unless the value is a key. Success lands on the first screen the credential can
   use.
2. **Watch and drive a browser.** Sessions › **Watch** (or a `browser_request_human` link `#/view/<session>`) → Live
   View streams the screencast → **Take control** (button becomes **Release control**) → type an address, click, type →
   release so the model's tools can act again.
3. **Record.** Live View › Toggle inspector › **Record** → **Stop recording** downloads the WebM.
4. **Code in a workspace.** Sessions › Workspaces › **New workspace** → choose **No network** or **Package registries**
   → shell and editor → **Diff** → **Delete workspace**.
5. **Ask an agent.** Agents › Chat → choose **Ask agent**, **Run tool** or **Delegate** → pick a target → **Send to
   agent** / **Run as task** / **Delegate to peer** → the chat follows the task; approve a permission or **Deny
   permission**; **Cancel task**; **New task**.
6. **Run a tool by hand.** Resources › a group's **Tools** branch → the schema form → **Run**.
7. **Administer.** Users › **Add user** → scopes, keys (shown once), password reset, **Sign out everywhere**. System ›
   Agents › **Add provider** from a preset → **Name**, endpoint and key → **Load models** (a new provider at a new host
   is saved first, and removed if the editor is closed unsaved) → press the models to keep, switch a model's **chat** /
   **embedding** role, mark the **default** → **Add provider** to save. System › MCP › **Connect a client** → copy the
   endpoint and a client's configuration; System › **Diagnostics** → **Run all**.

## Interaction states

| State         | Treatment                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Loading       | `skeleton(rows)` placeholders; `busy()` disables the pressed button and shows a spinner                                                  |
| Empty         | `empty(icon, title, hint, action)` with an illustration and, where useful, the next action                                               |
| Error         | Inline `wa-callout variant="danger"` (`role="alert"` on Connect) or a 7 s error toast                                                    |
| Success       | 3.5 s `ok` toast                                                                                                                         |
| Destructive   | `confirmAt` popover anchored to the button before the request is sent                                                                    |
| Hover / focus | `--ttk-row-hover`, `--ttk-card-hover`; `:focus-visible` 2 px `--wa-color-focus` outline, 2 px offset                                     |
| Selected      | `--ttk-selected`; `aria-current`, `aria-selected`, `aria-checked` as appropriate                                                         |
| Locked        | `--ttk-locked` tone while a human holds the takeover lock; the inspector explains that tool mutations are refused                        |
| Reconnecting  | Live View retries with backoff 750 ms doubling to 15 s for up to ten minutes (`reconnect.ts`), then offers **Reconnect** / **Try again** |
| Throttled     | Connect counts down "Too many failed sign-ins. Try again in N s." from the 429's `Retry-After`                                           |

## Form validation

| Form        | Rules                                                                                                                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connect     | Empty identity: "Enter a username and password, or an API key." / "Enter the username."; username without password: "Enter the password."; a bare username is never sent as a key; the password is sent exactly as typed; 401: "That credential was rejected." |
| Schema form | Built from the tool's JSON Schema: required fields marked, types and enums mapped to controls; **Arguments as JSON** for raw input                                                                                                                             |
| Server-side | Every form also relies on the server's validation: refusals come back as problem documents or tool errors and are shown as toasts or callouts                                                                                                                  |

Client-side validation is a convenience only; it is never the security boundary.

## Theming

Four themes on the kit's two schemes, chosen in the context bar's theme menu (`role="menu"`, items `menuitemradio`) or
the palette, stored in `localStorage` `ttk.theme` (`theme.ts`):

| Theme | Scheme     | Hint (from `theme.ts`)                          | How                                                                                                         |
| ----- | ---------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Dark  | `wa-dark`  | Deep ink; the screencast stands out most        | Default                                                                                                     |
| Shade | `wa-dark`  | Dimmed slate; softer contrast for long sessions | `:root[data-theme='shade']` restates the eleven neutral steps (`#eef0f4` … `#232831`); blue → cyan gradient |
| Light | `wa-light` | Crisp white on cool grey                        | Kit light scheme with `.wa-light` overrides                                                                 |
| Dawn  | `wa-light` | Warm paper and rose accents                     | `:root[data-theme='dawn']` restates warm neutrals and the brand scale; iris → rose → amber gradient         |

`apply()` toggles `wa-dark` / `wa-light` on `<html>`, sets `data-theme` and the `color-scheme` meta. The control plane
does not follow the operating system's `prefers-color-scheme`: with nothing stored it starts Dark (`index.html` ships
`class="wa-dark" data-theme="dark"`). Only the MCP Apps embeds follow the OS preference (`embed.css`,
`:root:not([data-theme])`).

## Accessibility

### Measures in the code

- Semantic landmarks: `nav aria-label="Primary"`, one hidden page heading per screen, a `<main>` element; `#app` is
  `aria-live="polite"`.
- Every icon-only control has an accessible name and a tooltip; tooltips also open on keyboard focus
  (`tooltip_focus_test.ts`).
- ARIA where the markup is custom: `role="tree"`/`treeitem` with `aria-selected` and roving focus in the file tree
  (`workspace_tree_test.ts`); `role="meter"` for gauges; `role="menu"`/`menuitemradio` with `aria-checked` for themes;
  `role="log"` for event streams; `role="status"`/`aria-live="polite"` for toasts and progress; `role="alert"` for
  sign-in errors; `alertdialog` for confirmations.
- Keyboard: palette on Ctrl K / ⌘K or `/` (`aria-keyshortcuts`); Enter moves from identity to password; page tabs are
  links with `aria-current="page"`; the screencast canvas is focusable (`tabindex="0"`,
  `aria-label="Remote browser view"`) and forwards keys with modifiers.
- Visible focus: `:focus-visible` outline on every element (`base.css`).
- Reduced motion honoured (`prefers-reduced-motion`).
- Form labels: Connect's fields have `<label>`s (visually hidden); schema-form controls are named (`named()`).
- A2UI surfaces pick black or white text by WCAG contrast; a test asserts every template colour reaches 4.5:1
  (`a2ui_test.ts`).

### Gaps

- **The screencast is a picture.** The remote page's content reaches assistive technology only as an image labelled
  "Remote browser view"; there is no text alternative of the page in the Live View.
- **No automated accessibility audit.** No axe or equivalent run; colour contrast of the four themes is not measured by
  any test (only A2UI template colours are).
- **No skip link** past the dock and context bar.
- **No localization.** `<html lang="en">` is fixed; no i18n layer, locale or `Intl` formatting; all strings are English
  and inline in each view.
- **Theme ignores OS preference** (see Theming), so a user who set a light or high-contrast preference starts in Dark.
- **Touch targets on phones**: the bottom dock's items are 36 px, under the 44 px commonly recommended.
- Not verified here: screen-reader behaviour of the Web Awesome components in each browser, and focus return after every
  dialog closes.

## Related

- [Using the web app](../guides/using-the-web-app.md)
- [API endpoints](../reference/api-endpoints.md), [MCP reference](../reference/mcp.md),
  [Data model](../reference/data-model.md), [Environment variables](../reference/environment-variables.md)
- [Functionality and capabilities](../concepts/functionality-and-capabilities.md),
  [Security model](../concepts/security-model.md)
- Screens: ![Live View](../assets/screens/live-view.jpg) ![Agents](../assets/screens/agents.jpg)
