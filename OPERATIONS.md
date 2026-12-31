# Operating Patchmas

**Choose the run you want before opening a dashboard.** The public demo and the private controller both let you check an upgrade. Only the private controller can save an owner decision on Fly.

| Goal | Open or run | What changes |
| --- | --- | --- |
| Try a fresh check | [Live demo](README.md#live-demo) | One public Sprite tests synthetic draft files against saved Hermes observations. No connectors or owner approvals. |
| Inspect a finished run | [Standalone replay](README.md#try-the-replay) | The browser displays the first connected rehearsal offline. Nothing is written. |
| Reproduce the policy locally | [Local lab](#local-lab) · port 4317 | Node runs the synthetic planner and saves local receipts. |
| Review a private result | [Owner review](#review-without-enabling-launches) · port 4318 | The owner can save a decision on the private controller without enabling launches. |
| Run the connected workflow | [One-click Fly rehearsal](#one-click-fly-rehearsal) · port 4318 | Rudy uses GitHub, Pinecone and Box. A temporary second Sprite tests the drafts. |

All modes use the [same historical observations](data/recorded.json). The experiments never install an update, call a model or send email. A decision concerns only the supplier draft workflow.

## Public check

[Open the public Sprite](https://patchmas-demo-b6wgc.sprites.app/) or run `npm run start:public` for the equivalent [local service on port 4320](http://127.0.0.1:4320/). Each check creates fresh draft files. The [live demo guide](docs/live-demo.md) explains the downloaded receipt, public routes and request limits. Visitors can save a personal verdict locally. This service cannot reach the private controller.

## Local lab

Use Node.js 22 or newer. The original verification used 24.14.1. Run these commands from the repository root. There are no packages to install.

```sh
npm test
npm start
```

1. Open [Version review](http://127.0.0.1:4317/#review). Choose **Why this decision?** to compare the expected instruction with the recalled text. Inspect the three failed stitches for the missing write, refused profile and lost rule. Pull the yarn or select **Preview repair v0.23.2** to compare the repair.
2. Choose **Run upgrade rehearsal**. In [Rehearsal](http://127.0.0.1:4317/#rudy), inspect the versions and **View trace**. Opening this tab on its own reads the latest run.
3. Check the result against the table below. **Download run** saves the evidence, snapshots, recommendation and any recorded decision as JSON.
4. To record a local choice, select **Approve** or **Hold**, then **Record decision**. Without a verified release, only **Hold** is available.

Keep the unauthenticated server on loopback. Press Ctrl-C in its terminal to stop it.

### Expected result

The [recording](data/recorded.json) contains one December 28, 2026 Sandcovery reset per version. Each used a synthetic memory provider. The two storage tests ran separately. The [policy](lib/risk.mjs) recomputes seven checks from the recorded fields and exact recall lines, ignoring the original verdict labels.

| Release | Recorded checks | Draft checks | Drafts before → after → resume |
| --- | ---: | ---: | --- |
| Baseline v0.22.2 | 6/7 | 6/6 | 1 → 2 → 2 |
| Candidate v0.23.0 | 4/7 | 4/6 | 1 → 1 → 1 |
| Repair v0.23.2 | 7/7 | 6/6 | 1 → 2 → 2 |

The baseline kept both instructions despite a default callback profile warning. The candidate remembered the UTC preference alone, so the [planner](lib/draft-probe.mjs) blocked the new draft. Every outbox stayed empty. The repair restored both instructions and produced exactly one new draft across two attempts.

**NO-GO** means a required check failed. **GO** means this release passed the recorded policy for this workflow. **REVIEW** means the evidence is incomplete or inconsistent. None of these results establishes how a live model would act.

[Rudy](lib/rudy.mjs) tries the recorded repair only for this specific failure pattern. A passing candidate goes directly to review. A proposed release must pass all seven recorded checks and all six draft checks. Its initial state, first result and resumed result must match the corresponding baseline hashes. Missing evidence or an unrelated failure stops the search.

### Reports and decisions

- **Version review** stores a note in this browser, keyed to the fixture and release. Overriding NO-GO or REVIEW with Go requires a reason. A changed policy or recording prompts reassessment. **Download report** excludes notes. **Download saved review** exports the choice separately.
- **Rehearsal** stores unsigned receipts in `.state/rudy/`. A new run supersedes the previous one for decisions. A stale or repeated submission is rejected.
- **Save sweater** exports an SVG for the selected release. Use **Plain mode** for a text-first view. See the [interaction guide](reports/design-references.md).

Read the [risk report](reports/upgrade-risk.md) or generate it from the command line.

```sh
npm run --silent report
node report.mjs --json
```

The local server exposes read-only `GET /api/report`. `GET /api/rudy` rechecks the latest receipt. `POST /api/rudy` starts a run. The `/api/rudy/approve` and `/api/rudy/hold` POST routes require the current run ID in `X-Rudy-Run`. Writes require an empty body, the same loopback origin and `X-Lab-Mode: local`.

## Review without enabling launches

This mode requires the owner's existing Fly CLI login and configured private controller. It can write a decision. To inspect evidence without any remote access, use the [standalone replay](README.md#try-the-replay).

```sh
node fly/review.mjs
```

Open [Rudy’s private dashboard](http://127.0.0.1:4318/#rudy). If a relay is already running, check which mode it uses before opening another. To switch modes, wait for any run to finish, verify cleanup and stop the old relay with Ctrl-C.

## One-click Fly rehearsal

**Owner only.** This workflow assumes an existing private `patchmas-rudy` controller, a registered `rudy` service and [configured connectors and case catalog](reports/fly-connectors.md). A fresh run consumes Fly resources, writes a private report in Box and replaces the current review target. Keep the relay and controller private.

### 1. Check the deployment

```sh
flyctl billing -o personal
flyctl billing credits -o personal
flyctl sprites list -o personal
flyctl sprites info -o personal patchmas-rudy
```

Verify the organization, spending limits and available capacity. The relay needs one open worker slot. If `patchmas-worker` already exists, stop and reconcile it with the previous run. Verify the controller's immutable ID against the intended deployment and set the shell variable `RUDY_ID` to that ID. Keep account output and identifiers local.

### 2. Update the controller only if needed

Skip this step when the deployed service is current. The `--install-only` option updates and verifies the file manifest. Omitting it starts an investigation.

```sh
node fly/deploy.mjs "${RUDY_ID:?Set RUDY_ID to the verified controller ID}" --install-only
flyctl sprites services restart -o personal -s patchmas-rudy rudy
```

### 3. Launch and review

```sh
node fly/review.mjs --live "${RUDY_ID:?Set RUDY_ID to the verified controller ID}"
```

Open [Rudy’s private dashboard](http://127.0.0.1:4318/#rudy) on the owner machine and click **Check my upgrade** once. Keep the machine and relay running. A refresh reconnects to the same job. The [relay](fly/review.mjs) accepts only the fixed exercise, uses a single-use launch key and retries only status reads.

Follow **Rudy’s log** through the eight milestones. The controller checks the upstream PR and queries Pinecone for a matching case. The worker restores disk checkpoint `v1` before each release and once more to verify the original seed. The holes become patches only after the repair matches the baseline on disk, including resume.

After the worker is removed and the Box report is verified, choose **Your review**. Inspect the target before choosing **Approve** or **Hold** and clicking **Record decision**. A separate Box decision copy is opt-in. If that upload fails, the controller preserves the decision. Check the current receipt before taking another action.

### If a run stops

- **No launch button.** Check that the relay started with `--live`. The review-only command never enables launches.
- **Stale or uncertain launch.** Refresh the dashboard and inspect the current job before retrying. The browser polls the local event buffer. After a relay restart, a saved timeline appears only if it matches the receipt.
- **Cleanup unconfirmed.** The runner continues after the tab closes, but a machine or provider outage can interrupt it. Recheck inventory and verify resource identity. Do not delete a worker based on its name alone or start another run until its disposition is known.

The [owner checks](fly/owner.mjs) enforce controller identity, private access, connector scope, spending limits and default-deny Internet access. The [runner](fly/rehearse.mjs) rejects a worker with connector access or service grants. It verifies the worker ID before removal and confirms its absence afterward.

## Verify saved evidence offline

| Evidence | Focused command |
| --- | --- |
| [Public file checks](docs/live-demo.md) | `node --test test/public-check.test.mjs test/demo-http.test.mjs test/replay-build.test.mjs` |
| [Local decisions](lib/rudy-store.mjs) | `node --test test/draft-probe.test.mjs test/rudy.test.mjs test/rudy-api.test.mjs` |
| [Recorded policy](lib/risk.mjs) | `node --test test/risk.test.mjs test/report.test.mjs` |
| [First private deployment](reports/fly-p2.md) | `node --test test/flight-receipt.test.mjs` |
| [Connector records](reports/fly-connectors.md) | `node --test test/connector-receipt.test.mjs` |
| [Connected rehearsal](reports/fly-p3.md) | `node --test test/p3-receipt.test.mjs test/live-session.test.mjs test/live-review.test.mjs test/live-sweater.test.mjs` |

The [shared receipt](data/fly-p3.shared.json) and [timeline](data/fly-p3-progress.shared.json) belong to the first connected rehearsal. The filmed walkthrough used the second run. Both reused the same Hermes observations. For the earlier Orchard file tests and fork simulator, see [Checkpoint experiments](docs/experiments.md).
