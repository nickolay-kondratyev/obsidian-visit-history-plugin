# Visit History Plugin — Docs

Obsidian plugin that records when you visit notes, canvases, and Excalidraw
drawings, and visualizes vault activity as a treemap heatmap.

**Three features, one data flow:**

1. **Recording** — each completed focus session (start timestamp + duration)
   is appended to a per-user, per-document, per-device V3 log under
   `.plugin_data/visit_history/user/<user-name>/` (keyed by the document's
   persistent doc id; dot-hidden so Obsidian's file explorer/search never
   surface it — the trade-off is that Obsidian Sync does not sync it, so
   history is per-device). Legacy v2 and `_visit_history/` (V1)
   data from older plugin versions is no longer read or written — content
   left untouched; a pre-2026-07 `.visit_history/` dir is auto-renamed to the
   interim `__visit_history/`, its live files then moved under
   `.plugin_data/visit_history/`, and pre-user-scoped `v2|v3` dirs auto-moved
   under the user.
2. **Inline note (visit history aware)** — file menu / command on a note
   (or the icon on its embed, when that embed is its only link) linked from
   exactly ONE place: moves its content into the linking note,
   its visit history under that note (`merged_in_focus_duration_per_device/`),
   and the note itself to the trash.
3. **Visualization** — the "Open vault heatmap" command renders the vault as a
   zoomable treemap, colored by created/modified/visited recency ("visited" =
   latest V3 session start across ALL users' devices).

| Doc | Contents |
|-----|----------|
| [architecture.md](architecture.md) | Module map, dependency injection, layer boundaries, caching |
| [visit-history-format.md](visit-history-format.md) | On-disk VH V3 format, user + device dirs, doc-id keying, legacy-layout move |
| [heatmap-view.md](heatmap-view.md) | React treemap view: components, state, config |
| [attention-marker-rendering.md](attention-marker-rendering.md) | How attention markers match, stack and are drawn — for plugins that draw similar marks |
| [how-to-publish.md](how-to-publish.md) | Cutting a release + submitting to the community plugin list |
| [e2e-testing.md](e2e-testing.md) | Real-Obsidian Playwright e2e: recording scenarios, harness, env vars, CI cache |
| [android-tablet-testing.md](android-tablet-testing.md) | Manual testing on an Android tablet emulator: setup, plugin push, DevTools inspection |

## Dev quickstart

```bash
npm install
npm run dev     # watch mode
npm test        # vitest unit tests
npm run lint    # ESLint (obsidianmd rules) — kept at zero errors
npm run build   # typecheck + production bundle (main.js)
npm run test:e2e   # real-Obsidian Playwright e2e (see e2e-testing.md)
```

Unit tests run against a minimal runtime stand-in for the types-only
`obsidian` package (`src/testSupport/obsidianMock.ts`, wired in
`vitest.config.ts`).
