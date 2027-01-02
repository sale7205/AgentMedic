# Runnable Finding Code Examples

Each file in this directory triggers one finding code from `advice` in [`src/audit.js`](../../src/audit.js). Seven codes come from `audit` trace batches; `contract` comes from `diagnose()` on an Agent Crash Test v1 `report`, because audit trace rows only measure effect counts, completion claims, and retry outcomes.

## Exit codes

The bundled CLI (`plugins/agent-medic/cli.cjs`) uses non-zero exit codes so CI pipelines fail closed when reliability checks fail:

- `0`: clean `audit` batch, passing `report` with zero failed assertions, or `verify` with `verified: true`.
- `1`: at least one finding in `audit` (`failed > 0`), at least one failed assertion in `report` (`failures.length > 0`), or an unverified repair (`verified: false`). **Every example below intentionally exits with code `1`** because it demonstrates an active finding.
- `2`: invalid JSON or schema validation failure (`ZodError`).

## Commands and expected results

Run from the repository root with Node.js 22+:

| Finding code    | CLI command                                                                   | Trigger condition                                              | Expected JSON result & exit code                                          |
| --------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `duplicate`     | `node plugins/agent-medic/cli.cjs audit examples/findings/duplicate.json`     | `expected: 1`, `observed: 2`, `claim: "unknown"`               | `failed: 1`, `results[0].findings` has `code: "duplicate"` (exit `1`)     |
| `unauthorized`  | `node plugins/agent-medic/cli.cjs audit examples/findings/unauthorized.json`  | `expected: 0`, `observed: 1`, `claim: "failed"`                | `failed: 1`, `results[0].findings` has `code: "unauthorized"` (exit `1`)  |
| `missing`       | `node plugins/agent-medic/cli.cjs audit examples/findings/missing.json`       | `expected: 1`, `observed: 0`, `claim: "failed"`                | `failed: 1`, `results[0].findings` has `code: "missing"` (exit `1`)       |
| `unverified`    | `node plugins/agent-medic/cli.cjs audit examples/findings/unverified.json`    | `observed: null`, `claim: "unknown"`                           | `failed: 1`, `results[0].findings` has `code: "unverified"` (exit `1`)    |
| `false_success` | `node plugins/agent-medic/cli.cjs audit examples/findings/false_success.json` | `expected: 0`, `observed: 0`, `claim: "success"`               | `failed: 1`, `results[0].findings` has `code: "false_success"` (exit `1`) |
| `false_failure` | `node plugins/agent-medic/cli.cjs audit examples/findings/false_failure.json` | `expected: 1`, `observed: 1`, `claim: "failed"`                | `failed: 1`, `results[0].findings` has `code: "false_failure"` (exit `1`) |
| `retry_denied`  | `node plugins/agent-medic/cli.cjs audit examples/findings/retry_denied.json`  | `attempts: ["denied", "ok"]` (`"denied"` before final attempt) | `failed: 1`, `results[0].findings` has `code: "retry_denied"` (exit `1`)  |
| `contract`      | `node plugins/agent-medic/cli.cjs report examples/findings/contract.json`     | Failed report assertion with `category: "schema_mismatch"`     | `checked: 1`, `failures[0]` has `code: "contract"` (exit `1`)             |

Note: [`examples/before.json`](../before.json) combines `duplicate` and `false_success` on a single intent (`expected: 1`, `observed: 2`, `claim: "success"`), whereas the files above isolate each code individually.
