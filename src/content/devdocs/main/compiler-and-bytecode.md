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

[lang/Main.lean](https://github.com/omar-os/omar/blob/main/lang/Main.lean) reads source and imported schemas and selects the compiler mode. [lang/Omar/Compiler.lean](https://github.com/omar-os/omar/blob/main/lang/Omar/Compiler.lean) contains tokenization, parsing, elaboration, and bytecode generation. [lang/spec.md](https://github.com/omar-os/omar/blob/main/lang/spec.md) defines the language contract.

The CLI modes are:

```text
omarc [--local-imports] input.omar output.json
omarc [--local-imports] --diff old.omar new.omar diff.json
omarc [--local-imports] --lean input.omar model.lean
omarc [--local-imports] --prove input.omar properties.json verdicts.json
```

`--local-imports` restricts imports to relative paths within the program's directory. HTTP-submitted companion files need this boundary because the source arrives from a request.

## Bytecode contract

[Bytecode and Instruction](https://github.com/omar-os/omar/blob/main/src/topology.rs) are the Rust wire definitions. `Bytecode` carries `version`, `team`, and `instructions`. Instructions use an `op` discriminator with snake-case names. The VM accepts versions 1 through 5. The compiler emits the highest version required by the program. Physical actions require 5, environment grants 4, deadline handlers 3 and agent lifetimes 2. Other programs use version 1. A `spawn_agent` lifetime carries a `unit` (`task` or `tag`) and a positive `count`. The compiler and VM both check that the backend supports fresh conversations. See [the generated compiler allowlist](https://github.com/omar-os/omar/blob/main/lang/Omar/Backends.lean).

An agent can declare `coder : Claude(model = "claude-haiku-5-5")` with an optional `per` lifetime after the backend options. The compiler emits a `model` string on `spawn_agent` only when specified. The field uses the existing bytecode versions. The compiler and VM both validate the model name and backend support. [Language spec](https://github.com/omar-os/omar/blob/main/lang/spec.md), [backend allowlists](https://github.com/omar-os/omar/blob/main/lang/Omar/Backends.lean)

A team can grant a variable to its agents with `env NAME(agent) = vault("id")` or `env NAME(agent) = "literal"`. The compiler attaches an `env` array to each affected `spawn_agent`. Each entry has a `name` and either a `vault` entry name or a literal `value`. The compiler and VM check names, reserved vault namespaces, agent eligibility, and duplicate grants. [Language spec](https://github.com/omar-os/omar/blob/main/lang/spec.md), [VM validation](https://github.com/omar-os/omar/blob/main/src/topology.rs)

Instructions describe declarations and connections: instances, agents, ports, imported types, state, parameters, timers, and reactions. They also include plan/control operations.

The [compiler](https://github.com/omar-os/omar/blob/main/lang/Omar/Compiler.lean) treats `-> (a, b)` like `-> a, b`. Both ports are required. `-> (a | b)` requires exactly one. A comma inside a subgroup such as `-> a, (b, c)` is a compile error. See the [contract tests](https://github.com/omar-os/omar/blob/main/lang/Tests.lean).

A task or reaction can write its team’s outputs and logical actions or a direct child’s input. In [the stub workflow](https://github.com/omar-os/omar/blob/main/tests/ci/contained_input_stub.omar), `task lead(request) -> first.brief` writes the child’s input at the tag when the task fires. That input needs no operator value. The compiler and VM reject connections with an action at either end. A task or reaction can trigger on a child’s output. Within the same team, tasks pass values to each other through logical actions.

A [physical action](runtime.md#physical-actions) such as `physical action pr : string from GitHub("omar-os/omar")` can trigger a reaction. Only events from outside the run can write it. The compiler marks its `define_port` with `physical: true` and maps optional `from` and `// @title` declarations to `sources` and `title`. It substitutes string parameters in source arguments. The [runtime](https://github.com/omar-os/omar/blob/main/src/webhooks.rs) resolves the source names and arguments.

The runtime validates declarations, identifiers, references, types, and topology before execution. Compiler output is not a substitute for runtime validation.

`.omar` source remains canonical. Bytecode can be rebuilt; source is what recovery and live program changes preserve.

A task or native reaction can declare a deadline with `within(duration)` followed by a required Rust handler. Reaction instructions encode `within` in nanoseconds and store the Rust source in `deadline_handler`. The VM still accepts older bytecode with a deadline and no handler.

A team's `setup {=bash … =}` is stored as `setup` on each of its `declare_instance` instructions. A task's `check {=bash … =}` is stored as `check` on its reaction instruction. Tasks can put the check on either side of the deadline clause. See [the language spec](https://github.com/omar-os/omar/blob/main/lang/spec.md).

## Imported port types

In [SchemaObject.omar](https://github.com/omar-os/omar/blob/main/tests/topology/src/SchemaObject.omar), `type Report from "./schemas/report.json"` gives a task and its downstream team the same JSON contract. The [compiler](https://github.com/omar-os/omar/blob/main/lang/Omar/Compiler.lean) keeps the `string in …` encoding for simple string enums. Other supported schemas become `json schema …` types in bytecode, including inside `list` and `option`.

The [Rust validator](https://github.com/omar-os/omar/blob/main/src/schema.rs) checks objects, arrays and primitive values against a subset of JSON Schema. References must resolve within the schema’s own `#/$defs/`. For example, [the briefing schema](https://github.com/omar-os/omar/blob/main/tests/topology/src/schemas/briefing.json) constrains array size and the fields of each item. The runtime checks inputs and agent writes recursively, including array uniqueness, string lengths and patterns, numeric bounds and multiples, and object property counts. Invalid patterns fail admission.

Native Rust bodies and deadline handlers cannot use rich schema ports. A reaction can read a simple string enum as a `String`. See the [import tests](https://github.com/omar-os/omar/blob/main/tests/ci/schema_imports.py).

## Models and proofs

[Omar.Model](https://github.com/omar-os/omar/blob/main/lang/Omar/Model.lean) renders a program model. [Omar.Reactor](https://github.com/omar-os/omar/blob/main/lang/Omar/Reactor.lean) supplies reactor semantics; [Omar.Verify](https://github.com/omar-os/omar/blob/main/lang/Omar/Verify.lean) supplies verification support. [Omar.Prove](https://github.com/omar-os/omar/blob/main/lang/Omar/Prove.lean) checks requested Lean properties against the model.

[`omarc --lean` and `--prove`](https://github.com/omar-os/omar/blob/main/lang/Main.lean) reject programs with physical actions because the model has no external events.

The model records each environment grant. Its `injected_granted` rule connects modeled injections to the declared agent, variable, and source. [Example properties](https://github.com/omar-os/omar/blob/main/tests/verification/payments-properties.json)

These properties concern the program model. Agent task results still cross the Rust invocation validation boundary at runtime. [src/properties.rs](https://github.com/omar-os/omar/blob/main/src/properties.rs) connects property checks to the server.
