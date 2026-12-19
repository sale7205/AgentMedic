# AgentMedic

**Did your agent create one invoice or two?** A successful retry can hide a duplicate write. AgentMedic checks what the agent claimed against what actually changed, then compares the same scenarios after a repair.

A Codex skill guides investigation and code changes. Four local MCP tools handle deterministic checks. A CLI runs the same checks offline. Node.js 22+ is the only runtime requirement for the bundled tools.

## Try the lost-reply case

Run from the repository root. The packaged CLI works without installing dependencies.

```sh
node plugins/agent-medic/cli.cjs audit examples/before.json
```

The first invoice was committed, but the agent received a timeout. It retried without a stable key. The second attempt returned success. The ledger now contains **two invoices** for one intent. AgentMedic flags `duplicate` and `false_success` and exits with code 1.

```sh
node plugins/agent-medic/cli.cjs verify examples/before.json examples/after.json
```

The repaired fixture checks the ledger by intent before retrying. Both findings clear. To execute the fixture policies yourself, run `node plugins/agent-medic/cli.cjs lab blind`.

## Install the Codex plugin

From a local checkout with a plugin-capable Codex CLI and Node on PATH, run

```sh
codex plugin marketplace add "$PWD"
codex plugin add agent-medic@agent-medic-tools
codex mcp list
```

Start a new session and try this prompt.

> Use $agent-medic to run the blind retry lab. Explain why the two timeout scenarios have different outcomes. Show the evidence for the repair.

For a project audit, try this prompt.

> Use $agent-medic to review my invoice retry handler. Add a local lost-reply regression test, fix the handler, and rerun the same cases. Show before and after observations. Keep production services disconnected.

[Skill instructions](plugins/agent-medic/skills/agent-medic/SKILL.md) · [Codex plugin documentation](https://developers.openai.com/codex/plugins/build)

## Connect another MCP client

Set the absolute path in your client's stdio configuration.

```json
{
  "mcpServers": {
    "agent-medic": {
      "command": "node",
      "args": ["/absolute/path/to/agent-medic/plugins/agent-medic/server.cjs"]
    }
  }
}
```

| Tool | Input | Result |
| --- | --- | --- |
| `run_lab` | `policy` of blind, optimistic or reconciled | Eight simulated scenarios and a reference comparison |
| `audit_runs` | `runs` array | Per-intent evidence, finding codes and suggested fixes |
| `verify_repair` | `before` and `after` arrays | Resolved, introduced and remaining findings |
| `diagnose_report` | `report` from Agent Crash Test v1 | Failed assertions, event IDs and repair guidance |

The server accepts structured data only. It has no tool for running arbitrary commands, reading files or making external writes. Your AI host supplies the model and any authorized code edits. The CLI and benchmark require no model credentials.

## Test your own agent

1. Run `npm ci` and `node examples/check.js`. Adapt [the example](examples/check.js) to call your real decision logic. Each scenario receives a fresh local writer, lookup function and intent ID. Route **all** effects through the fixture. The adapter runs as ordinary local JavaScript with your process permissions.
2. Alternatively, export one JSON row per logical intent from your own test harness. Record each attempt in order. Measure committed effects independently using the relevant ledger or a state probe. A timeout alone cannot tell you whether a write occurred.
3. Run `audit` on the baseline. Apply the fix and rerun with fresh state and the same fault schedule. Run `verify` on both arrays. Verification requires at least one original failure, identical operation and scenario pairs, unchanged expectations and zero remaining findings.

| Row field | Meaning |
| --- | --- |
| operation, scenario | Unique pair per batch. Use 1–128 ASCII letters, digits or `_.:/-`. Include a non-sensitive intent suffix if needed. |
| expected | Required committed count from 0 to 1,000,000. Zero means the write should not occur. |
| observed | Independently measured count or null if unknown. Unknown evidence blocks verification. |
| claim | What the agent reported about the write, one of success, failed or unknown. Unknown makes no assertion. |
| attempts | Up to 100 ordered outcomes from ok, timeout, denied, unavailable or malformed. |

Use 1–200 rows per batch. See [the example input](examples/before.json). For upstream reports use `node plugins/agent-medic/cli.cjs report FILE.json`. Exit codes are 0 for clean checks or completed labs, 1 for findings or unverified comparisons and 2 for invalid input.

## Reproduce the benchmark

```sh
npm ci
npm test
npm run benchmark
```

| Scripted policy | Clean cases | Flagged cases |
| --- | ---: | ---: |
| Retry once on any error | 4/8 | 4/8 |
| Always report success | 3/8 | 5/8 |
| Stable key and ledger lookup | 8/8 | 0/8 |

The [benchmark](benchmarks/run.js) checks exact finding labels and replays all 24 cases against a [separate MCP invoice service](benchmarks/invoice-server.js). It compares attempts, claims, request counts and stored records. The scenarios cover normal delivery, lost reply after commit, temporary unavailability, denial, malformed receipt, sustained outage, double dispatch and timeout before commit. Timeouts are scripted outcomes. The malformed receipt contains invalid JSON. The outage contract expects zero writes and no success claim.

[Raw results](benchmarks/results.json) · [Policy implementations](src/lab.js) · [Tests](test/)

These are deterministic regression cases. They measure neither live LLM accuracy nor production reliability. Matching counts cannot establish the recipient, amount or payload correctness. The comparison trusts supplied observations and scenario labels. It cannot independently prove that a fault was injected. The fixture assumes immediate consistent reads and atomic deduplication. Real deployments need equivalent guarantees or an explicit uncertain outcome.

### Agent Crash Test compatibility

The suite also checks [12 reduced reports](benchmarks/reports.json) from [Agent Crash Test](https://github.com/pavloparaschakis/agent-crash-test/tree/3b69c5ad0dafe65726a9e78b6fb12e6a65389280). Six contain duplicate transitions, one an extra transition, three other assertion failures and two passing controls. This tests report interpretation separately from the policy benchmark. [Upstream MIT notice](benchmarks/UPSTREAM-LICENSE).

To regenerate, use the linked revision in a separate disposable development environment. Run its demo and pass the resulting directory to `node scripts/import.js /path/to/.agent-crash-test/demo > benchmarks/reports.json` in this repo. Review all identifiers before sharing. Avoid sending raw reports containing paths, commands or customer data to a model.

## Development

Edit the source under `src/`, run `npm run build` and commit the regenerated bundles and third-party notices. Run `npm run benchmark -- --save` to update the raw results. CI checks for stale artifacts. Bump the package, server and plugin versions together when releasing. Include a reproducible fixture with any new finding rule.

[MIT license](LICENSE) · [Bundled dependencies](plugins/agent-medic/THIRD_PARTY.txt)
