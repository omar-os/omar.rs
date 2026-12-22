---
title: "Backends and tests"
order: 8
---

## Backend boundary

[src/backend/mod.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/mod.rs) defines the `Backend` trait and registry. Adapter files implement command detection, launch preparation, readiness, delivery, and conversation handling. Start here when adding a backend or changing an agent launch contract.

[src/manager/mod.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/manager/mod.rs) combines prompts and MCP launch context with backend launch commands. [src/tmux/client.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/tmux/client.rs) supplies tmux operations and records the CLI version on the session when available.

[`omar up` and `ea start`](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/serve.rs) and [`spawn_agent`](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/mcp.rs) wait for the backend’s delivery socket to accept connections. Without a socket, [`wait_backend_ready`](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/tmux/client.rs) checks that the process stays alive for 300 ms. Tmux holds the pane so an early exit fails the launch with its status and output. Prompt delivery handles interactive startup prompts.

Delivery follows the transport recorded at launch: managed runner sockets, hook spools, or backend-specific channels such as the Codex app server and opencode HTTP API. Readiness failures can return `NotReady` for retry before sending. The registry's delivery code reports channel failures without falling back to typing into the terminal composer.

## Protocol drivers

The OMAR agent, its workers and workflow agents use the [protocol runner](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/runner.rs) by default on the backends below. The runner queues Unix socket messages and pane input in a persistent inbox, runs one turn at a time and prints a transcript to tmux.

For Claude, Codex, OpenCode and Pi, the [launch policy](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/mod.rs) selects the terminal UI for backends listed in `OMAR_TUI_AGENTS` (OMAR agent and workers) or `OMAR_TUI_WORKFLOW_AGENTS` (workflow agents).

| Driver | Protocol | Turn ends on |
| --- | --- | --- |
| [Claude](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/claude/driver.rs) | `claude -p` with stream-json input and output | `result` |
| [Codex](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/codex/driver.rs) | `codex app-server` over JSON-RPC on stdio | `turn/completed` |
| [OpenCode](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/opencode/driver.rs) | `opencode serve` with HTTP `prompt_async` and an event stream | `session.idle` |
| [Pi](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/pi/driver.rs) | `pi --mode rpc` with OMAR’s tool extension | `agent_settled` |
| [Cursor and Antigravity](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/acp/mod.rs) | Agent Client Protocol over stdio | Response to `session/prompt` |

Each [driver](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/driver.rs) maps protocol output to common [events](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/events.rs) such as messages, tool calls, diffs and approval requests. The runner appends sequenced records to a rotating JSONL log per agent. [Mission Control](http-and-browser.md#chat-agents-and-terminals) reads that log and sends controls through the runner’s inbox.

Driver tests replay [protocol fixtures](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/fixtures/protocol). A turn ending lets the runner advance its inbox. The workflow runtime releases task effects only after it accepts [`omar_complete`](mcp.md#workflow-invocation-protocol).

The topology launcher uses the backend's `model_flag` when an agent specifies a model, including launches for new conversation windows. OpenCode also writes the model into its launch config for prompts delivered over HTTP. Jev uses the invocation's model in its request, ahead of its environment default. [Topology launcher](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs), [OpenCode adapter](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/opencode/mod.rs), [Jev adapter](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/jev.rs)

[src/backend/connect.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/connect.rs) and [src/backend/connection.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/connection.rs) manage backend connection/setup state. The deterministic [stub backend](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/stub.rs) supports tests without a live model.

The backend's `fresh_conversation` capability enables workflow agent lifetimes. The runtime checks the ID reported by the backend against the chosen ID or the run's prior IDs, depending on who assigned it. Backends can supply an additional freshness check. The registry test keeps the Lean compiler's capability list in sync. See [the backend trait and registry](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/mod.rs).

For topology agents, the Claude adapter adds a `PostToolUse` hook when the launch command supplies no `--settings` and OMAR can resolve its executable. The `claude-hook task-complete` handler ends the turn after an accepted `omar_complete`. A refused completion leaves the turn open for correction. [Claude launch settings](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/claude/mod.rs), [CLI hook handler](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/omar.rs)

When a team declares `setup`, the topology launcher trusts the instance workspace and enables project hooks for its Codex agents. [Topology launcher](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs), [Codex adapter](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/codex/mod.rs)

## Terminal prompts

[PromptWatch](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/tmux/prompt.rs) can flag an unconfirmed launch when the screen stays still and OMAR recognizes no startup dialog it can answer. The protocol runner marks a session blocked while an approval is pending. On the terminal UI path, Claude sessions with [OMAR’s hooks](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/claude/mod.rs) report waits. A `Notification` hook signals a permission prompt or MCP question. Caller-supplied `--settings` prevent hook injection.

The watcher stores a screen excerpt on the tmux session. The [scheduler](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/scheduler/mod.rs) notifies the OMAR agent about blocked workers. Later hooks, detaching after viewing the terminal, or dismissing the notice can clear the mark.

## Backend API keys

The Backends page, `omar connect`, and `omar secret set backends/<name>` share the key save path for Claude, Codex, and Cursor. A backend test prompt can accept the key or reject the save. If the check cannot reach a verdict, the key is saved as untested. Host workflow launches inject a stored key through the same variable the check uses. Codex configures both the app server and remote TUI to use `CODEX_API_KEY` when present in the workflow launch environment. [Key storage](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/grants.rs), [Key checks](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/connection.rs), [Codex adapter](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/codex/mod.rs)

## CLI compatibility

[Version checks](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/version.rs) compare the installed CLI with each adapter’s declared range. Backend status reports an error below the minimum and a warning above the newest tested version.

[Backend Versions](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/.github/workflows/backend-versions.yml) tests both bounds on pull requests touching adapters. Nightly runs test each new CLI release and propose updates to the [compatibility ledger](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/backend_versions.json) and the newest compatible version. [Ledger logic](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/backend_versions.py)

## Where behavior is tested

| Layer | Tests |
| --- | --- |
| Rust data structures, VM, routes, tool scope, delivery | Inline `#[cfg(test)]` modules beside implementation |
| CLI and tmux sessions | [tests/integration_test.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/integration_test.rs) |
| Vault and operator sign-in | [tests/vault_test.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/vault_test.rs), [login browser tests](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests/login-ui.test.mjs), [Secrets browser tests](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests/secrets-ui.test.mjs) |
| Compiler | [lang/Tests.lean](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Tests.lean) |
| Runtime contracts and recovery | [tests/ci](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci) |
| Workflow fixtures | [tests/topology](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/topology) |
| Browser protocol, rendering, and end-to-end behavior | [web/tests](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests), [web/playwright.config.ts](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/playwright.config.ts) |
| Pi adapter JavaScript | [src/backend/pi/test](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/pi/test) |

The [Playwright performance suite](https://github.com/omar-os/omar/tree/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests/perf) measures chat switching, [history paging](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests/perf/chat-paging.spec.ts), message sends, and assistant replies against `omar up --fg --ui` with [`sleep` standing in for the assistant](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/tests/perf/runtime.ts) and synthetic chat history. [Web CI](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/.github/workflows/web.yml) runs `npm run test:perf` and uploads the results.

Integration tests create temporary homes and runtime sessions with dedicated tmux servers. They require tmux. Compiler and workflow tests also need the Lean toolchain; fixtures and test scripts show which compiler path or backend each test expects.

[src/test_tmux.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/test_tmux.rs) gives the Rust unit-test binary and its children a private `TMUX_TMPDIR` and clears inherited `TMUX` and `TMUX_PANE`. It kills those servers at exit and sweeps leftovers from dead test processes at startup.

For examples of runtime contracts, follow [conversation reuse and reset](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/invocation_scope.py), [worker retries](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/agent_retry.py), [deadline handlers](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/deadline_handler.py) or [workspace setup](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/workspace_setup.py). The [Claude contract test](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/claude_workflow_contract.py) uses a mock API to check turn behavior after accepted and refused completions.

## Build and validation entry points

The Rust package declares a minimum Rust version of 1.89 in [Cargo.toml](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/Cargo.toml). Lean targets and the test driver are in [lang/lakefile.lean](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/lakefile.lean); the Lean version is pinned in [lang/lean-toolchain](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/lean-toolchain).

```sh
cargo check --all-targets
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test -- --test-threads=1
```

From `lang/`, `lake build` builds the compiler/library and `lake test` runs the compiler tests. Browser scripts are in [web/package.json](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/package.json), including `build:spa`, `test`, and `test:e2e`.

[CI Success](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/.github/workflows/ci.yml) requires the Ubuntu build and install-script checks on Ubuntu x64, Ubuntu arm64 and Intel macOS. The Install Paths job checks [installer terminal behavior](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/installer_ui.py) and exercises release and source installs.
