---
closed_iso: 2026-12-19T19:24:39Z
id: tid_760_e
title: "Heatmap: retain view state (folder, filters) across close and reopen"
status: closed
deps: []
links: []
created_iso: 2026-12-19T19:21:26Z
status_updated_iso: 2026-12-19T19:24:39Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: [heatmap]
---

Closing the heatmap tab and reopening it (command/ribbon) currently loses the drill folder — a fresh vault-level open starts at the vault root. Config/filters are already persisted in settings.heatmap (data.json), but a reopen inside the 500 ms save debounce loads the stale config because PluginHeatmapConfigStore.load() reads only settings, not the pending config.

Behavior:
- A vault-level open (Open vault heatmap command/ribbon) with no existing heatmap opens at the folder last viewed in any heatmap (LastHeatmapFolderStore), instead of the vault root.
- Both heatmap open paths reveal an already-open heatmap instead of duplicating it.
- Folder-targeted opens ("Open heatmap for folder") still open at their explicit folder.
- CLI: PluginHeatmapConfigStore.load() returns the pending config while a save is still debounced, so close+reopen immediately after a filter/config change keeps the change.
- Filters and config panel settings (already sticky in settings.heatmap) verified across close → reopen.

Out of scope: zoom/pan transform (viewport-dependent view state, resets on reopen).

Verify with e2e: close heatmap at drilled folder with filter + config change, reopen via command, assert folder, filter chip and config; also root case after backing out.

