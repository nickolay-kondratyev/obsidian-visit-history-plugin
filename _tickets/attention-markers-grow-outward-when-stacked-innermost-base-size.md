---
closed_iso: 2026-12-18T20:12:44Z
id: tid_667_e
title: "Attention markers grow outward when stacked (innermost = base size)"
status: closed
deps: []
links: []
created_iso: 2026-12-18T20:04:10Z
status_updated_iso: 2026-12-18T20:12:44Z
type: feature
priority: 1
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Today the outermost mark takes the base size and nested marks shrink inside it. Change: the INNERMOST mark takes the base size (today's single-mark size: 38% of the tile's shorter on-screen side, clamped 20–64 px); each outer mark wraps the one inside it with a fixed-width band (stroke widths derived from the base size, not from each mark's own size), so the stack grows outward. If the stack exceeds the tile (shorter side minus padding), scale the whole stack down uniformly; hide the marker when the base would drop below the minimum. Code: src/viewModel/label/AttentionMarkerLayout.ts.


## Notes

**2026-12-18T20:12:44Z**

Implemented with one change: a stack that can't fit at the 20 px minimum base trims marks from the INNERMOST end instead of hiding the marker.
