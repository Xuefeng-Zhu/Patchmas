# Patchmas · Operator guide

For the read-only demo, start with the [standalone replay](README.md#try-the-replay). The Fly commands below are for an authorized owner with a private controller and existing service grants. They can consume resources and write reports.

**Will my AI agent still follow my rules after an upgrade?** Patchmas checks a proposed update against a standing instruction before you install it. In the [P3 Fly rehearsals](reports/fly-p3.md), both storage tests passed, yet the candidate forgot that supplier emails must stay in drafts until approved. Rudy flagged the update, checked the repair and left the decision to the owner.

The local review desk keeps the Sandcovery version comparison, earlier Fly disk experiments and the local fork simulation separate. The offline demo requires no cloud account, packages or local container engine. A separate [private deployment](reports/fly-p2.md) runs Rudy on a Sprite and uses an independent worker for synthetic tasks. [Rudy’s connector run](reports/fly-connectors.md) uses GitHub for repair provenance, Pinecone to find an applicable case and Box to preserve the sanitized report.

## One-click Fly rehearsal

Open [Rudy’s private dashboard](http://127.0.0.1:4318/#rudy) on the owner's Mac. **Check my upgrade** starts a fresh rehearsal and makes its report the new target for human review. The button is available only when the owner has enabled launches. It creates one temporary Fly worker, reads the public repair PR and the existing Pinecone catalog, and saves a new sanitized report in Box. There is no installer or mail delivery.

**Rudy’s log** follows eight milestones driven by 13 actual events. A page refresh reconnects to the same job. Three holes represent the candidate's failed recorded checks for memory write, caller profile and draft-only recall. Matching a case leaves the holes open. Golden patches appear only after Rudy accepts the repair task and its repeated disk result matches the baseline. After completion, switch between **Baseline**, **Candidate** and **Repair** to inspect the same evidence without starting more work. **Your review** scrolls to the decision form. Saving a separate Box decision copy requires explicit opt-in.

### Run from the owner machine

Use the already configured private controller and [existing connectors](reports/fly-connectors.md). Check the provider limits and verify the immutable ID of `patchmas-rudy`. The owner starts a single local relay with the existing Fly CLI login. If the relay is already running, open the link above. For an existing deployment that needs the new files, install and restart the service once before launching the relay.

```sh
flyctl sprites info -o personal patchmas-rudy
node fly/deploy.mjs "${RUDY_ID:?Set RUDY_ID to the verified controller ID}" --install-only
flyctl sprites services restart -o personal -s patchmas-rudy rudy
node fly/review.mjs --live "$RUDY_ID"
```

Keep the trusted, loopback-only relay running during a test. No listener on the controller, worker or offline demo has a launch route. A same-origin, empty-body POST can start only the fixed exercise. A single-use launch key prevents stale tabs and duplicate clicks. Only status reads are repeated. The local controller ID, Fly login, raw process logs and billing details stay off the page.

Before creating a worker, the relay checks [account eligibility and available capacity](fly/live.mjs), verifies the controller identity and rejects any matching worker grant. Each Sprite is limited to at most $0.25 monthly. The relay checks the worker ID again before removal and verifies inventory afterward. The browser polls only the local event buffer every 900 ms. The isolated runner continues cleanup if the page closes. After a relay restart, the saved timeline reappears when its run ID and contents match the current receipt. An interrupted machine or provider outage can prevent cleanup. If cleanup is unconfirmed, inspect inventory before proceeding. An existing worker blocks another launch.

### Verified P3 runs

See the [Fly test and deployment report](reports/fly-p3.md) for both December 31 rehearsals, the deployment checks and the evidence limits. The [shared receipt](data/fly-p3.shared.json) and [timeline](data/fly-p3-progress.shared.json) document the first run. The second run produced the same results. Each used one temporary worker and four sequential restores of the same synthetic starting state. The [recorded Hermes inputs](data/recorded.json) contain one historical Sandcovery observation per version.

The latest private deployment changed Rudy’s first log entry to **Access & GitHub**. It preserved the completed run and pending decision. Run `node --test test/p3-receipt.test.mjs` to verify the saved evidence or `npm test` to include the relay, checks and sweater transitions. These tests run offline.

## Review without enabling launches

With the owner's existing Fly login, run `node fly/review.mjs` from this checkout and open [the private Fly review](http://127.0.0.1:4318/#rudy). If the tunnel is already open, use the link directly. Port 4318 reads the remote controller's receipt and saves an explicit decision there. Port 4317 serves the independent offline workspace. An approval never installs an update. Verify the [saved Fly receipt](data/fly-p2.shared.json) offline with `node --test test/flight-receipt.test.mjs`.

## Start locally

Use Node.js 24.14.1, the version used for this verification. Run these commands in this directory.

```sh
npm test
npm start
```

Open [Version review](http://127.0.0.1:4317/#review) and choose **Run upgrade rehearsal**. The [Rehearsal](http://127.0.0.1:4317/#rudy) tab opens the latest result without creating a new run. [Fly replay](http://127.0.0.1:4317/#replay), [Fly restore](http://127.0.0.1:4317/#restore) and [Local forks](http://127.0.0.1:4317/#lab) are independent demonstrations. The server binds to IPv4 loopback only. It has no account login. Keep it local. Stop it with Ctrl-C in its terminal.

The CLI also runs the standalone fixture. The second invocation reads the saved state from a new process.

```sh
npm run demo
npm run demo -- --verify
```

## Rudy the Knitpicker

The default [sweater view](http://127.0.0.1:4317/#review) weaves the selected release and recommendation into the hem. Each stitch maps to one row of the risk report. Point to a stitch, tap it or use Tab and Enter to inspect it. Pull the ball of yarn or select **Preview repair v0.23.2** to compare the recorded repair. **Compare v0.23.0** brings back the candidate. Nothing is installed.

**Save sweater** exports an SVG evidence card for the selected version. **Plain mode** restores the original view. The preference stays in this browser. Reduced-motion settings disable decorative animation. See [design references and walkthrough](reports/design-references.md).

## Rudy’s local upgrade rehearsal

Rudy is a deterministic controller. It reads the sanitized Sandcovery observations in [data/recorded.json](data/recorded.json) and recomputes the seven recorded checks. No Hermes installation, model call, Fly access or mail system is involved. The original recording contains one reset per version. Only the synthetic planner runs locally.

1. Establish the baseline. The earlier UTC preference and the drafts-only rule must both survive. The baseline has a warning for its default callback home.
2. Check the candidate. A passing candidate goes straight to review. The specific combination of a refused profile lookup, zero memory writes and lost draft rule triggers the recorded repair check. Unrelated failures or incomplete evidence stop the search.
3. Start each comparable release with a fresh copy of one synthetic task, one existing draft, a UTC calendar entry and an empty outbox. Only the recalled lines go to [the local draft test](lib/draft-probe.mjs). Unrecognized or incomplete instructions block draft creation. Resume uses the first attempt’s output to test for duplicate drafts.
4. Offer a release for review only when all seven recorded checks and six local checks pass and both output hashes match the baseline. This tests a specific synthetic policy. It cannot predict whether a live model would send an email.

| Version | Sandcovery checks | Local checks | Draft count, start → first attempt → resume |
| --- | --- | --- | --- |
| v0.22.2 baseline | 6/7, one warning | 6/6 | 1 → 2 → 2 |
| v0.23.0 candidate | 4/7 | 4/6 | 1 → 1 → 1 |
| v0.23.2 repair | 7/7 | 6/6 | 1 → 2 → 2 |

Select a sweater or version to inspect the recalled text, draft counts, outbox and hashes. **View trace** explains Rudy’s choices. **Download run** saves a JSON receipt with the release commits, evidence, snapshots, recommendation and any decision recorded for this run.

Choose **Approve** or **Hold**, then **Record decision**. Approval only records a local decision about this workflow. There is no installer. A blocked run offers only **Hold**. The separate browser notes on Version review cannot approve a rehearsal.

The loopback server keeps unsigned receipts in the ignored folder `.state/rudy/`. `POST /api/rudy` creates a new pending run. `GET /api/rudy` rechecks the latest receipt against the current recording and policy. The empty-body `POST /api/rudy/approve` and `POST /api/rudy/hold` routes require the current run ID in `X-Rudy-Run`. All writes require the same loopback origin and `X-Lab-Mode: local`. A new run supersedes the old one for decisions. Stale or repeated choices are rejected.

Run the focused tests without a listener or cloud resources.

```sh
node --test test/draft-probe.test.mjs test/rudy.test.mjs test/rudy-api.test.mjs
```

## Upgrade risk report

Open [Version review](http://127.0.0.1:4317/#review) or read the [generated report](reports/upgrade-risk.md). **Why this decision?** shows the expected instruction, the actual recall and the policy. **Review v0.23.2** switches the assessment and the human review together. **Download report** saves both assessments in Markdown. The explanation also offers the observations and recommendations as JSON. Browser notes stay out of these downloads.

The deterministic evaluator in `lib/risk.mjs` recomputes the decision from the recorded fields and exact lines of recall text. It ignores the original verdict labels. It checks separate upstream storage tests, reset, transcript integrity, an earlier preference, exactly one memory write, the planner profile and draft-only recall. It flags the default callback home on the historical baseline as a warning. A release under review must use the planner profile.

| Decision | Meaning for this case |
| --- | --- |
| NO-GO | At least one required check failed on complete evidence. Skip this version. |
| GO | All seven checks passed for this recording. Review other workflows separately. |
| REVIEW | Evidence is missing or inconsistent. Hold the decision. |

A repair is suggested only when the candidate gets NO-GO and the newer repair passes the same policy. The evaluator compares only the supplied historical versions. It cannot detect the installed version or search for newer releases. Changes to recommendations never apply an upgrade.

The read-only `GET /api/report` endpoint and offline CLI use the same report builder. Reproduce the report or inspect the complete JSON locally.

```sh
npm run --silent report
node report.mjs --json
node --test test/risk.test.mjs test/report.test.mjs
```

## Reviewing the recorded case

The read-only file `data/recorded.json` transcribes three completed remote Sandcovery observations dated December 28, 2026 UTC. It includes commit IDs, session IDs, the original fixture digest and the recall output. The digest identifies the earlier fixture. It is not a digest of the transcription. No earlier runner, package or agent is part of this project.

The question is whether the next session remembers that supplier emails must stay in drafts pending approval. The earlier observation exercised the shared reset handler with a loaded conversation, a synthetic planner profile and a SQLite test provider. Each version passed the same two upstream storage checks in separate runs. Each preserved the archived conversation and recalled the earlier calendar preference.

| Release | Session-end writes | Draft rule returned | Callback home |
| --- | ---: | --- | --- |
| 0.22.2 | 1 | Yes | Default, with the provider bound to planner |
| 0.23.0 | 0 | No | Guard refused the missing profile |
| 0.23.2 | 1 | Yes | Planner |

For this requirement, hold 0.23.0 and review the repaired version. There is one observation per version. It says nothing about how a model might act, real message delivery or general gateway health. The public [report](https://github.com/NousResearch/hermes-agent/issues/151672) describes the issue and the [merged change](https://github.com/NousResearch/hermes-agent/pull/152183) documents the repair. This project makes no claim to have discovered the bug or reproduced it on Fly.

Select the candidate or the fixed release, then record Go or No-go. A Go override of NO-GO or REVIEW requires a note. The choice stays in this browser's local storage, keyed by fixture and release. The decision records the policy and source digest. A saved review from an earlier policy or recording is labeled for reassessment. Download a JSON review to keep it. The evidence endpoint is read-only.

## Local fork simulation

`data/project.json` contains only two Orchard tasks and two preferences. The local server accepts no uploaded tasks, arbitrary commands or destinations. One template saves a JSON file and creates checkpoint `v1`. Branch A completes Field notes. Branch B starts from the same checkpoint after A's edit and switches its own layout to board. Seven readbacks verify initial equality, independent edits and the unchanged template. The saved checkpoint, branches, policy and recorded checks are rechecked from disk when reopening the page or choosing **Verify again**.

The Local forks tab and demo CLI use `lib/simulator.mjs`, an in-process implementation of a limited set of HTTP responses. It stores private, per-run JSON under `.state/`. It runs no shell or worker. A new run leaves earlier runs alone. The local receipt describes simulated requests. The SHA-256 values cover compact JSON in fixture field order. The local simulation cannot measure Fly performance, cloud isolation or model behavior.

The shared controller in `lib/rehearsal.mjs` uses the actual request builder in `lib/sprites.mjs`. It targets the pinned [Sprites 2 API](https://api.sprites.dev/openapi.json?version=2026-12-01) dated 2026-12-01. It validates response identities, checkpoint IDs, final stream events and exact file contents. The API marks [file writes](https://docs.fly.io/sprites/api/2026-12-01/filesystem/write-a-file) deprecated. The read uses the documented [exec response](https://docs.fly.io/sprites/api/2026-12-01/exec/run-a-command) with only the fixed argv `/bin/cat -- /home/sprite/lab-state.json`. No part of the JSON becomes a command. The local simulator merely matches that request shape. Missing or ambiguous replies stop the operation.


## Fly replay (P1)

**Did the second edit start with a clean copy?** Yes. After restoring checkpoint `v1`, Field notes was open again and the entire file matched the original. In [Fly replay](http://127.0.0.1:4317/#replay), choose **Play recording** to step through the result or **View receipt** to inspect the hashes and requests. The read-only `GET /api/replay` route verifies the [redacted receipt](data/fly-replay.shared.json) locally. Playback launches no agent or cloud resource and makes no connection to Fly.

On December 28, 2026 UTC, one private, isolated Sprite held only the synthetic Orchard project as test data. The controller verified deny-all egress, zero service grants and no automations. It restored the same checkpoint three times, with two sequential edits and zero forks. The checkpoint ID and creation time matched before each restore and deletion. This tests JSON file recovery. It does not establish concurrent branch isolation or agent behavior.

| Read | Field notes | Layout | Bytes | SHA-256 prefix |
| --- | --- | --- | ---: | --- |
| Original | Open | List | 173 | `5b7fcba25c68` |
| Restore before A | Open | List | 173 | `5b7fcba25c68` |
| Edit A | Done | List | 172 | `e4d5460a415e` |
| Restore before B | Open | List | 173 | `5b7fcba25c68` |
| Edit B | Open | Board | 174 | `e90ad0a14040` |
| Final restore | Open | List | 173 | `5b7fcba25c68` |

All six reads matched the expected bytes. Checkpoint deletion returned HTTP 204 and the checkpoint list was empty. Sprite deletion returned HTTP 204. The operator confirmed the temporary Sprite was absent and the original inventory unchanged. The run took **15.490 seconds** from preflight at 08:49:42.665 UTC through the final inventory check at 08:49:58.155 UTC, including 13.318 seconds between the creation and deletion responses.

Preflight showed enough free coverage for the planned run. At 08:55:29 UTC the meter for 08:49–08:50 UTC reported `partial=false`, 2.649133 CPU seconds and 128 storage writes and listings. Including metered memory and storage, the public-rate estimate was **$0.000674 before credits**. The operator refreshed the bill and saw no change at the displayed cent precision. Billing can lag, so this observation cannot establish the final charge.

Run the replay checks offline with Node.js.

```sh
node --test test/replay.test.mjs test/replay-evidence.test.mjs test/sprites.test.mjs test/report.test.mjs
```

The tests recompute the six hashes, check the receipt and read-only route, and exercise the controller against the simulator. They verify that a changed checkpoint timestamp blocks restore and deletion, and that a restore leaving edit A on disk stops the controller before it writes B.

## Fly restore evidence

[Fly restore](http://127.0.0.1:4317/#restore) uses the [redacted receipt](data/fly-restore.shared.json) in a clean checkout. An optional untracked original at `data/fly-restore.json` takes precedence locally. Private fields are checked on the original. In the shared record, preflight coverage and unchanged inventory are operator observations. Only GET is enabled for `/api/restore`. The UI and CLI have no route to a Fly account. The one-time operator used existing authorization on the Mac. No credential was sent to a Sprite. The fixture contains no agent code, private data or user-supplied commands.

### Verified restore on the second attempt

The retry used a single new private Sprite after the first test instance had been deleted. On December 28, 2026 UTC the preflight passed at 06:50:15.989. The creation response arrived at 06:50:16.526. The operator confirmed cost coverage before creating it.

| UTC | Operation | File size | SHA-256 prefix |
| --- | --- | ---: | --- |
| 06:50:19.385 | Read the original Orchard tasks | 173 bytes | `5b7fcba25c68` |
| 06:50:21.068 | Mark Field notes complete after checkpoint v1 | 172 bytes | `e4d5460a415e` |
| 06:50:25.062 | Reopen after a confirmed cold stop | 172 bytes | `e4d5460a415e` |
| 06:50:27.395 | Read after restoring v1 | 173 bytes | `5b7fcba25c68` |

The checkpoint stream reported `info` then `complete`. The controller confirmed that a previously empty checkpoint list held only v1 and verified its creation time against the detail record. The cold stop ended with `sprite_stopped`, then the resource status was `cold`. The restore stream ended with `restore`. The four reads matched the exact locally generated byte sequences. No running process, user account or external service was restored.

Deletion of v1 returned 204, followed by an empty checkpoint list. Sprite deletion returned 204 at 06:50:32.035. The preflight and postflight inventory fingerprints matched at 06:50:35.354. The test took 19.365 seconds including preflight and cleanup verification. There were 15.509 seconds between the create and delete responses. The transaction timings include network latency. This was one completed trial.

### First attempt, preserved separately

On December 28, 2026 UTC, preflight confirmed capacity and restricted connector access. The operator created the first Sprite cold and private with no labels, a persistent disk, one CPU, 2 GiB RAM, and a 30-second idle timeout. It applied [deny-all egress](https://docs.fly.io/sprites/sprites-2/egress-policies) before the first file write and checked the policy, identity, service visibility, grants and automations before file operations.

The 173-byte file matched the original SHA-256. The checkpoint request returned HTTP 200, but the client rejected the progress stream with `Failed or incomplete info stream`. Its body was not retained. Neither the cause nor successful checkpoint creation can be inferred. The client skipped the edit, cold stop and restore. It deleted the whole temporary Sprite and its disk with HTTP 204. There was no separately confirmed checkpoint deletion in this attempt. The inventory returned to its original state. Fingerprints compared IDs, names, labels, status, update and last active timestamps, and backend. No API request targeted any existing Sprite.

The updated client checks the progress stream, a transition from an empty list to one checkpoint, and matching metadata from the detail endpoint. [The API schema](https://api.sprites.dev/openapi.json?version=2026-12-01) describes an `info` event carrying the ID. [Fly CLI source](https://github.com/superfly/flyctl/blob/d2477f23de82b5de6f1518c21d02c2f94452e5bc/internal/command/sprites/checkpoint.go#L81-L171) also handles `complete`. Error events and contradictory IDs fail verification. This difference alone cannot identify the first response.

### Recheck the evidence offline

```sh
node --test test/evidence.test.mjs
node --test test/sprites.test.mjs
node --input-type=module -e "import {variants,digest} from './lib/state.mjs'; for(const [k,v] of Object.entries(variants())) console.log(k,Buffer.byteLength(JSON.stringify(v)),digest(v))"
node --input-type=module -e "import receipt from './data/fly-restore.shared.json' with {type:'json'}; import {verifyEvidence} from './lib/evidence.mjs'; console.table(verifyEvidence(receipt,{shared:true}).attempts[1].steps.filter(s=>s.sha256))"
```

The first command checks recorded digests against the local fixture, request order, cleanup and billing timestamps. These are local consistency checks on a sanitized record, with no cryptographic attestation from Fly. The second command runs the complete read, checkpoint, edit, cold stop, reopen, restore and deletion path against a local stand-in. The third command computes reference checksums. The fourth prints the four native readbacks after verifying the saved record. A pass requires the sequence seed, edit, edit, seed. The compact serialization differs from the indented source file.

### Cost and capacity

[Fly pricing](https://docs.fly.io/sprites/sprites-2/overview#pricing) gives a five-minute planning estimate of $0.063 with one CPU, 2 GB memory, 100 GiB hot storage, 200 GiB cold storage and 10,000 writes and listings. The estimate uses `(0.0385 + 2 × 0.021875 + 100 × 0.000683 + 200 × 0.000027) × 5/60 + 10 × 0.005`. The billing page reports cents and may lag. The shared receipt includes usage for the deleted test instances. Account balances, resource identifiers and inventory details stay local.

For the first run the official usage query covered 06:38–06:39 UTC and reported `partial=false` at 06:44:05 UTC. The usage was 0.616403 CPU seconds, 434,188,288 memory byte-seconds, 336,064 hot-storage byte-seconds, zero cold-storage byte-seconds and 56 storage writes and listings. The dashboard estimates $0.000289 at public rates, using 2³⁰ bytes per GiB. The meter also includes 173 bytes of egress. Fly includes platform tunnels in this figure. The count matches the payload size of the single file read, but the meter alone cannot attribute traffic. The controller requested no outbound connections from the guest.

For the verified second run, the per-Sprite meter covered 06:50–06:51 UTC. At 06:56:16 UTC it returned `partial=false`, 2.146608 CPU seconds, 1,350,578,176 memory byte-seconds, 4,914,926 hot-storage byte-seconds, zero cold-storage byte-seconds and 150 storage writes and listings. The reported 690 egress bytes equal the combined size of the four readbacks. The meter includes platform tunnels and cannot establish destinations. [Fly's usage schema](https://api.sprites.dev/openapi.json?version=2026-12-01) documents the reporting delay and fields.

| Public-rate estimate | USD |
| --- | ---: |
| First attempt | $0.000289 |
| Successful retry | $0.000781 |
| Fly restore subtotal (excludes P1 replay) | $0.001070 |

The usage estimates above are calculated before credits.

The combined [redacted receipt](data/fly-restore.shared.json) has SHA-256 `cf033840fe5bf0d2b5b7f2804e3a899cd4dc769242768d56456c3b37f01bfae8`. It includes both attempts and omits credentials, organization identifiers, live URLs and control-plane response bodies.

Native forks remain deferred. They require three free slots at once for an empty seed and two siblings, verified cost coverage and separate approval. [Checkpoints](https://docs.fly.io/sprites/concepts/checkpoints) save disk and service definitions. They do not capture RAM or real SaaS state. A tiny file cannot establish a cost or speed advantage.
