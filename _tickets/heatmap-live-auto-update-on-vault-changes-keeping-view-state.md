---
closed_iso: 2026-12-15T20:11:18Z
id: tid_313_e
title: "Heatmap: live auto-update on vault changes, keeping view state"
status: closed
deps: []
links: []
created_iso: 2026-12-15T19:51:41Z
status_updated_iso: 2026-12-15T20:11:18Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Human ask: an open heatmap MUST update by itself when notes in the folder it shows change (e.g. new notes added, edits), while KEEPING its current state (drilled folder, zoom/pan, filters, config, selection/open popovers).

Today (`src/view/VaultTreemapView.tsx`): vault `create`/`delete`/`rename` → debounced (500 ms) full refresh; metadataCache `changed` + vault `modify` refresh ONLY when tags/emptiness differ — so plain edits do NOT update size or modified-time color.

First REPRODUCE in real Obsidian (e2e) what fails to update or loses state: new note in the viewed folder, note edited (size + modified color), note deleted/renamed/moved in/out of the viewed folder, new subfolder; check drill, zoom/pan, filters survive the refresh. Then fix the gaps: e.g. refresh on `modify` with a longer debounce (typing must not rebuild the tree per keystroke; consider skipping when the file is outside the viewed folder subtree), and preserve state across refresh. One e2e per behavior.

