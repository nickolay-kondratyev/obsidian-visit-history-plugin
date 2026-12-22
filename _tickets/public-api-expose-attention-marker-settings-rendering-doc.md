---
closed_iso: 2026-12-22T02:01:45Z
id: tid_1115_e
title: "Public API: expose attention marker settings + rendering doc"
status: closed
deps: []
links: []
created_iso: 2026-12-22T01:54:33Z
status_updated_iso: 2026-12-22T02:01:45Z
type: feature
priority: 2
assignee: CC_WITH-nickolaykondratyev
created_from_dir: .
tags: []
---

Other plugins read the attention marker settings as plain data and draw similar marks themselves.

- `getAttentionMarkersV1()` in `src/api/VisitHistoryApi.ts`: shape, tags, color; outermost first; copies (read-only).
- `onChangeV1` also fires after a marker edit in the settings tab.
- `getColorSettingsV1()`: active color mode, time field, thresholds (ms), gradient, type fills.
- Doc: matching, stacking order, shapes and geometry, linked from `API.md`; its numbers are checked by a test.

