---
closed_iso: 2026-12-15T18:56:36Z
id: tid_300_e
title: "Heatmap: make folder names easier to read"
status: closed
deps: [tid_fzvc8j17a0vjmw_e]
links: []
created_iso: 2026-12-15T18:41:26Z
status_updated_iso: 2026-12-15T18:56:36Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Folder names on the heatmap treemap are hard to read. Make them more pronounced (e.g. weight, size, contrast, a backing band/halo) on light + dark themes, without hiding tile content or breaking the measured-width label fitting (`src/viewModel/label/`, label font read from `styles.css`). Covers folder tiles (`src/view/components/FolderNode.tsx`) and collapsed dense folders (`CollapsedFolderNode.tsx`). Verify with screenshots.

