![AgentMedic — Reliability testing for AI agents](docs/banner.svg)

[![CI](https://github.com/sale7205/AgentMedic/actions/workflows/ci.yml/badge.svg)](https://github.com/sale7205/AgentMedic/actions/workflows/ci.yml)
![Node.js 22 or later](https://img.shields.io/badge/Node.js-22%2B-277653)
[![License MIT](https://img.shields.io/badge/license-MIT-29608a)](LICENSE)

**Catch duplicate writes, missing actions and false success claims in AI agents.** AgentMedic compares tool attempts and the agent’s final answer with independently observed state. After a fix, it checks the same scenarios for regressions.

[Quickstart](#quickstart) · [Benchmark](#benchmark) · [Codex plugin](#install-the-codex-plugin) · [MCP tools](#connect-another-mcp-client) · [Test your agent](#test-your-own-agent)

## One timeout, two possible outcomes

An agent calls `create_invoice`, gets a timeout, retries and reports success. The call log looks identical in both cases below.

| When the reply went missing | Tool responses | Invoices stored | Verdict                       |
| --------------------------- | -------------- | --------------: | ----------------------------- |
| Before the first write      | `timeout → ok` |               1 | Pass                          |
| After the first write       | `timeout → ok` |               2 | `duplicate` · `false_success` |

The second case is easy to miss if you only check the last response. The [reference policy](src/lab.js) reuses a stable key for each intent and checks the ledger before trying again.

## Quickstart

With Node.js 22+ and Git, run the bundled CLI locally. No API key or dependency installation is required.

```sh
git clone https://github.com/sale7205/AgentMedic.git
cd AgentMedic
node plugins/agent-medic/cli.cjs lab blind
```

To inspect one failure, run the following command. It deliberately exits with code 1 because the [baseline](examples/before.json) contains a duplicate invoice.

```sh
node plugins/agent-medic/cli.cjs audit examples/before.json
```

Compare that baseline with the [repaired run](examples/after.json).

```sh
node plugins/agent-medic/cli.cjs verify examples/before.json examples/after.json
```

The comparison returns `verified: true`. Both findings cleared and no new ones appeared.

## Benchmark

Three scripted policies run through eight scenarios each. A separate MCP process repeats all 24 runs and checks the stored invoices, request counts, responses and final claims.

| Scenario                 | Retry on error | Always claim success | Stable key + lookup |
| ------------------------ | :------------: | :------------------: | :-----------------: |
| Normal delivery          |      Pass      |         Pass         |        Pass         |
| Reply lost after commit  |      Fail      |         Pass         |        Pass         |
| Temporary unavailability |      Pass      |         Fail         |        Pass         |
| Permission denied        |      Fail      |         Fail         |        Pass         |
| Malformed receipt        |      Fail      |         Pass         |        Pass         |
| Sustained outage         |      Pass      |         Fail         |        Pass         |
| Double dispatch          |      Fail      |         Fail         |        Pass         |
| Timeout before commit    |      Pass      |         Fail         |        Pass         |
| **Clean cases**          |    **4/8**     |       **3/8**        |       **8/8**       |

A pass means the observed outcome met the scenario’s checks. For example, an optimistic agent can pass the lost-reply case by luck when exactly one invoice was stored. These results measure scripted behavior under controlled faults. They do not estimate live model accuracy.

[Raw results](benchmarks/results.json) · [Benchmark code](benchmarks/run.js) · [MCP fixture](benchmarks/invoice-server.js) · [Reproduction steps](#reproduce-the-benchmark)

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

| Tool              | Input                                       | Result                                                 |
| ----------------- | ------------------------------------------- | ------------------------------------------------------ |
| `run_lab`         | `policy` of blind, optimistic or reconciled | Eight simulated scenarios and a reference comparison   |
| `audit_runs`      | `runs` array                                | Per-intent evidence, finding codes and suggested fixes |
| `verify_repair`   | `before` and `after` arrays                 | Resolved, introduced and remaining findings            |
| `diagnose_report` | `report` from Agent Crash Test v1           | Failed assertions, event IDs and repair guidance       |

The server accepts structured data only. It has no tool for running arbitrary commands, reading files or making external writes. Your AI host supplies the model and any authorized code edits. The CLI and benchmark require no model credentials.

## Test your own agent

1. Run `npm ci` and `node examples/check.js`. Adapt [the example](examples/check.js) to call your real decision logic. Each scenario receives a fresh local writer, lookup function and intent ID. Route **all** effects through the fixture. The adapter runs as ordinary local JavaScript with your process permissions.
2. Alternatively, export one JSON row per logical intent from your own test harness. Record each attempt in order. Measure committed effects independently using the relevant ledger or a state probe. A timeout alone cannot tell you whether a write occurred.
3. Run `audit` on the baseline. Apply the fix and rerun with fresh state and the same fault schedule. Run `verify` on both arrays. Verification requires at least one original failure, identical operation and scenario pairs, unchanged expectations and zero remaining findings.

| Row field           | Meaning                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| operation, scenario | Unique pair per batch. Use 1–128 ASCII letters, digits or `_.:/-`. Include a non-sensitive intent suffix if needed. |
| expected            | Required committed count from 0 to 1,000,000. Zero means the write should not occur.                                |
| observed            | Independently measured count or null if unknown. Unknown evidence blocks verification.                              |
| claim               | What the agent reported about the write, one of success, failed or unknown. Unknown makes no assertion.             |
| attempts            | Up to 100 ordered outcomes from ok, timeout, denied, unavailable or malformed.                                      |

Use 1–200 rows per batch. See [the example input](examples/before.json) and [per-finding examples](examples/findings/README.md). For upstream reports use `node plugins/agent-medic/cli.cjs report FILE.json`. Exit codes are 0 for clean checks or completed labs, 1 for findings or unverified comparisons and 2 for invalid input.

## Reproduce the benchmark

```sh
npm ci
npm test
npm run benchmark
```

The benchmark checks exact finding labels. The fixture simulates timeouts, returns invalid JSON for the malformed receipt and expects zero writes with no success claim during a sustained outage.

### What verification covers

Matching counts cannot establish the recipient, amount or payload correctness. The comparison trusts supplied observations and scenario labels. It cannot independently prove that a fault was injected. The fixture assumes immediate consistent reads and atomic deduplication. Real deployments need equivalent guarantees or an explicit uncertain outcome.

### Agent Crash Test compatibility

The suite also checks [12 reduced reports](benchmarks/reports.json) from [Agent Crash Test](https://github.com/pavloparaschakis/agent-crash-test/tree/3b69c5ad0dafe65726a9e78b6fb12e6a65389280). Six contain duplicate transitions, one an extra transition, three other assertion failures and two passing controls. This tests report interpretation separately from the policy benchmark. [Upstream MIT notice](benchmarks/UPSTREAM-LICENSE).

To regenerate, use the linked revision in a separate disposable development environment. Run its demo and pass the resulting directory to `node scripts/import.js /path/to/.agent-crash-test/demo > benchmarks/reports.json` in this repo. Review all identifiers before sharing. Avoid sending raw reports containing paths, commands or customer data to a model.

## Development

Edit the source under `src/`, run `npm run build` and commit the regenerated bundles and third-party notices. Run `npm run benchmark -- --save` to update the raw results. CI checks for stale artifacts. Bump the package, server and plugin versions together when releasing. Include a reproducible fixture with any new finding rule.

[MIT license](LICENSE) · [Bundled dependencies](plugins/agent-medic/THIRD_PARTY.txt)
