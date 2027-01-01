---
title: "HTTP and browser"
order: 3
---

[src/serve.rs](https://github.com/omar-os/omar/blob/main/src/serve.rs) implements `Serve`: it accepts programs, compiles them, supervises runs on worker threads, and keeps run records. It outlives individual runs. Each run also has a diagram server, implemented in [src/diagram.rs](https://github.com/omar-os/omar/blob/main/src/diagram.rs). Blocking handlers in `serve.rs` dispatch requests from TCP listeners and the Unix socket relay.

## Route families

| Route                                                 | Purpose                                            |
| ----------------------------------------------------- | -------------------------------------------------- |
| `GET /health`                                         | Runtime health and protocol information            |
| `POST /v1/runs`, `GET /v1/runs`, `GET /v1/runs/{id}` | Admit, list or inspect runs |
| `POST /v1/runs/{id}/pause`, `/resume`, `/stop`, `/hard-stop` | Control execution. Hard stop interrupts the current tag. |
| `GET /v1/runs/{id}/program`, `/snapshot`, `/timeline`, `/checkpoints` | Inspect source, execution and recovery points |
| `GET /v1/traces`                                     | List current runs and older runs with recorded traces |
| `GET /v1/runs/{id}/trace/{cursor}`                   | Page through recorded events from a byte offset, starting at `0` |
| `GET /v1/runs/{id}/trace/invocations/{segment}/{task}` | Read invocation evidence                           |
| `POST /v1/runs/{id}/rollback`, `/mutate`              | Restore or change a run                            |
| `/v1/chat`, `/v1/chats` | Messages and conversation lifecycle |
| `POST /v1/chat/attachments`, `GET /v1/chat/attachments/{name}` | Upload or retrieve an operator attachment |
| `GET /v1/chat/files`, `GET /v1/chat/files/{id}` | List assistant reply files or read a copy |
| `GET /v1/workspaces/{id}/raw?path=…` | Read a file from the current worktree or add `&snapshot=…` for a saved version |
| `GET /v1/workflow`, `POST /v1/workflow`                | Read or update the chat's workflow state            |
| `/v1/workspaces`                                      | Saved workflow drafts and properties               |
| `POST /v1/programs/check`, `/v1/properties/check`     | Compile or check properties without starting a run |

Run admission accepts `retry_seconds` and defaults to 300. Mission Control sends this field from the deploy dialog. See [the request struct](https://github.com/omar-os/omar/blob/main/src/serve.rs) and [the deploy dialog](https://github.com/omar-os/omar/blob/main/web/app/deploy-confirmation.tsx). Run diagram traffic is relayed through `/v1/runs/{id}/diagram`. Agent terminals use WebSocket routes under `/v1/agents/{name}/terminal`.

## Chat agents and terminals

- The [Agents panel](https://github.com/omar-os/omar/blob/main/web/app/agents-panel.tsx) reads `GET /v1/agents`. The [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) joins the chat’s live worker sessions with task, project and parent records. Workflow agents are outside this list.
- [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) opens a nested [agent chat](https://github.com/omar-os/omar/blob/main/web/app/agent-chat.tsx) or terminal. The [activity API](https://github.com/omar-os/omar/blob/main/src/agent_stream.rs) uses `/v1/agents/{name}` for a worker and `/v1/agent` for the OMAR agent. Under either prefix, `GET /events?before=N&limit=M` pages through history and `GET /events/stream?after=N` streams later records over SSE.
- The runner accepts `POST /message` with `text`, `POST /interrupt` to stop a turn and `POST /approval` with an `id` and a `decision` of `allow` or `deny`. Messages join the current turn when supported or queue for the next turn.
- [Prompt notices](https://github.com/omar-os/omar/blob/main/web/app/blocked-prompts.tsx) use `GET /v1/agents/blocked` for the OMAR agent and its workers. `POST /v1/agents/blocked/dismiss` takes an `agent` name or `null` for the OMAR agent. Dismissal clears the shared mark without answering the terminal prompt. [Browser tests](https://github.com/omar-os/omar/blob/main/web/tests/e2e/blocked-prompt.spec.ts) check that long terminal lines fit the notice and its buttons stay visible on desktop and phone screens.
- The [terminal client](https://github.com/omar-os/omar/blob/main/web/app/agent-terminal.tsx) handles xterm.js selections and OSC 52 clipboard requests forwarded by tmux. [Clipboard helpers](https://github.com/omar-os/omar/blob/main/web/app/lib/terminal-clipboard.ts) decode the payload and attempt a browser copy.
- In both read-only modes, `watch_terminal` polls the [tmux screen](https://github.com/omar-os/omar/blob/main/src/terminal.rs) every 250 ms without attaching. The WebSocket sends changes in size as JSON and [redacted](https://github.com/omar-os/omar/blob/main/src/redact.rs) screen frames as binary data. It ignores keystrokes and resize requests. The browser scales the display locally.
- The [backend menu](https://github.com/omar-os/omar/blob/main/web/app/backend-menu.tsx) reads cached connection and version information from `GET /v1/agent/backends`. `POST /v1/agent/backend` restarts the OMAR agent with the requested backend.

## Reply files and artifacts

- `POST /v1/agent/reply` copies each file from [`omar_reply`](mcp.md#assistant-and-worker-coordination) into the chat’s state directory at send time. The optional `ChatMessage.files` array carries each copy’s `id`, `name`, and `size` in bytes. [Artifact reads](https://github.com/omar-os/omar/blob/main/src/artifacts.rs) use the same path checks as previews and only serve the current chat’s workspaces.
- Both routes limit files to 50 MiB. [`write_file`](https://github.com/omar-os/omar/blob/main/src/serve.rs) redacts registered secrets and allows inline display only for PDFs and selected image and text formats. The [browser client](https://github.com/omar-os/omar/blob/main/web/app/lib/runtime-client.ts) sets `download=1` to force a download.
- [`placeFiles`](https://github.com/omar-os/omar/blob/main/web/app/lib/files.ts) matches Markdown links and images such as `[plan](file:plan.pdf)` and `![Chart](file:chart.png)` by attachment name. It appends unplaced files and replaces unattached images with alt text, so the browser never fetches remote images. [MessageLink](https://github.com/omar-os/omar/blob/main/web/app/chat-message.tsx) opens web links in a new tab and keeps chat links and footnotes in the current tab.
- The [transcript](https://github.com/omar-os/omar/blob/main/web/app/chat-message.tsx) uses [ChatImage](https://github.com/omar-os/omar/blob/main/web/app/chat-image.tsx) for inline PNG, JPEG, GIF and WebP previews. Reply images and operator images share an enlargement dialog with a download link. Other reply files, including SVGs, and failed previews use [FileWidget](https://github.com/omar-os/omar/blob/main/web/app/file-widget.tsx). See the [browser tests](https://github.com/omar-os/omar/blob/main/web/tests/e2e/chat-images.spec.ts).

## Listener and authentication boundaries

[Session startup](https://github.com/omar-os/omar/blob/main/src/sessions.rs) parses `omar up --url` as a scheme, host and optional port. Plain HTTP binds only to loopback. An HTTP URL sets the session address in place of `--port`. An HTTPS URL adds a TLS listener that forwards decrypted connections to an internal loopback listener. A non-loopback bind requires an operator password.

The [TLS listener](https://github.com/omar-os/omar/blob/main/src/tls.rs) uses Let’s Encrypt for domains. ACME validation must reach the listener on public port 443. For an IP address or `localhost`, the daemon generates a self-signed certificate and reuses it across restarts.

`omar up --http-socket` adds a [Unix listener](https://github.com/omar-os/omar/blob/main/src/http_socket.rs) for a local HTTPS proxy that forwards the browser’s `Host`. It requires a password, checks every ancestor directory and binds a mode `0660` socket with an optional `--http-socket-group`. This is separate from the [daemon control socket](sessions-and-cli.md#daemon-ownership).

With a password, HTTPS or the Unix listener, the full API requires a browser cookie or local bearer token. Static assets and `/health` remain public. [Physical actions](runtime.md#delivery-paths) accept events through `POST /v1/runs/{id}/actions/{port}` or `POST /hooks/{key}`. The latter checks its own token. When sign-in is required, `GET /auth/me` returns the login name even on a 401. The browser and [`omar up`](https://github.com/omar-os/omar/blob/main/src/sessions.rs) show the account name for the daemon’s effective UID. `root` works only for that account or if lookup fails.

`POST /auth/login` checks `user` and the OMAR vault password, unlocks the vault and issues a cookie. `POST /auth/logout` or a daemon restart ends the session. OMAR agent callbacks such as `/v1/agent/reply` use the conversation token in the request body. [HTTP dispatch](https://github.com/omar-os/omar/blob/main/src/serve.rs), [Login state](https://github.com/omar-os/omar/blob/main/src/login.rs), [Browser gate](https://github.com/omar-os/omar/blob/main/web/app/gate.tsx)

Both read-only modes report `access: "view"` on `GET /health`. The [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) permits `GET /v1/workflow` but blocks writes, workspaces, memory, the approved workflow catalog, run panel credentials and admin routes.

- The public view listener ignores the `OMAR-View` header and excludes usage, secrets and [credential details for chat and workflows](backends-and-tests.md#backend-credentials).
- On any full-access listener, `Authorization: OMAR-View <serve.token>` requests read-only access with the session’s local token. An invalid token returns 401 even with a valid cookie or bearer token. Health adds `credentialed: true`. [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) then shows Backends, Usage and Secrets with editing disabled. This mode allows `GET /v1/usage` and `GET /v1/secrets` (metadata only) and blocks backend sign-in terminals.

## Read-only admin API

[Admin routes](https://github.com/omar-os/omar/blob/main/src/serve_admin.rs) return `api: 1` and always require a local token or signed-in session, even on a passwordless daemon.

- `GET /v1/admin/status` reports the build, uptime, vault and policy status, running and paused workflows, and live agent count.
- `GET /v1/admin/chats` lists active and archived chats. `GET /v1/admin/chats/{id}` includes messages. Both require loopback HTTP or the Unix socket.
- `GET /v1/admin/usage` and Mission Control’s `GET /v1/usage` share a [ledger](backends-and-tests.md#usage-accounting) query. Token and cost totals default to `group_by=credential,conversation,run,day`. Other groups are `backend`, `model` and `agent`. The [browser](https://github.com/omar-os/omar/blob/main/web/app/lib/usage.ts) combines `agent` rows for the assistant and workers with separate `run` rows for workflows. Agent chat and terminal windows show the agent’s own totals.
- `GET /v1/admin/activity` derives [activity metrics](https://github.com/omar-os/omar/blob/main/src/activity.rs) from stored chats, runs, deployments, usage and credential choices. It returns aggregates such as proposal outcomes and median run time by `day` (default) or `week` via `group_by`. New messages carry `ChatMessage.at` in milliseconds.

Usage and activity accept `since` as Unix seconds or `YYYY-MM-DD`.

## Build upgrades

`POST /v1/upgrade` starts a [detached upgrade](sessions-and-cli.md#build-upgrades) from a managed session. The JSON field `target` accepts `latest` (the default), a release version, or `dev`. The server returns `202` on startup or `409` if another upgrade is in progress. [Route handlers](https://github.com/omar-os/omar/blob/main/src/serve.rs)

`GET /v1/upgrade` reports the current version and build, any reason the server cannot start an upgrade, and the latest upgrade status. The [Settings dialog](https://github.com/omar-os/omar/blob/main/web/app/upgrade-dialog.tsx) uses the [upgrade client](https://github.com/omar-os/omar/blob/main/web/app/lib/upgrade-client.ts) to poll across the restart and reloads after success.

## Secrets API

- `GET /v1/secrets` lists vault status, entry names, display hints, change times, and references found in saved workflow source.
- `POST /v1/secrets`, `/v1/secrets/remove` write or remove a workflow secret or webhook token. The [browser](https://github.com/omar-os/omar/blob/main/web/app/lib/secrets-client.ts) generates tokens locally and uses the address and hook paths from `GET /v1/secrets` to build delivery URLs.
- `POST /v1/secrets/password` sets the first operator password and signs the operator in.
- `POST /v1/secrets/backend`, `/v1/secrets/backend/remove` write or remove a backend API key. See [credential selection](backends-and-tests.md#backend-credentials).

Secret values are write-only. The browser uses the same routes under `/chats/{id}`, which reach the daemon's shared vault holder. [Route handlers](https://github.com/omar-os/omar/blob/main/src/vault/web.rs), [Browser client](https://github.com/omar-os/omar/blob/main/web/app/lib/secrets-client.ts), [Secrets page](https://github.com/omar-os/omar/blob/main/web/app/secrets-page.tsx)

## Messaging and workflow review

Slack Socket Mode and Discord Gateway events are normalized for the shared messaging gateway. The gateway checks sender and conversation access, deduplicates events, and calls the runtime HTTP client, which polls for assistant replies and monitors runs until they leave an active status. See [slack.rs](https://github.com/omar-os/omar/blob/main/src/messaging/slack.rs), [discord.rs](https://github.com/omar-os/omar/blob/main/src/messaging/discord.rs), [the shared gateway](https://github.com/omar-os/omar/blob/main/src/messaging/mod.rs), and [the runtime client](https://github.com/omar-os/omar/blob/main/src/messaging/runtime.rs).

The [Discord attachment handler](https://github.com/omar-os/omar/blob/main/src/messaging/discord/attachments.rs) downloads up to 10 files totaling at most 25 MiB per message from Discord’s CDN. It saves them under `messaging/attachments/<uuid>/` and appends a JSON list of original filenames and absolute local paths to the assistant prompt. If preparation fails, the gateway sends nothing to the assistant.

Discord uses `allowedUsers` for DM access. Server access requires the configured guild and either an approved parent text channel or a matching `discordServer.allowedRoles` role. With `allowAllMembers` enabled, human members can use approved channels. With the default `false`, members must match a configured role or, if the role list is empty, appear in `allowedUsers`. The router verifies channel metadata and re-fetches membership when access depends on a role. The runtime client scopes chats by user in DMs and by thread on the server. [Messaging config](https://github.com/omar-os/omar/blob/main/src/messaging/config.rs), [Discord server routing](https://github.com/omar-os/omar/blob/main/src/messaging/discord/server.rs)

| Route | Purpose |
| --- | --- |
| `POST /v1/chats/messaging` | Find or create a chat for a messaging identity |
| `POST /v1/chat/approve` | Consume a proposal by sequence in its chat and submit it through run admission |
| `GET /v1/workflows` | List approved workflow requests saved in chat history |

The connector scopes chat and approval requests with the `/chats/{id}` prefix. Both connectors present proposed designs for review and bind approval to the requester. The server checks that the proposal is current and can be consumed only once. Run admission saves requests that match a submitted design to the catalog. Saved workflow requests from Slack or a Discord server thread are submitted in the requesting conversation's runtime chat. See [proposal handling](https://github.com/omar-os/omar/blob/main/src/messaging/proposal.rs), [route handlers](https://github.com/omar-os/omar/blob/main/src/serve.rs), and [chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs).

Slack takes each token from its environment when present and otherwise reads it from the vault. The messaging runtime client loads the session's local HTTP token at startup. [Slack credentials](https://github.com/omar-os/omar/blob/main/src/messaging/credentials.rs), [Messaging runtime client](https://github.com/omar-os/omar/blob/main/src/messaging/runtime.rs)

## Browser contract

[runtime-client.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/runtime-client.ts) implements browser requests and terminal URLs. [protocol.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/protocol.ts) contains protocol handling. [protocol-generated.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/protocol-generated.ts) contains generated Rust wire types and runtime vocabularies. [src/protocol.rs](https://github.com/omar-os/omar/blob/main/src/protocol.rs) generates the TypeScript contract under Rust tests and checks that the committed output matches. Change the Rust wire definitions when changing shared types.

[useT](https://github.com/omar-os/omar/blob/main/web/app/lib/i18n.ts) reads English or Simplified Chinese interface strings from [typed dictionaries](https://github.com/omar-os/omar/blob/main/web/app/lib/strings.ts). The browser stores the choice in `omar.language`. Messages, source and server errors retain their original text.

The [step inspector](https://github.com/omar-os/omar/blob/main/web/app/step-inspector.tsx) reads the model and environment grants from [`DiagramAgent`](https://github.com/omar-os/omar/blob/main/src/diagram.rs), including literal values or vault entry names. [RunActions](https://github.com/omar-os/omar/blob/main/web/app/run-actions.tsx) reads `physical`, `title` and `sources` from each `DiagramPort`. It shows a send button for actions without sources and delivery URLs for actions with sources.

### Chat history and reconnects

[Chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs) keeps one permanent chat flagged `main` per runtime. It cannot be renamed, archived or deleted. Its assistant has [cross-chat tools](mcp.md#assistant-and-worker-coordination). [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) opens it when the tab has no saved selection and the runtime’s selected chat is blank.

- The [summary cache](https://github.com/omar-os/omar/blob/main/web/app/lib/chat-list-cache.ts) keeps up to 100 chats, main first and then newest first. The client can send while the selected transcript loads.
- The [chat stream](https://github.com/omar-os/omar/blob/main/src/serve.rs) replays the full history by default. Mission Control opens `GET /v1/chat/events?tail=7&agent=1` for the newest seven messages and live updates. If the latest proposal predates that page, a separate `latest_proposal` event restores the design without adding an out-of-order message.
- The client pages backward with `GET /v1/chat/messages?before=<sequence>&limit=50`. Pages arrive oldest first with `more` indicating earlier messages.
- [Hidden tabs](https://github.com/omar-os/omar/blob/main/web/app/lib/while-visible.ts) close the chat event stream to free a connection. The [client](https://github.com/omar-os/omar/blob/main/web/app/lib/runtime-client.ts) retries dropped streams with backoff and sends `after=<sequence>` for the last displayed chat message. The server expands the replay to cover up to 200 missed messages. Larger gaps fall back to the newest page.
- `agent_after=<sequence>` resumes agent activity independently. Each message’s optional `agent_seq` places that activity in the transcript.
- After a restart, the [sign-in gate](https://github.com/omar-os/omar/blob/main/web/app/gate.tsx) keeps the studio mounted and reopens streams on sign-in. The [composer](https://github.com/omar-os/omar/blob/main/web/app/lib/composer.ts) saves text, quotes and uploaded file references in local storage by session and chat. On touch screens without hover, plain Enter inserts a newline.

### Messages and proposals

- Runtime notices arrive on the chat event stream with role `assistant` and `runtime: true`. [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) keeps the turn open unless the notice sets `ends_turn: true`. `TurnWatch` ends the turn on sign-in failure or assistant exit. On exit, `restart: true` lets the browser offer a restart.
- [Quote selection](https://github.com/omar-os/omar/blob/main/web/app/quote-selection.tsx) waits for a touch selection to settle and positions the button and comment box within the visual viewport as the keyboard opens.
- Unless the image dialog handles it, Escape in a waiting chat sends `POST /v1/chat/stop`. The [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) asks the backend to interrupt and ends the pending turn with an `interrupted: true` notice. If the interrupt fails or is unsupported, the assistant may still reply.
- `GET /v1/chats` summaries derive `awaiting_input` from the saved transcript. It is true when the latest message, skipping progress and runtime notices, is an assistant reply with `question: true`. Mission Control shows “Input needed” for an idle chat with no run. [Chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs), [sidebar status](https://github.com/omar-os/omar/blob/main/web/app/chat-history.tsx)
- [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) keeps Run and Discard available for the displayed proposal during follow-up messages. A paused run keeps its own controls. To discard, the client posts `discard_proposal` (the proposal sequence) and `revision` to `/v1/workflow`. If both match, the server clears the draft and saves `discarded_proposal` so replay skips the design but retains the messages. [Workspace state](https://github.com/omar-os/omar/blob/main/src/chat_history.rs), [draft client](https://github.com/omar-os/omar/blob/main/web/app/lib/workflow-state.ts), [transcript replay](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx)
- When a send requires launching an unavailable assistant CLI, `GET /v1/agent` names it in `missing` and `POST /v1/chat` returns `409` before saving. With `--no-ea`, the server keeps messages.
- For accepted sends the [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) saves and broadcasts the message before delivery. It assigns delivery tickets in publication order and releases the chat lock while delivery waits. [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) marks messages queued behind a running turn.
- If a managed assistant’s pane is gone or its process has exited, the next send relaunches it with saved chat context. A launch or delivery failure can return `502` with `restart: true` after the message is saved.
- `POST /v1/agent/restart` interrupts the current turn and restarts only the chat’s assistant. It returns `session` and `busy`, which tells the client whether the assistant is working through [queued messages](backends-and-tests.md#protocol-drivers).
- The [browser client](https://github.com/omar-os/omar/blob/main/web/app/lib/runtime-client.ts) posts raw bytes for any file up to 10 MiB, with the extension in `X-Attachment-Extension`. The [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) saves the file in the chat’s state directory and returns its absolute path. The composer appends it to the message as `[Attached image: <path>]` or `[Attached file: <path>]`.
- The [transcript](https://github.com/omar-os/omar/blob/main/web/app/chat-message.tsx) uses the generated filename to retrieve each attachment. The server identifies images by their leading bytes. Other operator attachments appear as download links.

### Diagram and build

- Mission Control batches diagram events by animation frame, with a timer fallback and immediate updates for lifecycle events. The observer coalesces snapshot and response-panel refreshes and aborts its requests on disconnect, including when switching workflows. [Run observer](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx), [request coalescer](https://github.com/omar-os/omar/blob/main/web/app/lib/coalesce.ts)
- On compact screens, [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) switches between Workflow and Source with tabs. The [diagram canvas](https://github.com/omar-os/omar/blob/main/web/app/diagram/diagram-canvas.tsx) lays out run snapshots with ELK and handles pinch zoom.
- The trace explorer reads journal pages and fetches invocation evidence for the selected firing. When shown beside the topology, the selection highlights the reaction and its trigger nodes and edges. [Trace explorer](https://github.com/omar-os/omar/blob/main/web/app/trace-explorer.tsx), [event projection](https://github.com/omar-os/omar/blob/main/web/app/lib/run-trace.ts)
- The step inspector edits a task prompt in the workflow draft while the workflow is idle. The source helper replaces the prompt span and clears stale title and description tags. Mission Control validates the result through `POST /v1/programs/check` before saving the draft. [Step inspector](https://github.com/omar-os/omar/blob/main/web/app/step-inspector.tsx), [source editing](https://github.com/omar-os/omar/blob/main/web/app/lib/step-source.ts), [draft validation](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx)

The standalone browser entry is [web/spa/main.tsx](https://github.com/omar-os/omar/blob/main/web/spa/main.tsx). The optional Cargo `ui` feature embeds the prebuilt `web/dist/spa` bundle through [src/web_assets.rs](https://github.com/omar-os/omar/blob/main/src/web_assets.rs). Matching `If-None-Match` requests return `304`. Build commands live in [web/package.json](https://github.com/omar-os/omar/blob/main/web/package.json).
