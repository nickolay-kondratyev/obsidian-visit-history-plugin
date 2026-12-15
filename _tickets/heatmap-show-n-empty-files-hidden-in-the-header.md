---
closed_iso: 2026-12-15T20:36:07Z
id: tid_320_e
title: "Heatmap: show \"N empty files hidden\" in the header"
status: closed
deps: []
links: []
created_iso: 2026-12-15T20:30:42Z
status_updated_iso: 2026-12-15T20:36:07Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Owner decision (2026-12-15): when HeatmapConfig.hideEmptyFiles is on and the CURRENT view hides >=1 empty file, the header shows a small notice "N empty files hidden" (singular for 1) with a "Show" action that turns hideEmptyFiles off (same as the existing all-empty CTA). Count = files hidden by EmptyFileHiding in the current view (it already returns the hidden count), after archive prune + filter. Style like the existing visit-time / clustered-timestamps header banners; nothing shown when 0 or setting off. Unit/component test for count + pluralization; e2e: hidden note → notice with count → Show reveals it.

