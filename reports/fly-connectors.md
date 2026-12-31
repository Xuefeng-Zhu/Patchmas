# How Rudy found the repair and archived the evidence

[Evidence guide](README.md) · [First private rehearsal](fly-p2.md) · [Connected walkthrough](fly-p3.md)

**Skip v0.23.0. Review v0.23.2 for the drafts-only workflow.** The [linked rehearsal](../data/fly-connectors.shared.json) finished on December 31, 2026 at 05:17:49 UTC. No approval, installation, model inference or email send took place. This was a live Fly run of the synthetic planner with recorded inputs. The [one historical Hermes reset per release](../data/recorded.json) was recorded on Sandcovery. No Hermes runtime was executed on Fly.

| UTC | Observed event |
| --- | --- |
| 05:16:29 | Rudy checked the merged status of [PR 152183](https://github.com/NousResearch/hermes-agent/pull/152183) via GitHub. Inclusion in a particular release remains unverified. |
| 05:17:11 | The isolated worker restored checkpoint `v1` for the baseline. Draft count went from 1 to 2 and stayed at 2 after resume. |
| 05:17:19 | After the second restore, the candidate had no draft-only instruction. It made no new draft. The recorded checks flagged the memory write, profile and rule. |
| 05:17:22 | Pinecone returned the recorded profile refusal as the top match among four cases. The cosine score was 1.0. Rudy validated the match and requested the repair task. |
| 05:17:28 | The repair started at the same checkpoint. The worker passed all six synthetic checks. The result and repeat hashes matched the baseline. All three outboxes stayed empty. |
| 05:17:37–44 | The fourth restore recovered the seed. The owner deleted the temporary worker with its checkpoint, then verified only Rudy remained. |
| 05:17:49 | Box metadata matched the new 1,682-byte report. The private review page showed the same filename and checksum, with the decision still pending. |

The score measures similarity of the check failures. It is not a probability that an upgrade is safe. The comparison covers just this scenario and a single checkpoint.

## Which report did Box store?

On December 31, 2026 at 05:13:19 UTC, Rudy exported a 1,580-byte summary of the [earlier P2 run](../data/fly-p2.shared.json) to the private Box folder `Patchmas Rehearsals`. Its [detached receipt](../data/fly-p2-box.shared.json) belongs to that original run. Pinecone had no part in the earlier recommendation.

The second file is `patchmas-5af681c7-3288-480a-b149-af985a0e5643-report.json` in that same folder. No public link was created.

| Evidence | SHA-256 |
| --- | --- |
| Linked run receipt | `8b3b6821a1d4f510ac59df306978b70dc7322f6d800322b5e1b1fe38ed9745c4` |
| Box report for the linked run | `6754125a8e4bbdb3147af2e0c341556c390830a9b50c00a201a0655d36c1f2a5` |
| Pinecone catalog | `b298a5a18af9d12253eb7342c3354252dee228ea2e0d38606d9bc2ccaa24a1c0` |
| Controller bundle manifest | `cd269d92740d142e112fdc266f907b6e58e5e01096c251567b6cfc6428c90444` |
| Worker bundle manifest | `95051fe03753286736b26a37cdbda0ac872c86220886e133d4d8060c6bd0f415` |

Verify both archived copies and the order of events offline with `node --test test/connector-receipt.test.mjs`. Use `npm test` for the full suite, including simulated failure paths. Neither command calls a cloud service.

The post-run inventory showed one private Sprite, `patchmas-rudy`. Both reused connectors had `allow_all=false` and one matching Sprite each. The worker had zero connector access and no service grants.

## Which services could each Sprite reach?

Only the controller uses [Fly's connector gateway](https://fly.io/sprites/ecosystem/). The two reused connections require the name prefix `patchmas-rudy` and the label `patchmas-rudy-only`. The existing GitHub connector has its own label. The owner guard checks the immutable Sprite ID, exact labels, allowed providers, empty service grants, private access, spend limit and deny-all Internet policy. Keep these labels off workers and clones. The application limits its own routes and payloads. The providers' underlying account permissions may be wider. There are no API keys in the controller or worker bundle.

The one-time setup command `node fly/deploy.mjs "$RUDY_ID" --create-starter-index` created `patchmas-cases`. The separate command `node fly/deploy.mjs "$RUDY_ID" --prepare-catalog` upserted four 8-dimensional cosine vectors into `patchmas-regressions-b298a5a18af9d122` and started an investigation. No hosted embeddings are used. Rehearsals only query this namespace. Never repeat index creation on the existing project.

Each vector encodes seven possible failed checks and the recorded profile refusal. The catalog contains one historical pattern and three synthetic alternatives. A matching score identifies a test to try. Rudy rechecks the IDs, metadata, expected cosine scores, exact recorded failures and worker output before releasing the repair task. A missing case, inconsistent score or unexpected response stops the run. This tiny curated catalog demonstrates the retrieval path. It does not measure search quality or show that a vector database is necessary for four cases.

### Reproduce the workflow

Use the [owner guide](../OPERATIONS.md#one-click-fly-rehearsal) for the current launch and cleanup steps. Launching a new connected rehearsal changes the pending review and writes a new private report. For a read-only demonstration, [replay the connected run](https://patchmas-demo-b6wgc.sprites.app/replay).

### What the archive verifies

The Box file is a projection of the evidence. It excludes the original instructions, draft contents, user notes, credentials, provider identifiers and worker ID. Verification compares the filename, parent, byte count and SHA-1 from [Box file metadata](https://developer.box.com/reference/get-files-id/) against the uploaded bytes. The owner separately recomputes SHA-256. These are unsigned application receipts. They cannot prove the remote file remains unchanged after verification.
