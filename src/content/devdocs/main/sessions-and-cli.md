---
title: "Sessions and CLI"
order: 2
---

## CLI boundary

[src/omar.rs](https://github.com/omar-os/omar/blob/main/src/omar.rs) defines the Clap command tree and dispatch. Global `--session` selects a runtime, `--ea` selects an OMAR agent inside it, and `--json` requests structured command results.

The session-facing commands are implemented in [src/sessions.rs](https://github.com/omar-os/omar/blob/main/src/sessions.rs):

| Commands                       | Responsibility                                                  |
| ------------------------------ | --------------------------------------------------------------- |
| `up`                           | Start a runtime or restart a stopped session                    |
| `upgrade [VERSION]`            | Install a build and restart eligible sessions                   |
| `ls`, `info`, `logs`           | Discover and inspect runtimes                                   |
| `attach --tui`, `attach --web` | Open a runtime interface                                        |
| `run`, `runs`                  | Submit a program and inspect runs                               |
| `schedule RUN PORT [VALUE]` | Send a [physical event](runtime.md#physical-actions) by run ID or team name and qualified port. The daemon parses the value by port type. Omit it for a signal. |
| `ea`                           | Manage OMAR agents and their events                              |
| `passwd`, `unlock`, `secret set/ls/rm/webhook` | Set the operator password, unlock a session, and manage vault entries |
| `down`                         | Pause workflows and stop the runtime                            |
| `rm`                           | Remove a runtime and its state                                  |

`omar up` starts the daemon in the background by default. For new sessions, `--fg` replaces the CLI process with the daemon. A restart keeps the Mission Control URL and optional Unix socket unless `--url` or `--http-socket` replaces the corresponding setting. See [listener and authentication boundaries](http-and-browser.md#listener-and-authentication-boundaries).

The session client sends `omar stop <deployment>` as the `stop` control operation. With `--hard`, it sends `hard_stop` to interrupt the current tag. [CLI dispatch](https://github.com/omar-os/omar/blob/main/src/sessions.rs)

`omar run` reads source and imported files before creating a scratch session. When no runtime is selected, it creates a session for that run and cleans it up on failed admission or when a foreground run completes, stops, or fails. A paused run keeps its session.

Foreground `omar run`, `pause --wait` and `mutate --wait` use [`watch`](https://github.com/omar-os/omar/blob/main/src/sessions.rs) to poll run status. If a five-second poll times out while the daemon is alive, the client polls again. Other errors propagate. Pause and mutation keep their 420-second wait deadlines.

`omar run --retry-seconds` sets the stalled-worker retry interval and defaults to 300. The session client forwards it as `retry_seconds` in the run request. See [the CLI options and submission code](https://github.com/omar-os/omar/blob/main/src/sessions.rs).

`omar messaging slack` and `omar messaging discord` dispatch to standalone connectors before session command handling. Both use the [messaging HTTP interface](http-and-browser.md#messaging-and-workflow-review). See [src/messaging/mod.rs](https://github.com/omar-os/omar/blob/main/src/messaging/mod.rs).

## Daemon ownership

The session registry lives under `OMAR_HOME` (default `~/.omar`). `Session` records the name, process, state directory, socket, executable/build identity, tmux server, and HTTP URL. `OMAR_STATE_DIR` selects the runtime state root.

The hidden `session-daemon` command reads its private `launch.json`, loads configuration, recovers OMAR agent lifecycle state, starts `Serve`, and owns one scheduled-event delivery loop. The loop remains available without a dashboard client.

[Daemon startup](https://github.com/omar-os/omar/blob/main/src/sessions.rs) clears the launcher’s `NO_COLOR` so agents can render colors in tmux. It binds HTTP and any configured view, HTTPS and Unix HTTP listeners before starting the OMAR agent. If the background daemon exits during startup, the CLI reads `logs/runtime.log` and prints the last `Error:` block from this attempt, if present.

If the assistant CLI is missing, the daemon skips the launch and `omar up` prints a warning. Mission Control stays available. [Assistant startup](https://github.com/omar-os/omar/blob/main/src/serve.rs), [missing CLI integration test](https://github.com/omar-os/omar/blob/main/tests/missing_backend_test.rs)

The Unix control socket accepts JSON requests with `protocol`, `id`, `incarnation`, and `operation`. The daemon checks the peer UID and all three identity fields before executing the operation. Responses identify the session and contain either `result` or `error`. A restarted session receives a new incarnation, preventing a stale client from addressing it as the old process.

[Managed policy](https://github.com/omar-os/omar/blob/main/src/managed.rs) comes from `/etc/omar/managed.toml` or the path in `OMAR_MANAGED_CONFIG`. With `require_password = true`, startup requires an existing vault and rejects the unauthenticated view listener. Setting `self_upgrade = false` blocks both CLI and browser upgrades. The browser reads the optional `notice` from `GET /auth/notice` before sign-in.

### Supervision and crash reports

Before reporting readiness, the daemon writes its PID to `daemon.pid` and `daemon.running` in the session directory. Clean shutdown removes both. After the session reaches `stopped`, `omar down` waits up to five more seconds for the process to exit.

If either file remains at startup, the daemon warns and records an unclean exit. [src/daemon_run.rs](https://github.com/omar-os/omar/blob/main/src/daemon_run.rs) also records panics with a backtrace, a redacted message and a redacted log tail. Each session keeps the latest 20 reports under `logs/crash-*.txt`.

With `NOTIFY_SOCKET` set, the daemon marks the session as `supervised` and sends `READY=1` and `MAINPID` to [systemd](https://github.com/omar-os/omar/blob/main/src/sd_notify.rs) after binding the control socket. An ordinary shutdown sends `STOPPING=1`.

## Vault ownership

The vault lives under `OMAR_HOME` and is shared across sessions. The operator password wraps the master key, which encrypts the vault entries. Each daemon starts with its own locked vault holder. `passwd` creates the vault or rotates its password and master key. `unlock` and `secret` use the selected session's control socket. Browser sign-in also unlocks that daemon's holder. [Vault storage and holder](https://github.com/omar-os/omar/blob/main/src/vault.rs), [CLI and control operations](https://github.com/omar-os/omar/blob/main/src/vault/cli.rs)

[`omar secret webhook [--github] NAME`](https://github.com/omar-os/omar/blob/main/src/vault/cli.rs) generates a token and prints it once with the delivery URL. Replacing an existing token requires `--replace`.

If `omar run` is refused because the vault is locked, the CLI can ask for the password at a terminal and retry admission. [Run submission](https://github.com/omar-os/omar/blob/main/src/sessions.rs)

## Build upgrades

`omar upgrade [VERSION]` prepares a build before shutting down sessions. It verifies a release tarball by checksum and defaults to the latest release. For releases, it passes `--tarball`, `--version` and `--dir` to the installer. The command installs into the current executable's directory and refuses Homebrew installations. See [src/upgrade.rs](https://github.com/omar-os/omar/blob/main/src/upgrade.rs) and [install.sh](https://github.com/omar-os/omar/blob/main/install.sh).

Before fetching `main`, `omar upgrade dev` checks for executable copies of `git`, `make`, `cargo`, `node`, `npm` and `lake` on `PATH`. It reports all missing tools together in the terminal and in `upgrade.json` for Mission Control. The source build runs `make build omarc` before shutdown and `make install` afterward. See the [upgrade tests](https://github.com/omar-os/omar/blob/main/tests/ci/omar_upgrade.py).

The upgrade uses the daemon's `down` operation to pause workflows at tag boundaries. It leaves sessions supervised by other systemd units on their current builds. It restarts the remaining active sessions at their existing URLs with their saved chats and resumes the workflows it recorded as starting or running. If shutdown fails, it attempts to restart sessions that already stopped using the current build. See [state and recovery](state-and-recovery.md#resume-and-rollback).

Mission Control starts [the same upgrade](https://github.com/omar-os/omar/blob/main/src/upgrade.rs) in a detached process so it survives the requesting daemon’s shutdown. For a supervised session, the upgrade process claims `MAINPID`, sends `down` with `handoff: true` to suppress `STOPPING=1`, then transfers `MAINPID` to the new daemon. The process writes each stage to `OMAR_HOME/upgrade.json`, which the restarted daemon reads for the [upgrade API](http-and-browser.md#build-upgrades).

## Assistant scope and terminal UI

[src/ea.rs](https://github.com/omar-os/omar/blob/main/src/ea.rs) defines OMAR agent IDs, registry entries, and scoped tmux names. [src/ea_lifecycle.rs](https://github.com/omar-os/omar/blob/main/src/ea_lifecycle.rs) handles lifecycle admission and recovery.

[src/app.rs](https://github.com/omar-os/omar/blob/main/src/app.rs) holds terminal application state; [src/ui/dashboard.rs](https://github.com/omar-os/omar/blob/main/src/ui/dashboard.rs) renders it. Tmux operations live in [src/tmux](https://github.com/omar-os/omar/tree/main/src/tmux). Persistent scheduled events and delivery belong to [src/scheduler](https://github.com/omar-os/omar/tree/main/src/scheduler), separate from the workflow runtime's logical timers.

[Agent launch](https://github.com/omar-os/omar/blob/main/src/tmux/private.rs) clears `TMUX`, `TMUX_PANE` and `OMAR_TMUX_SERVER` and sets a private `TMUX_TMPDIR` per agent. This keeps ordinary tmux commands inside a pane from targeting the shared server. An `omar` process started there restores the original settings for itself. [Isolation tests](https://github.com/omar-os/omar/blob/main/tests/ci/agent_isolation.py) cover routing and cleanup.

The terminal dashboard hides OMAR agents whose Mission Control chats are archived or deleted. It falls back to the full registry if the filter would leave no agents. On refresh, if the active OMAR agent is hidden, the dashboard switches to a visible one. Restoring an archived chat makes its OMAR agent visible again. [Agent registry](https://github.com/omar-os/omar/blob/main/src/ea.rs), [dashboard refresh](https://github.com/omar-os/omar/blob/main/src/app.rs)
