---
title: "MCP interfaces"
order: 4
---

## Server and launch context

[src/mcp.rs](https://github.com/omar-os/omar/blob/main/src/mcp.rs) implements a JSON-RPC MCP server over standard input/output. It handles `initialize`, `tools/list`, and `tools/call`; tool definitions beside the dispatch code specify argument schemas.

[McpLaunchContext](https://github.com/omar-os/omar/blob/main/src/manager/mod.rs) carries the runtime directory, OMAR agent ID, agent identity, launch defaults, and optional topology or HTTP callback context. The manager builds backend launch commands and materializes embedded assistant/worker prompts from [prompts](https://github.com/omar-os/omar/tree/main/prompts).

The server filters tool listings and calls by scope. For workflow agents, `initialize` omits the general coordination instructions. In `tools/list`, `_meta["anthropic/alwaysLoad"]` tells Claude Code which tools to load on the first turn. Chat assistants start with `omar_reply` and `omar_propose_design`, workflow agents with `omar_complete` and `omar_set_state`. Claude can look up the remaining tools on demand.

## Assistant and worker coordination

General tools cover agent spawning and inspection, task coordination, projects, messages, scheduled events, and computer access. Only the OMAR agent gets memory tools. When HTTP callback context is present, the server also exposes:

- `omar_reply(text, progress?, question?, files?)` sends operator-visible text. `progress: true` keeps the turn open. `question: true` ends the turn and marks it as awaiting operator input. The server ignores `question` on progress replies. `files` accepts an array of absolute paths to regular files up to 50 MiB each. If a final reply links a file with `file:` but supplies no attachments, or if any file fails to copy, the [reply handler](https://github.com/omar-os/omar/blob/main/src/serve.rs) rejects the whole reply.
- `omar_propose_design`: submit source, companion files, inputs and optional properties for review without starting a run. Use fully qualified input names such as `run.brief`.
- `omar_check_properties`: check Lean properties without submitting a proposal.
- `omar_discord_read_history(channel_id, parent?, before?, limit?)` fetches Discord messages on demand. `parent: true` selects a thread's parent. The limit defaults to 30 and accepts 1–50. Each page is oldest first and supplies `next_before` when an older page can be requested. [Discord history reader](https://github.com/omar-os/omar/blob/main/src/messaging/discord/history.rs)

For teams without an active run, the [proposal handler](https://github.com/omar-os/omar/blob/main/src/serve.rs) checks input names, types and required values. [`check_tasks_start`](https://github.com/omar-os/omar/blob/main/src/topology.rs) follows connections and declared effects from supplied inputs, timers and physical actions. `POST /v1/agent/proposals` returns `400` if inputs are invalid or any task is unreachable, as in a feedback loop with no initial trigger. Changes to an active run skip these checks.

Only the main chat’s assistant gets `omar_list_chats()`, `omar_read_chat(id, limit?)` and `omar_start_chat(request, name?)`. The [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) checks the main chat’s token. These tools expose workflow status and recent messages and can deliver the first request to a new chat. They cannot send to, run or stop an existing chat.

The gateway includes channel, parent channel, and message IDs in Discord server conversation prompts. The history reader checks that the supplied channel belongs to the configured guild and uses the bot's Discord credentials to fetch messages. The MCP tool description limits its use to operator requests for earlier messages. [Gateway](https://github.com/omar-os/omar/blob/main/src/messaging/mod.rs), [MCP dispatch and schema](https://github.com/omar-os/omar/blob/main/src/mcp.rs)

`list_agents`, `get_agent`, and `get_agent_summary` report `health: "blocked_on_prompt"` with a terminal excerpt in `prompt` when a worker needs operator input. Otherwise, [`agent_health`](https://github.com/omar-os/omar/blob/main/src/mcp.rs) reads the runner’s tmux marker. A worker stays `running` throughout a turn, even when the terminal is silent, and is `idle` between turns. Without a valid marker, pane activity decides. Mission Control’s `GET /v1/agents` uses the same check. [Status tests](https://github.com/omar-os/omar/blob/main/tests/ci/agent_status.py)

`get_agent` also returns the session’s `backend` and `backend_version` when known. See [prompt detection](backends-and-tests.md#terminal-prompts).

The server appends a [coordination reminder](https://github.com/omar-os/omar/blob/main/src/supervision.rs) to non-workflow tool responses only when there are tasks. The hold-mode server restricts its tool set and supports waiting for worker results through `wait_s`.

## Workflow invocation protocol

A topology-scoped agent receives only these tools (the server can also expose bare names):

```text
omar_pending()
omar_set_port(task_id, port, value)
omar_set_state(task_id, name, value)
omar_complete(task_id, effects?, keep?)
```

`task_id` is an integer identifying a runtime invocation. `omar_pending` recovers outstanding tasks addressed to that agent. Port writes must belong to the invocation's allowed effects; state writes target its team's state. Repeated writes replace earlier buffered values.

The [runtime](https://github.com/omar-os/omar/blob/main/src/topology.rs) collects effect port schemas across the agent’s tasks. [MCP](https://github.com/omar-os/omar/blob/main/src/mcp.rs) advertises them under `omar_complete.effects` by qualified name and unambiguous short name. For Claude, the runtime omits primitive port schemas because the invocation supplies those types. The current invocation still determines which writes are allowed and required. `omar_set_port` keeps a generic value schema.

The [Pi bridge](https://github.com/omar-os/omar/blob/main/src/backend/pi/index.js) requests `strict: "prefer"` only for a nonempty set of effect schemas that all pass its [keyword and nullability checks](https://github.com/omar-os/omar/blob/main/src/backend/pi/omar-mcp.js). Otherwise Pi uses ordinary tool calls.

The optional `effects` object maps port names to values and buffers each write using the same checks as `omar_set_port`. A refused write stops the call before completion. Earlier accepted writes stay buffered.

For Claude and Codex workflow agents using the [protocol runner](https://github.com/omar-os/omar/blob/main/src/backend/runner.rs), a task can finish without a tool call when the team has no state and the task has no `check`. The invocation asks for one JSON object mapping effect ports to values (`null` for a signal). [`finish_by_reply`](https://github.com/omar-os/omar/blob/main/src/topology.rs) passes that object and the task ID to the same completion handler as `omar_complete`. Terminal UI agents still use the tool.

The runner uses the turn’s last complete message. For malformed or refused objects, it sends the reason back up to three times in a row. A question or an interrupted turn leaves the task open for a later reply.

Completion validates the final effect snapshot. If an agent sets both ports in an exclusive group such as `(a | b)`, `omar_complete` refuses the result and clears the writes in every conflicting group. Other writes stay buffered so the agent can choose one port per group and retry.

Each shared context supplied to the task must be updated or explicitly listed in `keep`. If the task declares a check, writes are frozen while it runs. A passing check releases the buffered writes and the runtime barrier. If the check fails while the task is still active, the call returns its output tail and leaves the writes buffered for another completion attempt. Expired or failed invocations lose their buffered writes.

The receiving invocation registry and ownership/type checks live in [src/topology.rs](https://github.com/omar-os/omar/blob/main/src/topology.rs). For workers with a `per` lifetime, the launch context supplies an attempt key. The runtime uses it to ensure that a worker can see and answer only invocations for its own conversation window.
