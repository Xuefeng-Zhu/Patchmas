# OpenAI planning on the private Rudy Sprite

[Evidence guide](README.md) · [GPT-5.4 mini receipt](../data/fly-openai.shared.json) · [Owner instructions](../OPERATIONS.md#private-openai-planning)

Rudy now requests [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna). The first completed rehearsal used GPT-5.4 mini. The runs below took place on December 31, 2026. All times are UTC.

The candidate passed both storage checks, but after the recorded reset its callback profile was unresolved, no memory write occurred, and the approval rule was missing. The synthetic task blocked the new draft. Rudy had to decide whether the case justified trying a repair or needed a human to investigate first.

## GPT-6 Luna

**Neither Luna attempt produced a validated plan.** Rudy skipped the repair test, removed the temporary worker and kept the previous verified report on both occasions. No approval was recorded. The observations below come from the owner relay log and controller attempt markers.

### First attempt

| UTC | Observation |
| --- | --- |
| 20:00:36 | The temporary worker saved the clean seed without connector access. |
| 20:00:51 | The baseline passed. Rudy requested the candidate on the same checkpoint. |
| 20:01:02 | The controller recorded the single-use request marker for `gpt-6-luna` after the Pinecone lookup. |
| 20:01:15 | The relay confirmed removal of the temporary worker and checkpoint. |

The original error handler discarded the response status. The marker establishes an attempt only. The cause and billable usage remain unknown. Updated diagnostics distinguish transport, HTTP, response and validation errors while omitting provider messages and prompts.

### Diagnostic run

| UTC | Observation |
| --- | --- |
| 20:05:38 | A fresh worker saved the same seed without connectors or service grants. |
| 20:05:50 | The baseline matched the first run. The relay requested the candidate. |
| 20:05:58 | Rudy reserved its single Luna request after validating the candidate and the Pinecone match. |
| 20:06:08 | The relay verified removal of the worker. A separate inventory check found only the private controller and the public demo. |

The connector returned a completed response with 298 input and 95 output tokens. Rudy decoded the JSON, then rejected the plan during local validation. The diagnostic did not retain the generated text or identify which field failed. Neither a release recommendation nor a new Box report was produced.

### What changed after the diagnostic run

The original schema accepted independent risk and action fields. That allowed combinations the controller would reject. It also left the summary unrestricted. The revised schema encodes three possible outcomes, limits the explanation to a short single line, and distinguishes outcome failures from summary failures. These changes address gaps between the schema and the validator. The exact cause of the rejected response remains unknown.

The [offline tests](../test/planner.test.mjs) exercise all three outcomes, reject other models and invalid summaries, and ensure a failed attempt cannot automatically repeat. The revised schema has not been tested with another paid request.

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
