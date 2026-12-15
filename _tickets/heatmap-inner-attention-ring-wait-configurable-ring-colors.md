---
closed_iso: 2026-12-15T19:23:41Z
id: tid_309_e
title: "Heatmap: inner attention ring (#wait) + configurable ring colors"
status: closed
deps: [tid_303_e]
links: []
created_iso: 2026-12-15T19:10:20Z
status_updated_iso: 2026-12-15T19:23:41Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Extend the centered attention donut (tid_303_e) to TWO concentric rings, each with its own tag list and color, set in Settings → Visit History (not the in-view panel).

- Outer ring: existing `attentionTags` list (default `#decision`, `#action`), default color orange. Keep the persisted key `attentionTags` (stored data compat).
- Inner ring: NEW tag list, default `#wait`; drawn as a smaller ring INSIDE the outer ring's hole, same center. Shown whenever the note matches the inner list, with or without an outer match (same position/size either way).
- Color per ring: settings color picker (Obsidian `addColorPicker` / declarative equivalent), persisted as `#rrggbb`, sanitized at load (invalid → default). Defaults: outer = orange, inner = a color clearly distinct from orange AND the tile palette (blue/teal/green).
- Both lists share the existing `AttentionTagRule` parse/format/match (no duplicated rule). Live: setting changes re-render open heatmaps.
- Halo/contrast on any tile fill, light + dark; inner ring hidden when it would be too small to see.

