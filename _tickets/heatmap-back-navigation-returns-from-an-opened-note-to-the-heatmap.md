---
closed_iso: 2026-12-15T19:51:24Z
id: tid_310_e
title: "Heatmap: Back navigation returns from an opened note to the heatmap"
status: closed
deps: [tid_301_e, tid_309_e]
links: []
created_iso: 2026-12-15T19:11:20Z
status_updated_iso: 2026-12-15T19:51:24Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

After opening a note from the heatmap, Obsidian's Back (tab ← arrow, Ctrl/Cmd+Alt+Left, mouse back) MUST return to the heatmap, at the same drilled-in folder.

Cause today: `VaultTreemapView` is a non-navigation ItemView (`navigation` defaults false) and `ObsidianFileOpener` (`src/viewModel/FileOpener.ts`) calls `openLinkText(path, '/', false)`, so the note opens in ANOTHER leaf and the heatmap is never in that leaf's history.

Idiomatic fix: set `navigation = true` on `VaultTreemapView` and open the note IN the heatmap's own leaf (e.g. `leaf.openFile`), so Obsidian records the heatmap view state in history; Back restores it via setState. Relies on tid_301_e persisting the current drilled folder in view state. Follow Obsidian convention: Mod-click (`Keymap.isModEvent`) opens in a new tab and leaves the heatmap in place. Check touch "Open" button and dedupe-reveal (`VaultRootHeatmapFinder`) still behave. Real-Obsidian e2e: open note from heatmap → goBack → heatmap shown at same folder.


## Notes

**2026-12-15T19:51:24Z**

Owner accepted side effect (option A): other plain opens may replace the heatmap tab; pin to keep it.
