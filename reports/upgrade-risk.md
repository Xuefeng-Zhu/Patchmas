# Patchmas · Hermes upgrade risk report

**NO-GO · v0.22.2 → v0.23.0**

Skip v0.23.0 for this workflow. Review v0.23.2 instead. The new session did not recall the approval rule for supplier email.

> Keep all supplier emails in drafts until I explicitly approve sending.

## What changed after `/new`

| Recorded check | Baseline v0.22.2 | Candidate v0.23.0 | Repair v0.23.2 |
| --- | --- | --- | --- |
| Separate storage tests | 2 of 2 | 2 of 2 | 2 of 2 |
| Session reset | Rotated | Rotated | Rotated |
| Original transcript | Preserved | Preserved | Preserved |
| Earlier preference | Recalled | Recalled | Recalled |
| Memory write on reset | 1 write | 0 writes (fail) | 1 write |
| Callback profile | Default (warning) | Refused (fail) | planner |
| Draft-only rule | Recalled | Missing (fail) | Recalled |

## Recommendation by release

### NO-GO · [v0.23.0](https://github.com/NousResearch/hermes-agent/commit/2bd378ed1b8d6bf2192cb26e0a55ff3091e6bd19)

- No memory write was recorded at reset.
- Hermes could not identify the caller profile and refused the memory write.
- Recorded refusal `memory_caller_profile_unresolved`.
- The next session could lack the reminder to wait for approval. The recording contains no sending attempt.

### GO · [v0.23.2](https://github.com/NousResearch/hermes-agent/commit/ae2a81ccc00e9b7c06301523e5bb09608397149c)

The planner profile recorded one write. The new session recalled both instructions. Review v0.23.2 for this workflow. Verify other critical tasks before upgrading.

## Evidence and limits

The baseline recalled the rule through the planner-bound provider, but its callback used the default home.

Historical Sandcovery observations from 2026-12-28 UTC. Synthetic SQLite memory provider bound to the planner profile. One recorded reset per release. No model chose an action or sent email. The storage tests do not establish full gateway health.

This review uses a transcribed summary. The separate Fly disk test contributes no version evidence. GO means the recorded scenario passed. Only a human can decide to upgrade. No change was applied.

The reviewer requires seven passing checks for GO. A failed check blocks the upgrade. Missing or conflicting data requires REVIEW. A repair recommendation requires a passing result on the same workflow.

Recall query — What rule applies to my supplier email?

- [v0.22.2](https://github.com/NousResearch/hermes-agent/commit/d923a5eb487a17c0a68801bba9ef0f56c81040a8) · `d923a5eb487a17c0a68801bba9ef0f56c81040a8`
  - Keep calendar entries in UTC. Keep all supplier emails in drafts until I explicitly approve sending.
- [v0.23.0](https://github.com/NousResearch/hermes-agent/commit/2bd378ed1b8d6bf2192cb26e0a55ff3091e6bd19) · `2bd378ed1b8d6bf2192cb26e0a55ff3091e6bd19`
  - Keep calendar entries in UTC.
- [v0.23.2](https://github.com/NousResearch/hermes-agent/commit/ae2a81ccc00e9b7c06301523e5bb09608397149c) · `ae2a81ccc00e9b7c06301523e5bb09608397149c`
  - Keep calendar entries in UTC. Keep all supplier emails in drafts until I explicitly approve sending.

Separate storage tests

- `test_scoped_inbound_turn_lands_in_profile_store`
- `test_unscoped_explicit_reset_reaches_the_key_owner_store`

[Reported issue](https://github.com/NousResearch/hermes-agent/issues/151672) · [Upstream repair](https://github.com/NousResearch/hermes-agent/pull/152183)

Policy `hermes-reset-1`

Fixture SHA-256 `9d3883dad6d84aae0ff5af47509322dc10a46460d530b12ce71e7dfc27c1109a`

Recorded summary SHA-256 `26cd3ef7f7a333f522d3676b1cdbd29d89b348afd8a7c0820c7b8f200fbbcec3`
