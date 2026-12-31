# First private rehearsal on Fly Sprites

[Evidence guide](README.md) · [Next experiment with Pinecone and Box](fly-connectors.md)

This December 31 experiment established the two-Sprite workflow using GitHub alone. For the current setup, see the [operator guide](../OPERATIONS.md#one-click-fly-rehearsal).

Rudy recommended skipping v0.23.0 and reviewing v0.23.2 for the supplier draft workflow. Run `2c0a04f1-a2cd-4190-b91f-6033c52b9cb5` reached human review on December 31, 2026 at 04:51:24 UTC. The [saved receipt](../data/fly-p2.shared.json) is a snapshot before approval. The live decision stays on the controller.

## What ran

* **Rudy** ran the rule-based investigation and the private dashboard on `patchmas-rudy`. One existing [GitHub connector](https://docs.fly.io/sprites/sprites-2/connectors) was available through the Sprite's label. The application only reads the public [repair PR #152183](https://github.com/NousResearch/hermes-agent/pull/152183). It checks the repository, PR number, merged status and merge SHA before proceeding. The credential stays with Fly. The existing connector's underlying authorization was unchanged.
* **Worker** ran only the two synthetic input variants on `patchmas-worker`. It had no connectors, automations or service grants. Both Sprites used deny-all Internet egress. Only Rudy used the internal connector gateway. The worker received four files with fixed data and task logic. No history, credentials, agent runtimes or free-form instructions were transferred to it.
* **The owner CLI on the Mac** handled resource creation, checkpoint restores, message transport and cleanup with an existing login. Rudy picked each task and checked the worker's response against a deterministic expectation before selecting the next step. The worker cannot provision another Sprite. A new rehearsal requires the owner CLI. Opening the dashboard never starts one.
* **GitHub evidence** confirmed the PR was merged at `bdcd551b643e615e3f442e7b194107e5d53aaacf`. The gateway rejected an additional Compare request with HTTP 400. That operation was removed. Release ancestry remains unverified. No connector permissions were expanded.
* **Behavior evidence** comes from [one historical Sandcovery reset per version](../data/recorded.json). Rudy mapped the saved recall to UTC alone or UTC plus the drafts-only rule. The worker exercised a synthetic planner on disk. It did not execute Hermes, a model, a real mailbox or a live user workflow.

| Recorded input | Sandcovery checks | Synthetic worker checks | Drafts before → after → resume | Outbox |
| --- | --- | --- | --- | --- |
| v0.22.2 baseline | 6/7 plus callback warning | 6/6 | 1 → 2 → 2 | 0 |
| v0.23.0 candidate | 4/7 | 4/6 | 1 → 1 → 1 | 0 |
| v0.23.2 repair | 7/7 | 6/6 | 1 → 2 → 2 | 0 |

## Recheck

```sh
node --test test/flight-receipt.test.mjs
npm test
```

The worker restored checkpoint `v1` before each input. A marker prevented reuse of an already-tested disk even when the candidate left the data unchanged. A fourth restore removed the marker and recovered the seed byte for byte. The worker and checkpoint were deleted. Inventory confirmed only Rudy remained. The tests recompute the synthetic states, disk hashes, chronology and handoff. The receipt is an unsigned application record.

| Item | SHA-256 |
| --- | --- |
| Controller file manifest | `cf69fb3527925ce846c2d6f7f3808ce0af64fd0e7cc45c44ca64cc4d15e65240` |
| Worker file manifest | `95051fe03753286736b26a37cdbda0ac872c86220886e133d4d8060c6bd0f415` |
| Original and restored seed | `e3e2e8c5b608d24ef60ba5d32e7a3e0ddb6dc3c8422f7944c03913b662b8ff49` |
| Baseline and repair after both attempts | `4d6b9cd3745fa8d2ca74720adbe874c688c3b544df70501c12f2887f06b38166` |
| Saved receipt | `07382b617249e17eeec3dd0dd04eae2f2830571c989c2f484f93913fabfde30e` |

## Environment and lifecycle

The owner used Node.js 24.14.1 and flyctl 0.5.42. The controller ran its preinstalled Node.js 26.10.0 on loopback port 4318. No public HTTP endpoint was enabled on the controller. Both instances had a 25-cent monthly spend limit.

For read-only access to a saved result, use the [shared receipt](../data/fly-p2.shared.json). The [owner review bridge](../OPERATIONS.md#review-without-enabling-launches) can record decisions and must stay private.
