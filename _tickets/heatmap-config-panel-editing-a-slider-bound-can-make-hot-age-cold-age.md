---
id: tid_1118_e
title: "Heatmap config panel: editing a slider bound can make hot age >= cold age"
status: open
deps: []
links: []
created_iso: 2026-12-22T02:05:19Z
status_updated_iso: 2026-12-22T02:05:19Z
type: bug
priority: 3
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

In the heatmap config panel, a hot/cold slider value is clamped to its own min/max last, after the hot < cold rule. A bound edited past the other slider breaks the rule.

Example: unit days, cold = 10, set the hot slider minimum to 14 -> hot = 14, cold = 10. The gradient then has no transition, and the sanitizer resets BOTH values to the defaults on the next start (the user loses the setting).

Requirement: after any slider or bound edit, hot.value < cold.value holds. Cover with a unit test on the pure rule.

