---
closed_iso: 2026-12-15T20:14:39Z
id: tid_314_e
title: "Heatmap: red square attention marker behind the rings"
status: closed
deps: []
links: []
created_iso: 2026-12-15T20:06:23Z
status_updated_iso: 2026-12-15T20:14:39Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Human ask: add a square in the middle of a file tile, drawn BEHIND the attention circle(s). Default red; shown for notes tagged with a third tag list, default [#fail, #failure].

- Setting `squareAttentionTags` (default #fail, #failure) + `squareAttentionColor` (#rrggbb, default red, e.g. #e53935) in Settings → Visit History attention group (declarative + display() paths, like the rings), sanitized at load.
- Square centered on the tile, same size as the outer ring diameter (TileLabelLayout rules: 38% of shorter side, clamped 20–64 px, hidden below 26 px), z-order behind outer+inner rings; square alone uses the same spot. Ring placement unchanged.
- Extend AttentionMarkerRule (third AttentionTagRule), TileLabelLayout marker spots, AttentionMarker.tsx; tags refresh like rings.
- Tests: unit (rule, layout, sanitizer), e2e like the ring specs. Update docs/heatmap-view.md + AGENTS.md.

