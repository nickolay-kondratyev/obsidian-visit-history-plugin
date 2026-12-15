---
closed_iso: 2026-12-15T18:41:11Z
id: tid_298_e
title: "Heatmap: setting to hide empty files"
status: closed
deps: []
links: []
created_iso: 2026-12-15T18:32:09Z
status_updated_iso: 2026-12-15T18:41:11Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Heatmap config toggle `hideEmptyFiles` (default off, sticky in settings.heatmap) hides empty files from the treemap.

Empty = 0-byte file, OR an `.md` note whose body (after frontmatter) is whitespace-only (frontmatter-only counts as empty). Detected at the Obsidian boundary (`src/core/util/vault/VaultUtil.ts`) from metadataCache sections (only `yaml` or none) — no file reads. No metadataCache entry → not empty (shown). Canvas/Excalidraw: only 0-byte counts (accepted gap).

Pure prune in `src/viewModel/` composed in `TreemapViz` after archive prune + filter; empty folders drop.

