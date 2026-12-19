---
closed_iso: 2026-12-19T18:46:12Z
id: tid_752_e
title: "Open vault heatmap reveals an existing heatmap tab (any state) instead of opening a duplicate"
status: closed
deps: []
links: []
created_iso: 2026-12-19T18:43:06Z
status_updated_iso: 2026-12-19T18:46:12Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: [ui, heatmap]
---

The `open-vault-heatmap` command / ribbon (src/main.ts) currently reveals an existing heatmap only when it is vault-level AND currently at the vault root (HeatmapLeafFinder.firstVaultRootLeaf). Change it to reveal ANY already-open heatmap tab (drilled in, folder-targeted, at root) and keep its state (drill, zoom, filters/choices). Folder-targeted "Open heatmap for folder" opens stay unaffected. Update HeatmapLeafFinder + tests, drop the now-unused at-vault-root / vault-level plumbing (App onAtVaultRootChange, VaultTreemapView isAtVaultRoot/isVaultLevel), docs/heatmap-view.md, and add e2e coverage.

