---
id: tid_311_e
title: "Heatmap: status bar may stay visible when heatmap opened by command"
status: open
deps: []
links: []
created_iso: 2026-12-15T19:46:55Z
status_updated_iso: 2026-12-15T19:46:55Z
type: bug
priority: 3
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Seen only in headless e2e (Obsidian 1.12.7): opening the heatmap via command (`getLeaf(true).setViewState`) fires no `active-leaf-change`, so the `vault-heatmap-active` body class (`CSS_CLASS_HEATMAP_ACTIVE`, toggled in `src/main.ts`) is not set and the status bar stays visible until the user switches tabs. Pre-existing; e2e `heatmapBackNavigation.e2e.ts` works around it by switching tabs first. First verify on desktop Obsidian; if real, also toggle on view open (e.g. `VaultTreemapView.onOpen` / layout-change).

