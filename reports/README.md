# Patchmas evidence guide

[Run a check](https://patchmas-demo-b6wgc.sprites.app/) · [View the recorded run](https://patchmas-demo-b6wgc.sprites.app/replay) · [Back to the project](../README.md)

**Start with the question you want to verify.** The memory observations, draft checks and connector receipts each establish a different part of the result.

| Question | Evidence | What to look for |
| --- | --- | --- |
| What did Hermes forget? | [Upgrade risk report](upgrade-risk.md) · [saved resets](../data/recorded.json) | Both storage tests passed. Only the candidate lost the draft-only rule after `/new`. |
| Does the public button reach Rudy? | [Public Fly test](fly-judge.md) · [judge receipt](../data/fly-judge.shared.json) | Four connector receipts, a Luna decision before the repair, verified cleanup and a labeled cache hit. |
| What happened on Fly with the owner present? | [Connected rehearsals](fly-p3.md) · [event timeline](../data/fly-p3-progress.shared.json) | One worker, four sequential restores, a verified private report and a pending human decision. |
| Did a model actually choose an experiment? | [OpenAI rehearsals](fly-openai.md) · [GPT-6 Luna receipt](../data/fly-luna.shared.json) | Luna chose to test v0.23.2. Its decision precedes the repair restore. The worker passed all six checks and Rudy requested human review. |
| Why did Rudy try the repair? | [Connector evidence](fly-connectors.md) | A profile refusal matched a curated case. The repair still had to reproduce the baseline draft. |
| How did the first two Sprites divide the work? | [First private deployment](fly-p2.md) | GitHub was the only connector. The worker had no grants. |
| How was checkpoint behavior tested? | [Earlier disk experiments](../docs/experiments.md) | Cold-stop persistence, a verified restore and a separate local fork simulation. |
| How do I read the sweater? | [Design notes](design-references.md) | The seven hem marks, numbered holes and gold patches map to checks. |

The historical Hermes observations on Sandcovery were collected once per release. Running the draft task again does not add another Hermes sample. Rudy calls OpenAI from its private Sprite for admitted judge runs and owner-enabled planning. All mailboxes were synthetic and all outboxes stayed empty.

For local verification commands, see [Verify saved evidence offline](../OPERATIONS.md#verify-saved-evidence-offline).
