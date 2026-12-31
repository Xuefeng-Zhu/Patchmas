# How to read Rudy’s sweater

[Run a live check](https://patchmas-demo-b6wgc.sprites.app/) · [Evidence guide](README.md)

The seven stitches along the hem follow the rows in **Compare versions**. Each numbered hole opens the observation behind one failed check. The matching gold patch keeps that number so you can compare the repair in the same place.

| Stitch | Candidate v0.23.0 | Repair v0.23.2 |
| --- | --- | --- |
| 1 · Memory write | No write at session reset | One write |
| 2 · Callback profile | The callback could not identify the profile | The callback used the planner profile |
| 3 · Draft-only rule | The next session missed the instruction | The next session recalled the rule |

[![Rudy’s three loose threads in the recorded version comparison](../docs/candidate.png)](https://patchmas-demo-b6wgc.sprites.app/replay)

The candidate’s red marks and the baseline’s amber warning also have text labels. Keyboard users can focus the numbered buttons, open the same details with Enter and return with Escape. The animation respects reduced-motion preferences.

## Four references

| Reference | What works | How it informed the Lab |
| --- | --- | --- |
| [News Knitter, Ebru Kurbak and Mahir Yavuz](https://casualdata.com/newsknitter/index.html) | Each garment encodes the news from a particular interval. The pattern is a record someone can keep. | Weave the release and decision into the hem. Seven patches follow the seven checks in table order. Export the sweater with the observations that explain it. |
| [CocoBongo’s Ugly Christmas Sweater Generator, documented by WebGL Souhonzan](https://webgl.souhonzan.org/entry/?v=1379) | Its two moods lead to distinctly different patterns. The entered text itself appears in tiny V-shaped stitches. | Draw tag characters as individual loops. The worried and winking faces, warm and cool skies, and loose or mended yarn distinguish outcomes. Keep evidence in readable text alongside the illustration. |
| [Coke Zero Sweater Generator, Communication Arts gallery](https://www.commarts.com/project/22946/coke-zero-sweater-generator) and [The One Show case study](https://www.oneclub.org/awards/theoneshow/-award/21375/sweater-generator/) | The garment dominates both customization and the voting screen. The controls sit to one side. Top designs became physical sweaters. | Keep the garment in view when comparing versions. A release changes its pattern. The local SVG card is a takeaway. There is no voting, upload or public gallery. |
| [Google Santa Tracker, Upperquad](https://upperquad.com/work/santa-tracker) | The team put a few clear actions in front of an elaborate village. Small discoveries reward exploration. | Give the first screen one primary action, previewing the recorded repair. The loose yarn doubles as a shortcut. Keep the detailed report below the snow line. |

The original illustrations, lettering and controls are local. These references were reviewed for interaction design. No assets, templates or code were imported from them.

## More interactions in the local lab

Start the [local lab](../OPERATIONS.md#local-lab) to try the original sweater controls and export an SVG.

1. Open **Version review**. Hermes v0.23.0 passed both storage tests and missed the drafts-only rule after reset. Point to the last red stitch or focus it with the keyboard. The explanation and matching table row identify the failure.
2. Pull the yarn ball or activate **Preview repair v0.23.2**. The three loose stitches close. Check the new version woven into the hem and the seven passing checks. **Compare v0.23.0** reverses the preview.
3. Choose **Save sweater** below the village for the current version’s evidence card. **Plain mode** keeps the comparison, evidence and human review available without animation.
4. Open **Fly replay**. Show **Edit A**, **Reset for B**, **Edit B** and **Restore v1**. These are measured file states from a different experiment. The sweater tracks replay progress here.

Both routes are read-only with respect to Fly and agent installations. The version comparison uses one historical Sandcovery recording per release. The Fly test used synthetic Orchard data. Switching a costume does not submit a decision, authorize an upgrade or make an external request.
