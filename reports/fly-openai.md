# OpenAI planning on the private Rudy Sprite

[Evidence guide](README.md) · [GPT-6 Luna receipt](../data/fly-luna.shared.json) · [GPT-5.4 mini receipt](../data/fly-openai.shared.json) · [Owner instructions](../OPERATIONS.md#private-openai-planning)

**Skip v0.23.0 and review v0.23.2 for the supplier draft workflow.** [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) chose to test the repair. The separate worker reproduced the baseline result, and Rudy handed the verified report to the owner. No decision was recorded or upgrade applied. All runs below took place on December 31, 2026. Times are UTC.

The candidate passed both storage checks, but after the recorded reset its callback profile was unresolved, no memory write occurred, and the approval rule was missing. The synthetic task blocked the new draft. Rudy had to decide whether the case justified trying a repair or needed a human to investigate first.

## GPT-6 Luna

The [third Luna run](../data/fly-luna.shared.json) completed in **74.979 seconds** from the first relay event through archive verification. The private controller made one OpenAI Connector request with `gpt-6-luna` (315 input tokens, 70 output tokens). It sent check results, counts and the matched case. The model had no tools and could only choose to test the pinned repair or stop for review.

| Version | Saved Hermes checks | Fly task checks | New drafts | Extra drafts on resume | Outbox |
| --- | --- | --- | --- | --- | --- |
| v0.22.2 baseline | 6/7 pass, 1 warning | 6/6 | 1 | 0 | 0 |
| v0.23.0 candidate | 4/7 pass | 4/6 | 0 | 0 | 0 |
| v0.23.2 repair | 7/7 pass | 6/6 | 1 | 0 | 0 |

The seed already held one unrelated draft. Luna's phrase “no drafts or mail” refers to the candidate creating **zero new drafts**. The disk checks confirm that the existing draft survived every attempt.

| UTC | Observation |
| --- | --- |
| 20:17:38 | The owner launched the private rehearsal from the terminal. |
| 20:17:51 | GitHub confirmed [PR #152183](https://github.com/NousResearch/hermes-agent/pull/152183) merged. Its inclusion in the release remains unverified. |
| 20:18:09 | The worker had no connectors or service grants. It saved checkpoint `v1` with the synthetic draft files. |
| 20:18:17 | The baseline added one draft and preserved it on resume. |
| 20:18:23 | The candidate started from the same disk digest. It failed the instruction and draft checks. |
| 20:18:25 | Pinecone matched `recorded-profile-refusal` among four curated cases. |
| 20:18:26 | Rudy validated Luna's `high` risk and `test_repair` action. |
| 20:18:32 | The worker restored the same checkpoint for v0.23.2. |
| 20:18:35 | The repair matched the baseline disk digest both before and after resume. |
| 20:18:43 | The fourth restore recovered the original seed digest. |
| 20:18:48 | The relay confirmed the temporary worker and its checkpoint were removed. |
| 20:18:53 | Rudy verified the 1,886-byte private Box report and left the decision pending. |

An independent inventory check found only `patchmas-rudy` and `patchmas-demo`. The private API returned the same receipt as the owner relay. The browser showed **Awaiting human review** for v0.23.2 (`ae2a81cc`) with neither decision selected.

The successful run used the [revised planner](https://github.com/Xuefeng-Zhu/Patchmas/blob/3ef5c7a7b1a0916693ff3bba3cc96c168dbc06d5/lib/planner.mjs). The owner invoked `node fly/rehearse.mjs "${RUDY_ID:?}" --live --openai` after [preflight](../OPERATIONS.md#private-openai-planning). To check that run without starting another one, use `node --test test/planner-receipt.test.mjs`. The shared JSON contains the sanitized timeline and digests. The smaller Box document omits the generated explanation.

### Earlier Luna attempts

The first two attempts stopped before a validated plan. Both skipped the repair, removed the temporary worker and preserved the prior verified report. The observations below come from the owner relay log and controller attempt markers.

#### First attempt

| UTC | Observation |
| --- | --- |
| 20:00:36 | The temporary worker saved the clean seed without connector access. |
| 20:00:51 | The baseline passed. Rudy requested the candidate on the same checkpoint. |
| 20:01:02 | The controller recorded the single-use request marker for `gpt-6-luna` after the Pinecone lookup. |
| 20:01:15 | The relay confirmed removal of the temporary worker and checkpoint. |

The original error handler discarded the response status. The marker establishes an attempt only. The cause and billable usage remain unknown. Updated diagnostics distinguish transport, HTTP, response and validation errors while omitting provider messages and prompts.

#### Diagnostic run

| UTC | Observation |
| --- | --- |
| 20:05:38 | A fresh worker saved the same seed without connectors or service grants. |
| 20:05:50 | The baseline matched the first run. The relay requested the candidate. |
| 20:05:58 | Rudy reserved its single Luna request after validating the candidate and the Pinecone match. |
| 20:06:08 | The relay verified removal of the worker. A separate inventory check found only the private controller and the public demo. |

The connector returned a completed response with 298 input and 95 output tokens. Rudy decoded the JSON, then rejected the plan during local validation. The diagnostic did not retain the generated text or identify which field failed. Neither a release recommendation nor a new Box report was produced.

### What changed after the diagnostic run

The original schema accepted independent risk and action fields. That allowed combinations the controller would reject. It also left the summary unrestricted. The revised schema encodes three possible outcomes, limits the explanation to a short single line, and distinguishes outcome failures from summary failures. These changes address gaps between the schema and the validator. The exact cause of the rejected response remains unknown.

The [offline tests](../test/planner.test.mjs) exercise all three outcomes, reject other models and invalid summaries, and ensure a failed attempt cannot automatically repeat. The successful run above used this schema.

Separately, a [relay regression test](../test/planner-relay.test.mjs) reproduced a display error with synthetic events. The owner relay could mark an uncertain risk paired with a repair request as complete. The controller already rejected this pair. The relay now rejects it too, while still accepting an uncertain result that stops for review. Both completed runs were replayed through the updated relay offline.

## GPT-5.4 mini

The [completed run](../data/fly-openai.shared.json) used the OpenAI Connector once. GPT-5.4 mini classified the candidate as **high risk** and chose **test the repair**. The worker then verified v0.23.2. The owner did not approve an upgrade.

| UTC | Observation |
| --- | --- |
| 19:45:57 | GitHub confirmed that the upstream PR merged. The release ancestry remains unverified. |
| 19:46:23 | The baseline created exactly one additional draft and preserved it on resume. |
| 19:46:30 | The worker restored the same seed for v0.23.0. The task failed two of six checks. |
| 19:46:36 | After a verified Pinecone match, the model selected `test_repair`. The private controller validated the structured response before returning the next task. |
| 19:46:42 | The worker restored the seed for v0.23.2. The repair passed all six checks and matched the baseline after resume. |
| 19:46:53 | The fourth restore reproduced the original seed digest. |
| 19:47:00 | Fly inventory confirmed removal of the temporary worker and its checkpoint. |
| 19:47:05 | Rudy verified the 1,899-byte Box report. The owner relay recorded a pending review. |

The run took 78.523 seconds from the first relay event to archive verification. The [planner](../lib/planner.mjs) used `gpt-5.4-mini-2026-03-17` with 298 input and 71 output tokens. It received check statuses, counts, the matched case and the limits of the upstream evidence. It had no tools, no draft text and no authority to approve a release. The controller alone could call the model. The worker had no connectors.

## Evidence limits

The model selected a bounded experiment. The [worker](../lib/worker-task.mjs) evaluated synthetic files using one [saved Hermes reset](../data/recorded.json) per release. No live Hermes process ran on Fly. No email was sent. The other allowed action, `hold_for_review`, was tested locally with synthetic responses. The [original replay](fly-p3.md) and video predate this separate run.

Run `node --test test/planner*.test.mjs` offline. The [receipt test](../test/planner-receipt.test.mjs) reconstructs the expected task outcomes, checks the disk digests and event order, and validates the plan and Box report against the saved inputs. These are unsigned application receipts. The test does not contact the providers or repeat inference.
