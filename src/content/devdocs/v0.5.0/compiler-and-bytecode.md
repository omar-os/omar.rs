---
title: "Compiler and bytecode"
order: 5
---

## Source to runtime

The Lean compiler and Rust runtime meet at a JSON file:

```text
.omar source + imported schemas
    -> omarc
    -> JSON bytecode
    -> Rust VM validation
    -> workflow execution
```

[lang/Main.lean](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Main.lean) reads source and imported schemas and selects the compiler mode. [lang/Omar/Compiler.lean](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Compiler.lean) contains tokenization, parsing, elaboration, and bytecode generation. [lang/spec.md](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/spec.md) defines the language contract.

The CLI modes are:

```text
omarc [--local-imports] input.omar output.json
omarc [--local-imports] --diff old.omar new.omar diff.json
omarc [--local-imports] --lean input.omar model.lean
omarc [--local-imports] --prove input.omar properties.json verdicts.json
```

`--local-imports` restricts imports to relative paths within the program's directory. HTTP-submitted companion files need this boundary because the source arrives from a request.

## Bytecode contract

[Bytecode and Instruction](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs) are the Rust wire definitions. `Bytecode` carries `version`, `team`, and `instructions`. Instructions use an `op` discriminator with snake-case names. The VM accepts versions 1 through 4. The compiler emits version 4 for programs with environment grants, version 3 for programs with a deadline handler, version 2 for other programs with an agent lifetime, and version 1 otherwise. A `spawn_agent` lifetime carries a `unit` (`task` or `tag`) and a positive `count`. The compiler and VM both check that the backend supports fresh conversations. See [the generated compiler allowlist](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Backends.lean).

An agent can declare `coder : Claude(model = "claude-haiku-5-5")` with an optional `per` lifetime after the backend options. The compiler emits a `model` string on `spawn_agent` only when specified. The field uses the existing bytecode versions. The compiler and VM both validate the model name and backend support. [Language spec](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/spec.md), [backend allowlists](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Backends.lean)

A team can grant a variable to its agents with `env NAME(agent) = vault("id")` or `env NAME(agent) = "literal"`. The compiler attaches an `env` array to each affected `spawn_agent`. Each entry has a `name` and either a `vault` entry name or a literal `value`. The compiler and VM check names, reserved vault namespaces, agent eligibility, and duplicate grants. [Language spec](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/spec.md), [VM validation](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/topology.rs)

Instructions describe declarations and connections: instances, agents, ports, imported types, state, parameters, timers, and reactions. They also include plan/control operations.

A task or reaction can write its team’s outputs and actions or a direct child’s input. In [the stub workflow](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/ci/contained_input_stub.omar), `task lead(request) -> first.brief` writes the child’s input at the tag when the task fires. That input needs no operator value. The compiler and VM reject connections from an action to an input or output.

The runtime validates declarations, identifiers, references, types, and topology before execution. Compiler output is not a substitute for runtime validation.

`.omar` source remains canonical. Bytecode can be rebuilt; source is what recovery and live program changes preserve.

A task or native reaction can declare a deadline with `within(duration)` followed by a required Rust handler. Reaction instructions encode `within` in nanoseconds and store the Rust source in `deadline_handler`. The VM still accepts older bytecode with a deadline and no handler.

A team's `setup {=bash … =}` is stored as `setup` on each of its `declare_instance` instructions. A task's `check {=bash … =}` is stored as `check` on its reaction instruction. Tasks can put the check on either side of the deadline clause. See [the language spec](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/spec.md).

## Models and proofs

[Omar.Model](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Model.lean) renders a program model. [Omar.Reactor](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Reactor.lean) supplies reactor semantics; [Omar.Verify](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Verify.lean) supplies verification support. [Omar.Prove](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/lang/Omar/Prove.lean) checks requested Lean properties against the model.

The model records each environment grant. Its `injected_granted` rule connects modeled injections to the declared agent, variable, and source. [Example properties](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/tests/verification/payments-properties.json)

These properties concern the program model. Agent task results still cross the Rust invocation validation boundary at runtime. [src/properties.rs](https://github.com/omar-os/omar/blob/72197b2c6ec27f4b6be2da93ccef23a138620663/src/properties.rs) connects property checks to the server.
