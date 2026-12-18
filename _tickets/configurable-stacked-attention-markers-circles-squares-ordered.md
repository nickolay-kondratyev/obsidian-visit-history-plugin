---
closed_iso: 2026-12-18T19:23:27Z
id: tid_663_e
title: "Configurable stacked attention markers (circles + squares, ordered)"
status: closed
deps: []
links: []
created_iso: 2026-12-18T19:01:48Z
status_updated_iso: 2026-12-18T19:23:27Z
type: feature
priority: 1
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Replace the fixed 3 attention marks (outer ring, inner ring, square) with a user-configurable list of markers in Settings → Visit History.

Requirements:
- Each marker: shape (circle | square, clearly labeled), tags, color, order number.
- Add/remove markers in settings.
- Matched markers on a tile nest concentrically: lowest order = outermost; tie → alphabetic on canonical tags text (case-insensitive), then list position.
- A square that contains another mark is drawn as a frame with a hole; innermost square stays filled. Circles are rings.
- Legacy settings (attentionTags, innerAttentionTags, squareAttentionTags + colors) migrate into the list at load.
- Verify frontmatter tags (tags list, inline array, string, singular `tag:`) trigger markers — e2e.
- Long-standing e2e + unit tests for stacking order and settings.

