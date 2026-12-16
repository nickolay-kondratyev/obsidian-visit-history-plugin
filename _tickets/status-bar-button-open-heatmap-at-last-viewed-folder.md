---
closed_iso: 2026-12-16T01:31:44Z
id: tid_349_e
title: "Status bar button: open heatmap at last-viewed folder"
status: closed
deps: []
links: []
created_iso: 2026-12-16T01:10:35Z
status_updated_iso: 2026-12-16T01:31:44Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Add a status-bar button (bottom-right) that opens the vault heatmap at the folder the user last viewed in a heatmap.

- Last folder = drill folder last reported by any heatmap (VaultTreemapView handleFolderPathChange); persisted device-scoped (app.saveLocalStorage); undefined = vault root.
- Click: reveal an open heatmap leaf currently at that folder, else open a new heatmap there (nearest-ancestor fallback already in App).
- Setting `showHeatmapStatusBarButton` (default true, live) in Settings → Visit History.
- Desktop only (Obsidian mobile phones have no status bar); ribbon/command remain.

