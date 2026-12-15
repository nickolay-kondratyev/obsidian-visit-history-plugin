---
closed_iso: 2026-12-15T20:36:46Z
id: tid_aa2o9a2m5w9qpe_e
title: "Heatmap: attention marks on grouped (collapsed) folder tiles"
status: closed
deps: []
links: []
created_iso: 2026-12-15T20:30:39Z
status_updated_iso: 2026-12-15T20:36:46Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Owner decision (2026-12-15): a dense folder drawn as ONE collapsed tile (partitionTreemapNodes / CollapsedFolderNode) MUST show attention marks when any file inside it matches: union of marks over its laid-out files (outer ring if any matches attentionTags, inner if any innerAttentionTags, square if any squareAttentionTags), same colors, drawn with the same AttentionMarker component and TileLabelLayout sizing/clamp/hide rules as file tiles (centered; name + file count labels keep painting over). Only files actually laid out (after prune/filter/empty-hiding) count. Unit tests (union rule, layout) + e2e (dense folder with one #decision note shows the ring).

