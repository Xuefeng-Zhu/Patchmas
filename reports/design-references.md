# Patchmas · A sweater that tells you whether to upgrade

The Ugliest Sweater Award brief rewards the interface, design and concept. The design goal is for a viewer to understand one actual failure from the sweater and remember the gesture that revealed the repair.

## Four references

| Reference | What works | How it informed the Lab |
| --- | --- | --- |
| [News Knitter, Ebru Kurbak and Mahir Yavuz](https://casualdata.com/newsknitter/index.html) | Each garment encodes the news from a particular interval. The pattern is a record someone can keep. | Weave the release and decision into the hem. Seven patches follow the seven checks in table order. Export the sweater with the observations that explain it. |
| [CocoBongo’s Ugly Christmas Sweater Generator, documented by WebGL Souhonzan](https://webgl.souhonzan.org/entry/?v=1379) | Its two moods lead to distinctly different patterns. The entered text itself appears in tiny V-shaped stitches. | Draw tag characters as individual loops. The worried and winking faces, warm and cool skies, and loose or mended yarn distinguish outcomes. Keep evidence in readable text alongside the illustration. |
| [Coke Zero Sweater Generator, Communication Arts gallery](https://www.commarts.com/project/22946/coke-zero-sweater-generator) and [The One Show case study](https://www.oneclub.org/awards/theoneshow/-award/21375/sweater-generator/) | The garment dominates both customization and the voting screen. The controls sit to one side. Top designs became physical sweaters. | Keep the garment in view when comparing versions. A release changes its pattern. The local SVG card is a takeaway. There is no voting, upload or public gallery. |
| [Google Santa Tracker, Upperquad](https://upperquad.com/work/santa-tracker) | The team put a few clear actions in front of an elaborate village. Small discoveries reward exploration. | Give the first screen one primary action, previewing the recorded repair. The loose yarn doubles as a shortcut. Keep the detailed report below the snow line. |

The original illustrations, lettering and controls are local. These references were reviewed for interaction design. No assets, templates or code were imported from them.

## A short walkthrough

1. Open **Version review**. Hermes v0.23.0 passed both storage tests and missed the drafts-only rule after reset. Point to the last red stitch or focus it with the keyboard. The explanation and matching table row identify the failure.
2. Pull the yarn ball or activate **Preview repair v0.23.2**. The three loose stitches close. Check the new version woven into the hem and the seven passing checks. **Compare v0.23.0** reverses the preview.
3. Choose **Save sweater** below the village for the current version’s evidence card. **Plain mode** keeps the comparison, evidence and human review available without animation.
4. Open **Fly replay**. Show **Edit A**, **Reset for B**, **Edit B** and **Restore v1**. These are measured file states from a different experiment. The sweater tracks replay progress here.

Both routes are read-only with respect to Fly and agent installations. The version comparison uses one historical Sandcovery recording per release. The Fly test used synthetic Orchard data. Switching a costume does not submit a decision, authorize an upgrade or make an external request.
