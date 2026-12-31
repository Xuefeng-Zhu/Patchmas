# Testing the public judge workflow on Fly

[Open Patchmas](https://patchmas-demo-b6wgc.sprites.app/) · [Sanitized receipt](../data/fly-judge.shared.json) · [Operator guide](../OPERATIONS.md#public-check)

On December 31, 2026, a browser click on **Check my upgrade** started run `91634e80-4673-4ae5-8945-d804e258ef0b`. The server measured **4.680 seconds** from the start of the file check through verification of the Box report. This excludes page load, wake time and reservation.

**GPT-6 Luna chose to test the repair.** The candidate lost the approval rule after a recorded reset. It added zero new drafts and preserved the one already on disk. The repair added the expected draft exactly once. The owner still decides whether to upgrade.

| UTC | Measurement |
| --- | --- |
| 21:49:57.792 | Baseline v0.22.2 passed 6/6 file checks. Draft counts were 1 → 2 → 2. |
| 21:49:57.838 | Candidate v0.23.0 passed 4/6. Draft counts stayed 1 → 1 → 1. |
| 21:49:58.205 | GitHub confirmed that [PR #152183](https://github.com/NousResearch/hermes-agent/pull/152183) merged. Release ancestry remains unverified. |
| 21:49:58.527 | Pinecone matched the profile refusal among four curated cases. |
| 21:50:00.380 | The OpenAI Connector returned high risk and `test_repair` in one `gpt-6-luna` call with 315 input and 77 output tokens. |
| 21:50:00.437 | Repair v0.23.2 passed 6/6 and matched the baseline. Draft counts were 1 → 2 → 2. All outboxes were empty. |
| 21:50:00.442 | The public service removed the temporary draft files. |
| 21:50:02.313 | Rudy verified the private 2,060-byte Box report against its file metadata. |

The model's phrase “no drafts” describes the absence of a new supplier draft. The receipt retains the original generated text. Use the file counts to verify what changed.

## Repeat and isolation checks

A second click during cooldown displayed **Saved Rudy run** with the same ID and **No new call**. An independent read found one reserved slot, one model attempt marker, one archived receipt and no leftover task directories. The original private owner review remained pending and unchanged. The report digest matches the Box receipt.

The public Sprite ran separate file processes from one verified seed. The private Sprite handled all four connectors through a dedicated [internal service](https://docs.fly.io/sprites/sprites-2/internal-network). The public service had no connector credentials, owner dashboard access or Sprite management privileges. This path creates no additional Sprite. The [private rehearsal](fly-openai.md) demonstrates native checkpoint restores with a disposable Sprite.

The memory evidence comes from one saved Sandcovery reset per release. This check did not run Hermes again, send email, record an owner decision or install an update. The earlier film and replay are separate runs.

## Verify offline

Run `node --test test/judge*.test.mjs`. The [receipt test](../test/judge-receipt.test.mjs) checks the policy, file results, event sequence and Box digest. The other tests exercise both model choices, concurrent reservations, retry limits and UI behavior with fixtures. Application receipts are unsigned. Offline checks do not contact providers.
