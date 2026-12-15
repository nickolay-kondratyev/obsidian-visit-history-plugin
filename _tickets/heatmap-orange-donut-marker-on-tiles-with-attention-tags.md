---
closed_iso: 2026-12-15T18:56:36Z
id: tid_fzvc8j17a0vjmw_e
title: "Heatmap: orange donut marker on tiles with attention tags"
status: closed
deps: []
links: []
created_iso: 2026-12-15T18:41:23Z
status_updated_iso: 2026-12-15T18:56:36Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Show an orange donut (ring: circle with a hole) on heatmap file tiles whose note tags include any configured tag.

- Tags configured in Obsidian Settings → Visit History (`src/settingsTab/`, persisted in `src/settings.ts` + its sanitizer), NOT in the heatmap quick config panel. Default: `#decision`, `#action`.
- Match against leaf `tags` already on `VaultNode` (md only, `#`-prefixed, deduped); case-insensitive; setting input accepts tags with or without `#`.
- Live: changing the setting re-renders open heatmaps without reload.
- Marker drawn in SVG on the leaf tile (`src/view/components/LeafNode.tsx`), constant on-screen size under zoom like labels, CSS in `styles.css`, readable on light + dark themes.

