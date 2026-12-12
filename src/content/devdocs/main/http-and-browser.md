---
title: "HTTP and browser"
order: 3
---

## Long-lived admission

[src/serve.rs](https://github.com/omar-os/omar/blob/main/src/serve.rs) implements `Serve`: it accepts programs, compiles them, supervises runs on worker threads, and keeps run records. It outlives individual runs. Each run also has a diagram server, implemented in [src/diagram.rs](https://github.com/omar-os/omar/blob/main/src/diagram.rs).

The HTTP implementation uses TCP streams and blocking connection handlers. Request/response structs and route dispatch in `serve.rs` are the source of truth for payloads.

## Route families

| Route                                                 | Purpose                                            |
| ----------------------------------------------------- | -------------------------------------------------- |
| `GET /health`                                         | Runtime health and protocol information            |
| `POST /v1/runs`                                       | Admit source and inputs as a run                   |
| `GET /v1/runs`, `GET /v1/runs/{id}`                   | List runs or read a run record                     |
| `POST /v1/runs/{id}/pause`, `/resume`, `/stop`, `/hard-stop` | Control execution. Hard stop interrupts the current tag. |
| `GET /v1/runs/{id}/program`, `/snapshot`, `/timeline` | Inspect source and execution                       |
| `GET /v1/traces`                                     | List current runs and older runs with recorded traces |
| `GET /v1/runs/{id}/trace/{cursor}`                   | Page through recorded events from a byte offset, starting at `0` |
| `GET /v1/runs/{id}/trace/invocations/{segment}/{task}` | Read invocation evidence                           |
| `GET /v1/runs/{id}/checkpoints`                       | Inspect recovery points                            |
| `POST /v1/runs/{id}/rollback`, `/mutate`              | Restore or change a run                            |
| `/v1/chat`, `/v1/chats`                               | Messages and conversation lifecycle                |
| `POST /v1/chat/attachments`, `GET /v1/chat/attachments/{name}` | Upload image bytes or read a saved chat image |
| `GET /v1/workflow`, `POST /v1/workflow`                | Read or update the chat's workflow state            |
| `/v1/workspaces`                                      | Saved workflow drafts and properties               |
| `POST /v1/programs/check`, `/v1/properties/check`     | Compile or check properties without starting a run |

Run admission accepts `retry_seconds` and defaults to 300. Mission Control sends this field from the deploy dialog. See [the request struct](https://github.com/omar-os/omar/blob/main/src/serve.rs) and [the deploy dialog](https://github.com/omar-os/omar/blob/main/web/app/deploy-confirmation.tsx).

Run diagram traffic is relayed through `/v1/runs/{id}/diagram`. Chat updates use the event stream at `GET /v1/chat/events`. Agent terminals use WebSocket routes under `/v1/agents/{name}/terminal`.

The full listener binds loopback. The optional unauthenticated view listener permits `GET /v1/workflow` for the saved workflow. Its `view_refusal` filter blocks writes, workspace access, memory, the approved workflow catalog, and run panel credentials. View terminal WebSockets accept resize messages and drop keystrokes. EA callback routes such as `/v1/agent/reply` resolve their conversation through a token in the request body. See [src/serve.rs](https://github.com/omar-os/omar/blob/main/src/serve.rs) and [src/terminal.rs](https://github.com/omar-os/omar/blob/main/src/terminal.rs).

## Messaging and workflow review

Slack Socket Mode and Discord Gateway events are normalized for the shared messaging gateway. The gateway checks sender and conversation access, deduplicates events, and calls the runtime HTTP client, which polls for assistant replies and monitors runs until they leave an active status. See [slack.rs](https://github.com/omar-os/omar/blob/main/src/messaging/slack.rs), [discord.rs](https://github.com/omar-os/omar/blob/main/src/messaging/discord.rs), [the shared gateway](https://github.com/omar-os/omar/blob/main/src/messaging/mod.rs), and [the runtime client](https://github.com/omar-os/omar/blob/main/src/messaging/runtime.rs).

Discord uses `allowedUsers` for DM access. Server access requires the configured guild and either an approved parent text channel or a matching `discordServer.allowedRoles` role. With `allowAllMembers` enabled, human members can use approved channels. With the default `false`, members must match a configured role or, if the role list is empty, appear in `allowedUsers`. The router verifies channel metadata and re-fetches membership when access depends on a role. The runtime client scopes chats by user in DMs and by thread on the server. [Messaging config](https://github.com/omar-os/omar/blob/main/src/messaging/config.rs), [Discord server routing](https://github.com/omar-os/omar/blob/main/src/messaging/discord/server.rs)

| Route | Purpose |
| --- | --- |
| `POST /v1/chats/messaging` | Find or create a chat for a messaging identity |
| `POST /v1/chat/approve` | Consume a proposal by sequence in its chat and submit it through run admission |
| `GET /v1/workflows` | List approved workflow requests saved in chat history |

The connector scopes chat and approval requests with the `/chats/{id}` prefix. Both connectors present proposed designs for review and bind approval to the requester. The server checks that the proposal is current and can be consumed only once. Run admission saves requests that match a submitted design to the catalog. Saved workflow requests from Slack or a Discord server thread are submitted in the requesting conversation's runtime chat. See [proposal handling](https://github.com/omar-os/omar/blob/main/src/messaging/proposal.rs), [route handlers](https://github.com/omar-os/omar/blob/main/src/serve.rs), and [chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs).

## Browser contract

[runtime-client.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/runtime-client.ts) implements browser requests and terminal URLs. [protocol.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/protocol.ts) contains protocol handling; [protocol-generated.ts](https://github.com/omar-os/omar/blob/main/web/app/lib/protocol-generated.ts) contains generated Rust wire types and runtime vocabularies.

[src/protocol.rs](https://github.com/omar-os/omar/blob/main/src/protocol.rs) generates the TypeScript contract under Rust tests and checks that the committed output matches. Change the Rust wire definitions when changing shared types.

Diagram snapshots expose the declared model as `DiagramAgent.model`. Mission Control includes it in the task card details when present. [Diagram snapshot](https://github.com/omar-os/omar/blob/main/src/diagram.rs), [task card labels](https://github.com/omar-os/omar/blob/main/web/app/diagram/diagram-canvas.tsx)

Runtime notices arrive on the chat event stream with role `assistant` and the optional `runtime: true` flag. [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx) displays these notices while preserving the assistant's turn state.

`GET /v1/chats` summaries derive `awaiting_input` from the saved transcript. It is true when the latest message, skipping progress and runtime notices, is an assistant reply with `question: true`. Mission Control shows “Input needed” for an idle chat with no run. [Chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs), [sidebar status](https://github.com/omar-os/omar/blob/main/web/app/chat-history.tsx)

To discard a proposal, Mission Control posts its sequence as `discard_proposal` with the current `revision` to `/v1/workflow`. The server requires both to match the latest saved values, clears the draft, and stores the sequence as `discarded_proposal`. Mission Control uses it to skip discarded designs during transcript replay. The original messages stay in history. [Workspace state](https://github.com/omar-os/omar/blob/main/src/chat_history.rs), [draft client](https://github.com/omar-os/omar/blob/main/web/app/lib/workflow-state.ts), [transcript replay](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx)

`POST /v1/chat` accepts messages during an assistant turn and passes them to backend delivery. Mission Control marks a message as queued while the turn ahead of it is still running. The composer sends each quote as a blockquote with its optional comment. Uploads return an absolute path in the chat's state directory. The composer includes that path in the message, and the transcript loads the image by its generated filename. [Chat routes](https://github.com/omar-os/omar/blob/main/src/serve.rs), [composer format](https://github.com/omar-os/omar/blob/main/web/app/lib/composer.ts), [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx)

Mission Control batches diagram events by animation frame, with a timer fallback and immediate updates for lifecycle events. The observer coalesces snapshot and response-panel refreshes and aborts its requests on disconnect, including when switching workflows. [Run observer](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx), [request coalescer](https://github.com/omar-os/omar/blob/main/web/app/lib/coalesce.ts)

The [diagram canvas](https://github.com/omar-os/omar/blob/main/web/app/diagram/diagram-canvas.tsx) lays out run snapshots with ELK. Each trigger and effect edge meets its own port on the task card. Logical actions use a triangle marked `L`.

The trace explorer reads journal pages and fetches invocation evidence for the selected firing. When shown beside the topology, the selection highlights the reaction and its trigger nodes and edges. [Trace explorer](https://github.com/omar-os/omar/blob/main/web/app/trace-explorer.tsx), [event projection](https://github.com/omar-os/omar/blob/main/web/app/lib/run-trace.ts)

The step inspector edits a task prompt in the workflow draft while the workflow is idle. The source helper replaces the prompt span and clears stale title and description tags. Mission Control validates the result through `POST /v1/programs/check` before saving the draft. [Step inspector](https://github.com/omar-os/omar/blob/main/web/app/step-inspector.tsx), [source editing](https://github.com/omar-os/omar/blob/main/web/app/lib/step-source.ts), [draft validation](https://github.com/omar-os/omar/blob/main/web/app/studio.tsx)

The standalone browser entry is [web/spa/main.tsx](https://github.com/omar-os/omar/blob/main/web/spa/main.tsx). The optional Cargo `ui` feature embeds the prebuilt `web/dist/spa` bundle through [src/web_assets.rs](https://github.com/omar-os/omar/blob/main/src/web_assets.rs); a plain Rust build does not require Node. Build commands live in [web/package.json](https://github.com/omar-os/omar/blob/main/web/package.json).
