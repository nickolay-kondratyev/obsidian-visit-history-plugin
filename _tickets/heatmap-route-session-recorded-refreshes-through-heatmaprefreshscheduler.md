---
id: tid_315_e
title: "Heatmap: route session-recorded refreshes through HeatmapRefreshScheduler"
status: open
deps: []
links: []
created_iso: 2026-12-15T20:11:27Z
status_updated_iso: 2026-12-15T20:11:27Z
type: chore
priority: 4
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

`main.ts` refreshOpenHeatmaps() calls VaultTreemapView.refresh() directly after each persisted visit session, bypassing the scheduler debounce + skip-while-hidden: every recorded session re-walks the vault in every open heatmap, incl. background tabs. Pre-existing; perf only (≈70 ms per refresh on 10k notes, desktop). Route it through the scheduler (structure-path debounce); keep git mtime restore refresh prompt.

