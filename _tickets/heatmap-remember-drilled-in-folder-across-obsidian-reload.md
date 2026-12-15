---
closed_iso: 2026-12-15T19:20:34Z
id: tid_301_e
title: "Heatmap: remember drilled-in folder across Obsidian reload"
status: closed
deps: [tid_300_e]
links: []
created_iso: 2026-12-15T18:46:53Z
status_updated_iso: 2026-12-15T19:20:34Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

After an Obsidian reload, an open heatmap view MUST come back drilled into the folder it showed before, not the whole vault.

Today `src/view/VaultTreemapView.tsx` persists only the OPEN target (`folderPath` via getState/setState, i.e. workspace.json); the drill-down position (`App` `folderSegments`, path-based nav) is in-memory and lost.

Idiomatic fix: persist the CURRENT drilled folder in the leaf view state (getState) and call `app.workspace.requestSaveLayout()` when App reports a nav change; restore it on setState. Per-leaf (each heatmap tab keeps its own). If the folder no longer exists, fall back to the nearest existing ancestor / vault root. Keep the dedupe-reveal (`VaultRootHeatmapFinder`, `isAtVaultRoot`) and folder-note follow working. Add an e2e covering reload → still drilled in.

