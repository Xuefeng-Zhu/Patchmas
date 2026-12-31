# Checkpoint experiments

**Can two changes start from the same file even if the first one modifies it?** On December 28, 2026, a single private Fly Sprite restored the original bytes between two edits. A separate test confirmed that an edit survived a cold stop before a restore reverted it.

These experiments used [Orchard](../data/project.json), a synthetic project with two tasks and two preferences. They established disk behavior before the [connected draft rehearsal](../reports/fly-p3.md). They did not run Hermes, send mail or test parallel Fly forks. A [Sprite checkpoint](https://docs.fly.io/sprites/concepts/checkpoints) covers disk and service definitions. RAM, external accounts and remote service state remain outside its scope.

## Reproduce the checks offline

Run the commands in this document from the repository root. The [local lab](../OPERATIONS.md#local-lab) serves three independent views on port 4317.

| View | Evidence | What you can do |
| --- | --- | --- |
| [Fly restore](http://127.0.0.1:4317/#restore) | Two historical attempts on Fly | Inspect the cold stop and restore readbacks. |
| [Fly replay](http://127.0.0.1:4317/#replay) | One historical Fly worker, three restores | Choose **Play recording** or **View receipt** to inspect both edits. |
| [Local forks](http://127.0.0.1:4317/#lab) | Local simulator | Run two independent branches, then choose **Verify again** to reread the files. |

The `GET /api/restore` and `GET /api/replay` endpoints validate saved records locally. Opening a view does not contact Fly. The restore view uses the [shared receipt](../data/fly-restore.shared.json) in a clean checkout. A private, untracked original at `data/fly-restore.json` takes precedence on the owner's machine.

## Cold stop and restore

### First attempt

The first Sprite started cold and private, without labels, with one CPU, 2 GiB RAM and a 30-second idle timeout. The operator applied [deny-all egress](https://docs.fly.io/sprites/sprites-2/egress-policies) before writing the file and checked identity, access, grants and automations.

The initial 173-byte file matched the expected SHA-256. The checkpoint request returned HTTP 200, but the client reported `Failed or incomplete info stream`. The response body was not retained, so the cause and checkpoint status remain unknown. The client skipped the edit, cold stop and restore. Deleting the temporary Sprite and disk returned HTTP 204. The inventory matched its starting state. There was no separate checkpoint deletion confirmation.

The updated client checks the progress stream, the transition from an empty checkpoint list to one entry, and matching creation times from the detail endpoint. The [API schema](https://api.sprites.dev/openapi.json?version=2026-12-01) describes an `info` event carrying the ID. The [Fly CLI implementation](https://github.com/superfly/flyctl/blob/d2477f23de82b5de6f1518c21d02c2f94452e5bc/internal/command/sprites/checkpoint.go#L81-L171) also handles `complete`. Neither source identifies the original failure.

### Verified retry

A new private Sprite started after the first instance was removed. The operator confirmed capacity and spending limits before creation. Times below are UTC.

| Time | Operation | Bytes | SHA-256 prefix |
| --- | --- | ---: | --- |
| 06:50:19.385 | Read the original Orchard tasks | 173 | `5b7fcba25c68` |
| 06:50:21.068 | Mark Field notes complete after checkpoint v1 | 172 | `e4d5460a415e` |
| 06:50:25.062 | Reopen after a confirmed cold stop | 172 | `e4d5460a415e` |
| 06:50:27.395 | Restore v1 and read again | 173 | `5b7fcba25c68` |

The checkpoint stream reported `info` then `complete`. The stop ended with `sprite_stopped` and a `cold` status. The restore stream ended with `restore`. All four files matched the expected compact JSON byte for byte.

Checkpoint deletion returned HTTP 204 and the list was empty. Sprite deletion returned HTTP 204. Inventory fingerprints matched before and after the experiment. The run took **19.365 seconds** from preflight at 06:50:15.989 to final verification at 06:50:35.354, including network latency. Creation and deletion responses were 15.509 seconds apart.

The combined [receipt](../data/fly-restore.shared.json) has SHA-256 `cf033840fe5bf0d2b5b7f2804e3a899cd4dc769242768d56456c3b37f01bfae8`. Preflight and unchanged inventory in this redacted copy are operator observations. The following tests check internal consistency and the simulated lifecycle. The commands after them print reference digests and verified readbacks. Expect the sequence **original → edit → edit → original**.

```sh
node --test test/evidence.test.mjs test/sprites.test.mjs
node --input-type=module -e "import {variants,digest} from './lib/state.mjs'; for(const [k,v] of Object.entries(variants())) console.log(k,Buffer.byteLength(JSON.stringify(v)),digest(v))"
node --input-type=module -e "import receipt from './data/fly-restore.shared.json' with {type:'json'}; import {verifyEvidence} from './lib/evidence.mjs'; console.table(verifyEvidence(receipt,{shared:true}).attempts[1].steps.filter(s=>s.sha256))"
```

## Sequential edits from one checkpoint

The [replay receipt](../data/fly-replay.shared.json) records a second experiment. One isolated Sprite restored v1 before each change and again at the end. **The second edit began with Field notes open.** The entire file matched the original, so the first edit did not carry over.

| Read | Field notes | Layout | Bytes | SHA-256 prefix |
| --- | --- | --- | ---: | --- |
| Original | Open | List | 173 | `5b7fcba25c68` |
| Restore before A | Open | List | 173 | `5b7fcba25c68` |
| Edit A | Done | List | 172 | `e4d5460a415e` |
| Restore before B | Open | List | 173 | `5b7fcba25c68` |
| Edit B | Open | Board | 174 | `e90ad0a14040` |
| Final restore | Open | List | 173 | `5b7fcba25c68` |

All six reads matched. The controller checked the checkpoint ID and creation time before each restore and deletion. Both deletions returned HTTP 204. The checkpoint list was empty and the original inventory unchanged. The run took **15.490 seconds** from 08:49:42.665 to 08:49:58.155 UTC. Creation and deletion responses were 13.318 seconds apart.

```sh
node --test test/replay.test.mjs test/replay-evidence.test.mjs test/sprites.test.mjs test/report.test.mjs
```

These tests recompute the hashes and verify the read-only route. They also check that a changed checkpoint timestamp prevents restoration and deletion, and that a failed restore prevents the next edit.

## Local fork simulation

```sh
npm run demo
npm run demo -- --verify
```

The first command saves a template and two simulated branches under `.state/`. Branch A completes Field notes. Branch B changes its layout to board. Seven readbacks check initial equality, independent edits and the unchanged template. The second command reopens the latest saved run in a new process and verifies its state, policy and checkpoint.

The [controller](../lib/rehearsal.mjs) uses the [Sprites request builder](../lib/sprites.mjs) against an [in-process simulator](../lib/simulator.mjs). It checks identities, checkpoint IDs, final events and exact file contents. No shell or worker runs. Hashes use compact JSON in fixture field order.

The request shape targets the [December 2026 API](https://api.sprites.dev/openapi.json?version=2026-12-01). The API marks [file writes](https://docs.fly.io/sprites/api/2026-12-01/filesystem/write-a-file) deprecated. Reads model the [exec response](https://docs.fly.io/sprites/api/2026-12-01/exec/run-a-command) for one fixed argument list, `/bin/cat -- /home/sprite/lab-state.json`. File content never becomes a command.

## Limits of the measurements

The saved receipts include per-instance usage for the deleted test Sprites. The [usage schema](https://api.sprites.dev/openapi.json?version=2026-12-01) describes metering delays. The UI estimates usage from [published rates](https://docs.fly.io/sprites/sprites-2/overview#pricing). A meter can include platform tunnel traffic and does not establish destinations or a final bill.

A native parallel test would require three available Sprite slots for the template and two siblings, verified capacity and separate approval. This small file experiment does not establish a performance or cost advantage.
