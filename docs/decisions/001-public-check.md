# 001 · Isolate the public check from the owner’s workflow

Original file-only mode, December 31, 2026. This decision still describes **Quick file check**. The [public judge workflow](../live-demo.md) adds one internal service grant and separate visitor receipts. It keeps the owner launcher private.

## Context

A visitor should be able to run Rudy and verify what changed on disk. The owner’s connected workflow can create a Sprite, read connector data, write a Box report and replace a pending decision. Anonymous visitors need none of those permissions.

## Decision

Serve the public check from a dedicated Sprite. Its only public service is HTTP. It has no connector access or outgoing service grants, and its outbound internet policy denies all destinations. The browser can request one fixed task. It cannot supply a command, path, prompt, account or release.

Both workflows use the [same Rudy policy](../../lib/rudy.mjs) and [same file worker](../../lib/worker-task.mjs). For each public launch, [the engine](../../lib/public-check.mjs) verifies the historical recording, creates a fresh seed and copies it into a clean directory for each requested version. A separate Node process writes the draft and repeats the task. Rudy checks the results against the expected state and rereads the bytes from disk before returning a receipt.

## Trade-offs

A static replay is useful for studying the past connector calls but cannot show a new write. An anonymous route into the private launcher would let visitors consume shared resources and replace the owner’s pending report.

The public check proves the file workflow and the policy on one machine. It cannot establish cross-machine isolation, a native Sprite restore or a current connector response. For those observations, use [the connected rehearsal report](../../reports/fly-p3.md).
