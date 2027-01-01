---
title: "Backends and tests"
order: 8
---

## Backend boundary

[src/backend/mod.rs](https://github.com/omar-os/omar/blob/main/src/backend/mod.rs) defines the `Backend` trait and registry. Adapter files implement command detection, launch preparation, readiness, delivery, and conversation handling. Start here when adding a backend or changing an agent launch contract.

[src/manager/mod.rs](https://github.com/omar-os/omar/blob/main/src/manager/mod.rs) combines prompts and MCP launch context with backend launch commands. [src/tmux/client.rs](https://github.com/omar-os/omar/blob/main/src/tmux/client.rs) supplies tmux operations and records the CLI version on the session when available.

[`omar up` and `ea start`](https://github.com/omar-os/omar/blob/main/src/serve.rs) and [`spawn_agent`](https://github.com/omar-os/omar/blob/main/src/mcp.rs) wait for the backend’s delivery socket to accept connections. Without a socket, [`wait_backend_ready`](https://github.com/omar-os/omar/blob/main/src/tmux/client.rs) checks that the process stays alive for 300 ms. Tmux holds the pane so an early exit fails the launch with its status and output. Prompt delivery handles interactive startup prompts.

Delivery follows the transport recorded at launch: managed runner sockets, hook spools, or backend-specific channels such as the Codex app server and opencode HTTP API. Readiness failures can return `NotReady` for retry before sending. The registry's delivery code reports channel failures without falling back to typing into the terminal composer.

## Protocol drivers

The OMAR agent, its workers and workflow agents use the [protocol runner](https://github.com/omar-os/omar/blob/main/src/backend/runner.rs) by default on the backends below. The runner queues Unix socket messages and pane input in a persistent inbox, runs one turn at a time and prints a transcript to tmux.

Each chat assistant shares one inbox across launches. The next runner takes queued messages in order. It skips operator messages already taken into an interrupted turn because the assistant may have acted on them. Interrupted events get up to three attempts in total. See [assistant recovery tests](https://github.com/omar-os/omar/blob/main/tests/ci/assistant_recovery.py).

When the assistant resumes, [chat history](https://github.com/omar-os/omar/blob/main/src/chat_history.rs) keeps the workspace, latest design and all later messages even if they exceed the 200,000-byte context budget. Earlier messages fill the remaining space, newest first, with older designs replaced by notes. The full transcript stays on the server.

The [socket client](https://github.com/omar-os/omar/blob/main/src/backend/managed.rs) rejects requests over 1 MiB before connecting and reports the size of the JSON line, including its newline.

For Claude, Codex, OpenCode and Pi, the [launch policy](https://github.com/omar-os/omar/blob/main/src/backend/mod.rs) selects the terminal UI for backends listed in `OMAR_TUI_AGENTS` (OMAR agent and workers) or `OMAR_TUI_WORKFLOW_AGENTS` (workflow agents).

| Driver | Protocol | Turn ends on |
| --- | --- | --- |
| [Claude](https://github.com/omar-os/omar/blob/main/src/backend/claude/driver.rs) | `claude -p` with stream-json input and output | `result` |
| [Codex](https://github.com/omar-os/omar/blob/main/src/backend/codex/driver.rs) | `codex app-server` over JSON-RPC on stdio | `turn/completed` |
| [OpenCode](https://github.com/omar-os/omar/blob/main/src/backend/opencode/driver.rs) | `opencode serve` with HTTP `prompt_async` and an event stream | `session.idle` |
| [Pi](https://github.com/omar-os/omar/blob/main/src/backend/pi/driver.rs) | `pi --mode rpc` with OMAR’s tool extension | `agent_settled` |
| [Cursor and Antigravity](https://github.com/omar-os/omar/blob/main/src/backend/acp/mod.rs) | Agent Client Protocol over stdio | Response to `session/prompt` |

Each [driver](https://github.com/omar-os/omar/blob/main/src/backend/driver.rs) maps protocol output to common [events](https://github.com/omar-os/omar/blob/main/src/backend/events.rs) such as messages, tool calls, diffs and approval requests. The runner appends sequenced records to a rotating JSONL log per agent. [Mission Control](http-and-browser.md#chat-agents-and-terminals) reads that log and sends controls through the runner’s inbox.

The [Codex adapter](https://github.com/omar-os/omar/blob/main/src/backend/codex/mod.rs) disables plugin suggestions for the app server. It also disables native subagents and goals for workflow agents. The OMAR agent keeps its native subagents.

The Codex driver makes up to three app-server startup attempts if initialization or `account/read` fails. A signed-out response ends startup immediately.

Driver tests replay [protocol fixtures](https://github.com/omar-os/omar/tree/main/tests/fixtures/protocol). A turn ending lets the runner advance its inbox. Releasing task effects requires [an accepted completion](mcp.md#workflow-invocation-protocol) through `omar_complete` or a JSON reply from Claude or Codex.

The topology launcher uses the backend's `model_flag` when an agent specifies a model, including launches for new conversation windows. OpenCode also writes the model into its launch config for prompts delivered over HTTP. Jev uses the invocation's model in its request, ahead of its environment default. [Topology launcher](https://github.com/omar-os/omar/blob/main/src/topology.rs), [OpenCode adapter](https://github.com/omar-os/omar/blob/main/src/backend/opencode/mod.rs), [Jev adapter](https://github.com/omar-os/omar/blob/main/src/backend/jev.rs)

[src/backend/connect.rs](https://github.com/omar-os/omar/blob/main/src/backend/connect.rs) and [src/backend/connection.rs](https://github.com/omar-os/omar/blob/main/src/backend/connection.rs) manage backend connection/setup state. The deterministic [stub backend](https://github.com/omar-os/omar/blob/main/src/backend/stub.rs) supports tests without a live model.

The backend's `fresh_conversation` capability enables workflow agent lifetimes. The runtime checks the ID reported by the backend against the chosen ID or the run's prior IDs, depending on who assigned it. Backends can supply an additional freshness check. The registry test keeps the Lean compiler's capability list in sync. See [the backend trait and registry](https://github.com/omar-os/omar/blob/main/src/backend/mod.rs).

The [Claude adapter](https://github.com/omar-os/omar/blob/main/src/backend/claude/mod.rs) blocks native cross-session messaging and `ReportFindings`. The chat assistant also uses `omar_reply` for questions in place of `AskUserQuestion`. When [`one_task_agents`](https://github.com/omar-os/omar/blob/main/src/topology.rs) predicts a single task firing for a Claude agent, the launcher requests five-minute prompt caching and disables automatic memory.

For topology agents, the Claude adapter adds a `PostToolUse` hook when the launch command supplies no `--settings` and OMAR can resolve its executable. The `claude-hook task-complete` handler ends the turn after an accepted `omar_complete`. A refused completion leaves the turn open for correction. A [`Stop` hook](https://github.com/omar-os/omar/blob/main/src/supervision.rs) can block once per turn to remind Claude of an unanswered invocation when no background task is running. It lets a candidate JSON reply through for the runner to validate when the invocation has `by_reply: true`. [Claude launch settings](https://github.com/omar-os/omar/blob/main/src/backend/claude/mod.rs), [CLI hook handler](https://github.com/omar-os/omar/blob/main/src/omar.rs)

For the chat assistant, Claude’s `PostToolBatch` hook can end a turn after a delivered final reply or design if supervision allows it. A refused design keeps the turn open. At `Stop`, the [server](https://github.com/omar-os/omar/blob/main/src/serve.rs) uses Claude’s closing text only if the chat still awaits an answer.

When a team declares `setup`, the topology launcher trusts the instance workspace and enables project hooks for its Codex agents. [Topology launcher](https://github.com/omar-os/omar/blob/main/src/topology.rs), [Codex adapter](https://github.com/omar-os/omar/blob/main/src/backend/codex/mod.rs)

## Terminal prompts

[PromptWatch](https://github.com/omar-os/omar/blob/main/src/tmux/prompt.rs) can flag an unconfirmed launch when the screen stays still and OMAR recognizes no startup dialog it can answer. The protocol runner marks a session blocked while an approval is pending. On the terminal UI path, Claude sessions with [OMAR’s hooks](https://github.com/omar-os/omar/blob/main/src/backend/claude/mod.rs) report waits. A `Notification` hook signals a permission prompt or MCP question. Caller-supplied `--settings` prevent hook injection.

The watcher stores a screen excerpt on the tmux session. The [scheduler](https://github.com/omar-os/omar/blob/main/src/scheduler/mod.rs) notifies the OMAR agent about blocked workers. Later hooks or detaching from the terminal can clear a hook notice. The [tmux client](https://github.com/omar-os/omar/blob/main/src/tmux/client.rs) tracks runner approvals separately so both actions leave pending approvals visible.

## Backend credentials

[Credential selection](https://github.com/omar-os/omar/blob/main/src/credential.rs) reads each backend’s choice from `[credentials]` in `OMAR_HOME/config.toml`. In `automatic` mode the first available source wins, in order of vault key (`own_key`), CLI sign-in (`subscription`), then administrator key (`provided`). [OMAR_PROVIDED_KEYS](https://github.com/omar-os/omar/blob/main/src/provided.rs) lists comma-separated environment variable names. Only nonempty values count.

`POST /v1/backends/{name}/credential` saves the `choice` for future launches. The [tmux client](https://github.com/omar-os/omar/blob/main/src/tmux/client.rs) sets or clears credential variables at launch and records the source, availability and optional key hint in the session’s `@omar_credential` option.

With full or credentialed read-only access, [Mission Control](https://github.com/omar-os/omar/blob/main/web/app/lib/credential-use.ts) compares two fields from the [server](https://github.com/omar-os/omar/blob/main/src/serve.rs).

- `GET /v1/agent` returns `credential` for the live assistant or its next launch if stopped. A live pane without a recorded source reports `source: null`. A locked vault hides `last4`.
- `GET /v1/agent/backends` includes `credentials.workflows` per backend. It describes the default for a new host workflow launch with a source, optional `last4` and state of `ready`, `missing` or `locked`.

The Backends page, `omar connect`, and `omar secret set backends/<name>` share the key save path for Claude, Codex, and Cursor. A backend test prompt can accept the key or reject the save. If the check cannot reach a verdict, the key is saved as untested. Codex configures both the app server and remote TUI to use `CODEX_API_KEY` when present in the workflow launch environment. [Key storage](https://github.com/omar-os/omar/blob/main/src/grants.rs), [Key checks](https://github.com/omar-os/omar/blob/main/src/backend/connection.rs), [Codex adapter](https://github.com/omar-os/omar/blob/main/src/backend/codex/mod.rs)

The [OpenCode adapter](https://github.com/omar-os/omar/blob/main/src/backend/opencode/mod.rs) checks sign-in with `opencode auth list --format json --standalone`. For OpenCode 1 it falls back to parsing the provider table, including colored output in CI.

## Usage accounting

The [protocol runner](https://github.com/omar-os/omar/blob/main/src/backend/runner.rs) appends final turn usage to `OMAR_HOME/usage/YYYY-MM.jsonl`. The [ledger](https://github.com/omar-os/omar/blob/main/src/usage.rs) records tokens, a credential label, agent identity and any workflow run and instance. It separates reported costs from estimates based on bundled model prices. Turns without either remain unpriced. Compaction rolls past months into daily totals by attribution.

For backends that report during a turn, the runner writes `UsageSoFar` updates to a per-turn file under `usage/running/` and omits them from the event log. Queries count the latest report until the final row replaces it. A failed append rolls back a partial row. Compaction can recover the last complete report left in `usage/running/` after a runner exit or failed ledger write.

## CLI compatibility

[Default assistant selection](https://github.com/omar-os/omar/blob/main/src/config.rs) prefers the first backend whose version probe succeeds. If no probe succeeds, it falls back to the first installed candidate, then to Claude.

[Version checks](https://github.com/omar-os/omar/blob/main/src/backend/version.rs) compare the installed CLI with each adapter’s declared range. Backend status reports an error below the minimum and a warning above the newest tested version.

[Backend Versions](https://github.com/omar-os/omar/blob/main/.github/workflows/backend-versions.yml) tests both bounds on pull requests touching adapters. Nightly runs test each new CLI release and propose updates to the [compatibility ledger](https://github.com/omar-os/omar/blob/main/tests/ci/backend_versions.json) and the newest compatible version. [Ledger logic](https://github.com/omar-os/omar/blob/main/tests/ci/backend_versions.py)

## Where behavior is tested

| Layer                                                  | Tests                                                                                                                                                            |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rust data structures, VM, routes, tool scope, delivery | Inline `#[cfg(test)]` modules beside implementation                                                                                                              |
| CLI and tmux sessions                                  | [tests/integration_test.rs](https://github.com/omar-os/omar/blob/main/tests/integration_test.rs)                                                                 |
| Vault and operator sign-in | [tests/vault_test.rs](https://github.com/omar-os/omar/blob/main/tests/vault_test.rs), [login browser tests](https://github.com/omar-os/omar/blob/main/web/tests/login-ui.test.mjs), [Secrets browser tests](https://github.com/omar-os/omar/blob/main/web/tests/secrets-ui.test.mjs) |
| Compiler                                               | [lang/Tests.lean](https://github.com/omar-os/omar/blob/main/lang/Tests.lean)                                                                                     |
| Runtime contracts and recovery                         | [tests/ci](https://github.com/omar-os/omar/tree/main/tests/ci)                                                                                                   |
| Workflow fixtures                                      | [tests/topology](https://github.com/omar-os/omar/tree/main/tests/topology)                                                                                       |
| Browser protocol, rendering, and end-to-end behavior   | [web/tests](https://github.com/omar-os/omar/tree/main/web/tests), [web/playwright.config.ts](https://github.com/omar-os/omar/blob/main/web/playwright.config.ts) |
| Pi adapter JavaScript                                  | [src/backend/pi/test](https://github.com/omar-os/omar/tree/main/src/backend/pi/test)                                                                             |

The [Playwright performance suite](https://github.com/omar-os/omar/tree/main/web/tests/perf) measures chat switching, [history paging](https://github.com/omar-os/omar/blob/main/web/tests/perf/chat-paging.spec.ts), message sends, and assistant replies against `omar up --fg --ui` with [`sleep` standing in for the assistant](https://github.com/omar-os/omar/blob/main/web/tests/perf/runtime.ts) and synthetic chat history. [Web CI](https://github.com/omar-os/omar/blob/main/.github/workflows/web.yml) runs `npm run test:perf` and uploads the results.

Integration tests create temporary homes and runtime sessions with dedicated tmux servers. They require tmux. Compiler and workflow tests also need the Lean toolchain; fixtures and test scripts show which compiler path or backend each test expects.

[src/test_tmux.rs](https://github.com/omar-os/omar/blob/main/src/test_tmux.rs) gives the Rust unit-test binary and its children a private `TMUX_TMPDIR` and clears inherited `TMUX` and `TMUX_PANE`. It kills those servers at exit and sweeps leftovers from dead test processes at startup.

[team_sandboxes.py](https://github.com/omar-os/omar/blob/main/tests/ci/team_sandboxes.py) exercises sandbox admission with a fake CLI. It waits for the Codex run's background sandbox creation before stopping the run and checking that a signed-out request creates no sandbox.

[invocation_scope.py](https://github.com/omar-os/omar/blob/main/tests/ci/invocation_scope.py) exercises conversation reuse and reset through workflow runs. [the CLI integration tests](https://github.com/omar-os/omar/blob/main/tests/integration_test.rs) cover session cleanup after failed admission, and [messaging tests](https://github.com/omar-os/omar/blob/main/src/messaging/tests.rs) exercise the gateway with fake runtime and transport implementations.

[agent_retry.py](https://github.com/omar-os/omar/blob/main/tests/ci/agent_retry.py) exercises stalled-worker retries. [deadline_handler.py](https://github.com/omar-os/omar/blob/main/tests/ci/deadline_handler.py) checks agent deadline handlers through run admission.

The [stub completion fixture](https://github.com/omar-os/omar/blob/main/tests/ci/completion_check_stub.omar) exercises a refused completion followed by a passing check. [Workspace setup tests](https://github.com/omar-os/omar/blob/main/tests/ci/workspace_setup.py) exercise setup through run admission, and [deployment lifecycle tests](https://github.com/omar-os/omar/blob/main/tests/deployment_lifecycle_test.rs) cover hard stop. The [workflow-switching browser test](https://github.com/omar-os/omar/blob/main/web/tests/e2e/switch-flood.spec.ts) exercises a flood of diagram events.

[claude_workflow_contract.py](https://github.com/omar-os/omar/blob/main/tests/ci/claude_workflow_contract.py) checks accepted and refused completions against a mock API. [claude_invocation_scope.py](https://github.com/omar-os/omar/blob/main/tests/ci/claude_invocation_scope.py) checks that a JSON reply finishes the task without a reminder.

[codex_invocation_scope.py](https://github.com/omar-os/omar/blob/main/tests/ci/codex_invocation_scope.py) checks completion by reply and by tool call, including correction after a refusal and a later reply after an interruption.

The Codex shared-home test uses a local provider to check that event delivery preserves terminal drafts. It waits for the draft to reappear after a redraw and checks that the provider never received it. [codex_shared_home.py](https://github.com/omar-os/omar/blob/main/tests/ci/codex_shared_home.py)

[omar_upgrade.py](https://github.com/omar-os/omar/blob/main/tests/ci/omar_upgrade.py) uses local release fixtures and a local Git repository to verify build installation and session recovery. The [browser upgrade test](https://github.com/omar-os/omar/blob/main/web/tests/upgrade-ui.test.mjs) follows an upgrade through a daemon restart. [Discord adapter tests](https://github.com/omar-os/omar/blob/main/src/messaging/discord/tests.rs) cover event handling and routing.

Scheduled [Backend Sign-ins](https://github.com/omar-os/omar/blob/main/.github/workflows/backend-sign-in.yml) and [Live Topology](https://github.com/omar-os/omar/blob/main/.github/workflows/topology-live.yml) runs skip Cursor and Antigravity. With no backend or case selected, Live Topology runs the [ultracode smoke test](https://github.com/omar-os/omar/blob/main/tests/topology/claude_live.py) before the suite.

Both workflows share [report-nightly.sh](https://github.com/omar-os/omar/blob/main/.github/scripts/report-nightly.sh). It classifies unsuccessful jobs and comments on the workflow’s tracking issue.

## Build and validation entry points

The Rust package declares a minimum Rust version of 1.89 in [Cargo.toml](https://github.com/omar-os/omar/blob/main/Cargo.toml). Lean targets and the test driver are in [lang/lakefile.lean](https://github.com/omar-os/omar/blob/main/lang/lakefile.lean); the Lean version is pinned in [lang/lean-toolchain](https://github.com/omar-os/omar/blob/main/lang/lean-toolchain).

```sh
cargo check --all-targets
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test -- --test-threads=1
```

From `lang/`, `lake build` builds the compiler/library and `lake test` runs the compiler tests. Browser scripts are in [web/package.json](https://github.com/omar-os/omar/blob/main/web/package.json), including `build:spa`, `test`, and `test:e2e`.

[CI Success](https://github.com/omar-os/omar/blob/main/.github/workflows/ci.yml) runs for pull requests, merge groups and pushes to `main`. It requires the Ubuntu build and install-script checks on Ubuntu x64 and arm64. The build checks [installer terminal behavior](https://github.com/omar-os/omar/blob/main/tests/ci/installer_ui.py) and exercises both release and source installs.
