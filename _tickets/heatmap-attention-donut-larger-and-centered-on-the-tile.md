---
closed_iso: 2026-12-15T19:13:30Z
id: tid_303_e
title: "Heatmap: attention donut larger and centered on the tile"
status: closed
deps: []
links: []
created_iso: 2026-12-15T19:08:00Z
status_updated_iso: 2026-12-15T19:13:30Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

The orange attention donut (tid_fzvc8j17a0vjmw_e) MUST be drawn much larger and in the CENTER of the file tile, not the top-right corner (human ask).

- Size scales with the tile on screen (e.g. ~35-40% of the tile's shorter on-screen side), with a floor so it stays visible and a cap so it never covers the whole tile; hidden on tiles too small to fit it.
- Ring with a hole (tile color shows through), keep the halo for contrast on any fill.
- Remove the title/tag-line width reservation for the old corner placement (labels get their full width back).
- Code: `src/viewModel/label/TileLabelLayout.ts` (placement), `src/view/components/LeafNode.tsx`, `styles.css`. Update docs + screenshots.

