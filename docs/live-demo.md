# Run a live check

[Open the public Sprite](https://patchmas-demo-b6wgc.sprites.app/) · [Open the recorded rehearsal](https://patchmas-demo-b6wgc.sprites.app/replay) · [Back to Patchmas](../README.md)

**Check my upgrade** starts a new file-backed task. **Recorded Fly run** opens a separate timeline of an earlier investigation. Both use the same saved Hermes observations, so the same rule should fail each time.

| | Public check | Connected rehearsal | Replay |
| --- | --- | --- | --- |
| Trigger | Anyone can click **Check my upgrade** | An authorized owner starts the private relay | Anyone can press play |
| Execution | One Sprite, separate task processes | Persistent Rudy Sprite and one temporary worker Sprite | Browser only |
| Starting state | A fresh copy of one verified draft file per release | Restore the same Sprite checkpoint before each release | Saved receipt and event times |
| Connectors | None | GitHub, Pinecone and Box on Rudy only | None |
| Review | Optional note in the visitor’s downloaded copy | Owner can record a decision on the private controller | Read-only |

None of these paths installs an upgrade. The [design decision](decisions/001-public-check.md) explains why the public service runs separately.

## Inspect your result

1. Check the three holes on the candidate. Hole 1 shows the missing memory write, hole 2 the refused profile and hole 3 the lost instruction. The seven marks along the hem follow the order in **Compare versions**.
2. Choose **Inspect the repair in v0.23.2**. Look for one new draft and an empty outbox. A second copy of that draft on resume would also be a failure.
3. Open **Run details** and select **Download run**. A fresh check has its own ID and UTC timestamps. Identical inputs should produce identical draft hashes across runs.
4. From the repair, choose **Review this upgrade**. **Approve repair** or **Hold** changes your local copy only. The server does not receive that choice.

### Read a receipt

The [example receipt](../data/public-check.shared.json) came from an anonymous browser check on December 31, 2026. The visit completed the check in 222 ms of server time. A second visit in a mobile viewport took 170 ms and produced a different ID. These timings exclude browser startup, page load and any time the Sprite took to wake.

| Field | How to interpret it |
| --- | --- |
| `versions[].checks` | Seven policy checks on saved Hermes evidence. Both storage tests count as one row. |
| `workerPassed` | Number of passing draft-task checks out of six. |
| `drafts` | File counts before the task, after it ran and after it resumed. |
| `disk.startSha256` | The same starting bytes across all three attempts. |
| `disk.afterSha256` and `disk.repeatSha256` | Equal within each attempt. The candidate stayed at the initial hash. The repair matched the baseline’s changed file. |
| `cleaned` | The temporary directory was removed before the final result. |
| `decision` and `applied` | The public service always returns `null` and `false`. A personal choice may appear separately as `visitorNote` in a browser download. |

## Start the same service locally

From the repository root with Node.js 22 or newer, run `npm run start:public`. Open [the local check](http://127.0.0.1:4320/) or [the local replay](http://127.0.0.1:4320/replay). Press Ctrl-C to stop. The check needs no API keys.

The [builder](../tools/build-public.mjs) creates two documents in `work/public/`. The live page also needs the [Node server](../demo/server.mjs) and [check engine](../lib/public-check.mjs). Only the replay can be opened directly as a file.

### HTTP routes

| Method and path | Result |
| --- | --- |
| `GET /` | The live UI. A page load starts no work. |
| `GET /replay` | The self-contained timeline from the first private rehearsal. |
| `POST /check` | One fixed synthetic check. The page sends an empty body, its own origin and `X-Patchmas: check`. |

The response streams newline-delimited JSON. It reports the seed, baseline, candidate, repair and cleanup. Accept a completed check only after the final `result` record. The service takes one job at a time. For HTTP 429, wait for the indicated `Retry-After` interval before trying again. An interrupted response or error is an incomplete run. It provides no approval.

### Verify offline

```sh
node --test test/public-check.test.mjs test/demo-http.test.mjs test/replay-build.test.mjs
```

These tests exercise fresh files, disk verification, cleanup, admission limits and separation between the live page and replay. See the [operator guide](../OPERATIONS.md) for the private controller.
