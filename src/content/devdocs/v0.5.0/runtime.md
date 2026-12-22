---
title: "Workflow runtime"
order: 6
---

## VM and execution loop

[src/topology.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs) contains bytecode validation, `VmState`, invocation handling, deployment, and the execution loop. It is the central file for following a compiled workflow.

The VM records agents, instances, typed ports, connections, state, timers, and reactions. Execution advances through ordered tags: `(timestamp, microstep)`. Timestamps use nanoseconds; microsteps order work at the same logical time.

Plain connections propagate within a tag. `after 0` introduces a microstep; positive delays advance time. Timers enqueue future triggers. The runtime normally paces logical time against elapsed time; `--fast` removes that wait.

For a tag, the runtime propagates events and runs triggered reactions. Agent invocations must finish before the tag completes. Future delayed work goes onto the queue. The diagram observer receives execution updates.

## Agent launch environment

The runtime resolves required vault entries before agents launch on start or resume. Live mutation checks vault access before pausing the run. Resume reads the values required by the changed program. A missing or locked vault or a missing required entry can refuse admission. [Vault resolution](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/grants.rs), [Run admission and mutation](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/serve.rs)

The launcher passes grants and any stored key for the agent's own backend to host agents through tmux stdin. Sandbox workers receive explicit grants through their initialization message and use the sandbox proxy for backend credentials. Grants control process launch. Host agents share a Unix user, and isolation depends on the sandbox boundary. [Topology launcher](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs), [tmux client](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/tmux/client.rs)

Run-held vault values are registered for redaction in terminal output, HTTP and event responses, and trace records. [Redaction](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/redact.rs), [Terminal stream](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/terminal.rs), [Trace journal](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/trace.rs)

## Two reaction implementations

Agent tasks become prompts delivered through a backend. An invocation records trigger values, permitted effects, and team state. The agent buffers writes through MCP and completes the invocation; the runtime validates those writes before accepting them.

The Lean compiler captures native Rust bodies as source. [src/reaction.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/reaction.rs) generates a crate, builds it offline with Cargo, and invokes the executable with a line-based input/output protocol.

`OMAR_CARGO` selects the executable. Without it, the builder tries `cargo` on `PATH`, then `$CARGO_HOME/bin/cargo` if set, then `~/.cargo/bin/cargo`. It advances to the next candidate only if launching Cargo returns a file-not-found error.

Shared contexts are string state associated with selected agents. Their values and directives are included in task context, and completion requires an update or explicit preservation.

## Completion checks

A task's `check` runs in the instance workspace after completion validates the task’s effect contract and shared contexts. The script runs under Bash with `-euo pipefail`. `OMAR_EFFECTS` points to a JSON file with the buffered port values. The task's deadline also bounds the check, and stalled-worker retries are suspended while it runs. File changes from the script stay in the workspace even when completion is refused. [Check runner](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/check.rs), [invocation registry](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs)

Checks run inside the sandbox for sandboxed workers. The runtime rejects checks for sandboxed Web tasks and for direct backends such as Jev. Check results are recorded in `checks.jsonl` and published on the diagram stream for the step inspector. [Runtime](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs), [step inspector](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/web/app/step-inspector.tsx)

## Deadlines and retries

`within` sets the invocation deadline. An invocation without it has no workflow deadline. On expiry, the runtime discards unfinished writes and runs the Rust deadline handler with the original triggers and state. The handler has no deadline of its own and its effects must satisfy the original contract. It can call `request_stop()` to stop at the end of the tag. For older bytecode without a handler, expiry supplies no effects and fails the run if the contract requires a write. Sandboxed runs execute handlers in the team's sandbox. See [the execution loop](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs) and [Rust reaction execution](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/reaction.rs).

Before retrying an unanswered invocation, the runtime checks the terminal worker’s tmux pane. Output within the last retry interval extends the wait without counting as a retry. A silent worker gets a reminder on the first retry and is replaced on later retries. If the reminder fails, the runtime can replace the worker immediately. Replacement discards its buffered writes and hands the same invocation to the new worker. Web tasks are exempt from retries. Jev requests use the invocation's `within` budget when present and otherwise have a 20-second request timeout governed by the adapter's error policy. See [the invocation executor](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs) and [the Jev adapter](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/jev.rs).

## Agent conversations

An agent without a lifetime normally keeps its conversation until a retry replaces the worker. A `per task`, `per tag`, `per N tasks`, or `per N tags` lifetime tells the runtime when to start a fresh conversation. Tag lifetimes count only tags in which that agent runs. Invocations for the same agent in a tag run sequentially, in declaration order, when the agent has a lifetime.

The first invocation in each window starts a worker. The runtime verifies its conversation before delivery and checks it again before releasing the invocation's effects. The runtime confirms that a retiring worker has stopped before starting its replacement. Each new worker inherits the same instance workspace, and workflow state carries forward across windows. Jev handles invocations as independent requests without a worker or conversation. Runs with agent lifetimes require unsandboxed execution. See [the lifetime contract](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/spec.md).

## Control and observation

[src/deploy.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/deploy.rs) defines deployment lifecycle states and control operations. A pause takes effect at a tag boundary and produces a durable checkpoint. The runner exits, and resume starts a new runner from that checkpoint.

Graceful stop waits for the current tag to finish. Hard stop can escalate a pending pause or stop. It abandons in-flight invocations, cancels running reactions, and terminates workers. During hard stop or replacement, [tmux cleanup](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/tmux/client.rs) treats a missing session or server as success. The interrupted tag's port and state writes are discarded. The deployment ends as `CANCELLED`, the HTTP run status is `hard_stopped`, and the diagram emits `run_hard_stopped`. [Runtime](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs), [HTTP run control](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/serve.rs)

[src/diagram.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/diagram.rs) defines snapshots, events, and the observer interface used by diagram clients. [src/serve.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/serve.rs) maintains the externally visible run record and relays diagram requests.

The run logs worker windows to `attempts.jsonl`. Diagram snapshots include agent lifetimes and the latest record for each window. An `agent_attempt` event updates a window by attempt ID. See [the diagram publisher](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/diagram.rs).

Served runs record diagram events in a capped JSON Lines journal. Each row carries the event, a segment ID, and monotonic elapsed time within that segment. Resuming appends a new segment. At tag boundaries, `queue_changed` reports changes to the earliest 100 pending tags. [Trace journal](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/trace.rs), [diagram publisher](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/diagram.rs), [execution loop](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs)

Invocation evidence is stored by segment and task ID. It can include executor outcomes, runtime tool calls, and provider turn summaries when the backend runner reports them. [Evidence storage](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/trace.rs), [backend runner](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/backend/runner.rs)

For persistence, mutation, and the distinction between file snapshots and runtime checkpoints, continue to [state and recovery](state-and-recovery.md).
