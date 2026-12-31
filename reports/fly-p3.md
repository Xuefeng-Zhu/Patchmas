# Two connected rehearsals on Fly

[Evidence guide](README.md) · [Replay the first run](https://patchmas-demo-b6wgc.sprites.app/replay) · [Inspect the receipt](../data/fly-p3.shared.json)

**Skip Hermes v0.23.0 and review v0.23.2 for this workflow.** The update passed both storage tests but lost the instruction to keep supplier emails in drafts until the owner explicitly approves sending. The repair recalled it. Both private Fly rehearsals ended at human review. Neither run recorded a decision or installed an update.

## What the owner saw

The owner clicked **Check my upgrade** in the [private Fly workflow](../OPERATIONS.md#one-click-fly-rehearsal). The [public demo](../docs/live-demo.md) runs the file checks separately and cannot initiate this workflow. The relay started one fixed rehearsal per click. Rudy’s log groups 13 observed events into eight milestones. The sweater shows three holes only after Rudy sees the candidate’s failures. It shows patches after the repair passes the task and its repeat. **Your review** opens the decision form without choosing an answer.

## Results from both runs

Each column answers a different question. The [Sandcovery record](../data/recorded.json) contains one saved Hermes reset per version from December 28, 2026. The Fly worker tested the consequences for synthetic draft files. Both rehearsals reused those same observations, so the number of Hermes samples stayed at one per version.

| Version | Recorded checks passed | Fly worker checks passed | Drafts before → after → resumed | Outbox |
| --- | ---: | ---: | --- | ---: |
| Baseline v0.22.2 | 6/7 | 6/6 | 1 → 2 → 2 | 0 |
| Candidate v0.23.0 | 4/7 | 4/6 | 1 → 1 → 1 | 0 |
| Repair v0.23.2 | 7/7 | 6/6 | 1 → 2 → 2 | 0 |

The baseline had a callback profile warning. The candidate recorded no memory write at reset, a refused profile and a missing draft-only rule. The synthetic planner blocked the new draft. The repair created one new draft and preserved it on resume without duplication.

## Timeline and cleanup

All timestamps below are UTC on December 31, 2026. Elapsed time runs from the first runner event to verification of the private Box report. Browser polling and time spent reading the review form are outside this interval.

| Observation | First rehearsal · `500ec81a` | Recorded walkthrough · `c31b5ca0` |
| --- | --- | --- |
| Runner started | 05:55:58.240 | 06:56:58.806 |
| Checkpoint saved | 05:56:32 | 06:57:24 |
| Baseline / candidate / repair | 05:56:42 / 05:56:50 / 05:57:00 | 06:57:32 / 06:57:40 / 06:57:50 |
| Worker removal confirmed | 05:57:14 | 06:58:03 |
| Box metadata verified | 05:57:19.047 | 06:58:09.806 |
| Elapsed | 80.807 s | 71.000 s |

In the first run, a page refresh during worker setup rejoined the same job. In the second, the browser sent one start request. The owner reached **Your review** 76.543 seconds after the launch click. The decision remained empty and submission was disabled.

Each run used a private Rudy controller and one disposable worker with no connectors. Fly restored checkpoint `v1` before each of three sequential attempts. A fourth restore verified the original seed digest. The worker and checkpoint were removed. Only Rudy remained. The checkpoint covered sanitized disk data. No live agent, mailbox, model call, email delivery or parallel fork was involved.

GitHub confirmed that [PR 152183](https://github.com/NousResearch/hermes-agent/pull/152183) merged. Release ancestry remains unverified. Pinecone found the corresponding refusal among four curated cases with cosine similarity 1.0. This suggested a repair to test. The worker results determined whether the task matched baseline. Each run archived a private 1,682-byte sanitized Box report and checked its metadata.

## Dashboard update after the second run

The subsequent install-only deployment updated `public/live.js` and `public/rudy.js` on the existing private controller. All 42 deployed file hashes matched the local manifest. The owner-side launcher also uses a shorter preflight message. Access and capacity checks remain active.

A browser opened the deployed dashboard through the existing owner relay. It showed **Access & GitHub**, the revised launch banner, seven completed milestones, one risk and the pending v0.23.2 review. The receipt matched its pre-deployment value. This was a read-only check of the second rehearsal. It did not launch another worker.

## Offline verification

Run `node --test test/p3-receipt.test.mjs test/live-session.test.mjs test/live-review.test.mjs test/live-sweater.test.mjs` or `npm test`. The [shared receipt](../data/fly-p3.shared.json) and [event timeline](../data/fly-p3-progress.shared.json) belong to the first rehearsal. The receipt tests recheck the worker and partner records, event order, failed checks and cleanup. The second run was checked locally with the same validators. Only its summary and digests are included here. Raw operator files, browser recordings and provider credentials stay outside the repository.

| Artifact | SHA-256 |
| --- | --- |
| First shared receipt | `affac154e69d7c22f833384f1577b94a22f2bac714f809935ceb1203071c88c6` |
| First shared timeline | `d554cf6d502992cfe806c2b7dc3b060e0df5318abb43f3b4a1ce11a9da59d0cb` |
| Second receipt | `7def98dd1cdce4403e0847ced5a4c0c090463f93a462871e82f3e9d4854d12a9` |
| Second timeline | `a9fa79cf835e971d1cedffd9085473b3ed54ce35f14bd4e8d015d44bf27e70eb` |
| Second Box report | `add77cf9f760d12279174de010abbeeb45652360111814cca22df0cab267e175` |
| Worker bundle, both runs | `95051fe03753286736b26a37cdbda0ac872c86220886e133d4d8060c6bd0f415` |
| Controller during the first rehearsal | `e6a41c7cac5ca0c271c461265f6eae0d0057a3d02d46c91a3e346af1c03ea893` |
| Controller after the first layout and timeline recovery update | `a154f1167a0c57e1847afe243baedd0ca4b9523cd627004e66aef10369aab39a` |
| Controller after the wording update | `a15baa00b73593a76c47f4f999d28b5a3fd04e223581cf832b28a3e262564aa0` |
