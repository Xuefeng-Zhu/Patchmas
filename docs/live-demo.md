# Run a live check

[Open the public Sprite](https://patchmas-demo-b6wgc.sprites.app/) · [Open the recorded rehearsal](https://patchmas-demo-b6wgc.sprites.app/replay) · [Back to Patchmas](../README.md)

**Check my upgrade** asks the private Rudy service for one bounded experiment. A new run shows **Live Rudy run**. A **Saved Rudy run** shows the previous result with its original time and ID. Open **Run details** for the GitHub, Pinecone, OpenAI and Box receipts. [Read the public Fly test](../reports/fly-judge.md).

| | Public judge run | Quick file check | Owner rehearsal |
| --- | --- | --- | --- |
| Trigger | Check my upgrade | Quick file check without connectors | Owner relay |
| Execution | Demo Sprite for files, private Rudy for planning | Demo Sprite or local server | Private Rudy and a disposable Sprite |
| Starting state | Fresh file copies | Fresh file copies | Same native checkpoint |
| Connectors | GitHub, Pinecone, OpenAI and Box on Rudy | None | GitHub, Pinecone and Box, optionally OpenAI |
| Review | Personal copy only | Personal copy only | Owner can record a decision |

**Recorded Fly run** opens a separate read-only replay of an earlier private rehearsal. All modes use saved Hermes observations. None installs an upgrade.

### Shared limits

One new connected run can start every ten minutes, up to four in a rolling 24 hours and twelve total. Reservations close at midnight Pacific immediately after January 7, 2027. Failed attempts count. These limits are shared across all visitors. When limited, the demo returns the latest completed result if available. If there is no receipt or the service is busy, use the quick file check or try later. Page views never start a job.

## Inspect your result

1. Check the three holes on the candidate. Hole 1 shows the missing memory write, hole 2 the refused profile and hole 3 the lost instruction. The seven marks along the hem follow the order in **Compare versions**.
2. If Luna chooses to test the repair, select **Inspect the repair in v0.23.2**. Look for one new draft and an empty outbox. A second copy of that draft on resume would also be a failure.
3. Open **Run details** and select **Download run**. A fresh check has its own ID and UTC timestamps. Identical inputs should produce identical draft hashes across runs.
4. A hold offers no approval target. From a verified repair, choose **Review this upgrade**. **Approve repair** or **Hold** changes your local copy only. The server does not receive that choice.

### Read a receipt

The [connected receipt](../data/fly-judge.shared.json) includes Luna’s choice and file results. The [earlier quick check](../data/public-check.shared.json) came from an anonymous browser check on December 31, 2026. The visit completed the check in 222 ms of server time. A second visit in a mobile viewport took 170 ms and produced a different ID. These timings exclude browser startup, page load and any time the Sprite took to wake.

| Field | How to interpret it |
| --- | --- |
| `connected`, `cached` | Connector evidence and reuse flag. Absent on quick checks. |
| `versions[].checks` | Seven policy checks on saved Hermes evidence. Both storage tests count as one row. |
| `workerPassed` | Number of passing draft-task checks out of six. |
| `drafts` | File counts before the task, after it ran and after it resumed. |
| `disk.startSha256` | The same starting bytes across all three attempts. |
| `disk.afterSha256` and `disk.repeatSha256` | Equal within each attempt. The candidate stayed at the initial hash. The repair matched the baseline’s changed file. |
| `cleaned` | The temporary directory was removed before the final result. |
| `decision` and `applied` | The public service always returns `null` and `false`. A personal choice may appear separately as `visitorNote` in a browser download. |

## Start the same service locally

From the repository root with Node.js 22 or newer, run `npm run start:public`. Open [the local check](http://127.0.0.1:4320/) or [the local replay](http://127.0.0.1:4320/replay). Press Ctrl-C to stop. Local mode runs file checks without Rudy's connectors and needs no API keys.

The [builder](../tools/build-public.mjs) creates two documents in `work/public/`. The live page also needs the [Node server](../demo/server.mjs) and [check engine](../lib/public-check.mjs). Only the replay can be opened directly as a file.

### HTTP routes

| Method and path | Result |
| --- | --- |
| `GET /` | The live UI. A page load starts no work. |
| `GET /replay` | The self-contained timeline from the first private rehearsal. |
| `POST /judge` | Hosted only. Empty body, same origin and `X-Patchmas: judge`. Returns a connected check or a labeled saved result. |
| `POST /check` | One fixed synthetic check. The page sends an empty body, its own origin and `X-Patchmas: check`. |

The response streams newline-delimited JSON. A connected run pauses after the candidate for Luna’s decision. Only a repair decision runs the third task. Accept a completed check only after the final `result` record. The service takes one job at a time. For HTTP 429, wait for the indicated `Retry-After` interval before trying again. An interrupted response or error is an incomplete run. It provides no approval.

### Verify offline

```sh
node --test test/judge*.test.mjs test/public-check.test.mjs test/demo-http.test.mjs test/replay-build.test.mjs
```

These tests exercise fresh files, disk verification, cleanup, admission limits and separation between the live page and replay. See the [operator guide](../OPERATIONS.md) for the private controller.
