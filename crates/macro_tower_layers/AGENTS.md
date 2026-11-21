# macro_tower_layers

## Scope

Shared HTTP request spans, trace propagation, request identifiers and Tokio
starvation diagnostics. It does not configure a telemetry exporter or global
propagator; the runtime composition root owns that setup.

## Start here

- `src/lib.rs`: inbound request-span layer and outbound `inject_trace_headers`.
- `src/test.rs`: span attributes, redaction, propagation and runtime tests.
- `src/thread_cpu.rs`: Linux thread CPU diagnostics.

## Build boundary

Keep the `workspace-hack` feature enabled by default for existing workspace
consumers. An isolated service may use `default-features = false` to reuse the
same utility implementation without the workspace-wide feature-unification
crate. This changes the dependency graph, not tracing semantics. Verify both
feature selections when changing this boundary.

## Checks

- `cargo test -p macro_tower_layers --lib` for normal workspace consumers.
- `cargo test -p macro_tower_layers --lib --no-default-features` for isolated use.
- `cargo x deps --check` after manifest changes.
