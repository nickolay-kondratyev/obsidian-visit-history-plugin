# Vault Heatmap View

Zoomable treemap of the vault, colored by file activity. Opened via the
`Open vault heatmap` command, the ribbon icon, the status-bar button (see
below), or a folder's file-tree context menu ("Open heatmap for folder" — opens pre-drilled into that
folder; "back" still walks up through every ancestor to the vault root).

A vault-level open (command / ribbon) that finds ANY already-open heatmap tab
— at the vault root, drilled into a folder, or folder-targeted — reveals it
instead of opening a duplicate, keeping that tab's drill, filter and other
choices (`HeatmapLeafFinder.firstLeaf`; folder-targeted opens still open
fresh). A reveal also makes the leaf ACTIVE (`revealLeaf` alone only selects
the tab — the old note would stay active). A deferred (restored,
never-shown) leaf counts too. When NO heatmap is open, the open starts at the
folder last viewed in any heatmap (`LastHeatmapFolderStore`, vault root when
none) — closing and reopening the heatmap keeps the folder choice; filters
and config panel settings are sticky in `settings.heatmap` (see "Config
persistence").

## Status-bar button (open at last folder)

A `layout-grid` status-bar item (`statusBar/HeatmapStatusBarButton`; leftmost
of the status-bar items via CSS `order: -1` — owner ask) opens
the heatmap at the folder last viewed in ANY heatmap. Every view reports its
drill folder (`VaultTreemapView.handleFolderPathChange`, incl. App's mount
report of its start folder) into `LastHeatmapFolderStore` — vault-scoped
localStorage (`app.saveLocalStorage`: per vault and per device, never synced;
undefined = vault root). The tooltip names the target (`HeatmapStatusBarLabel`:
"Open heatmap: <folder>" / "Open vault heatmap"). Click: a heatmap CURRENTLY
at that folder (vault-level or folder-targeted) is revealed
(`HeatmapLeafFinder.firstLeafAtFolder`), else a new folder-targeted heatmap
opens there (a deleted folder renders its nearest existing ancestor); the
vault root goes through the vault-level open + dedupe above. The same store
seeds a fresh vault-level open (command / ribbon), so closing and reopening
keeps the folder choice. Setting
`showHeatmapStatusBarButton` (default on) shows/hides it live — every
`saveSettings` re-syncs the item, created once and only toggled. Desktop
only: the mobile apps have no status bar (ribbon/command remain). Like
the rest of the status bar, it is hidden while a heatmap is the active view.
e2e: `heatmapStatusBarButton.e2e.ts`.

While a heatmap view is the active view, Obsidian's status bar is hidden:
an `active-leaf-change` listener in `main.ts` toggles the
`vault-heatmap-active` body class and `styles.css` does the hiding —
CSS-only, so leaving the view (or unloading the plugin) restores the status
bar to whatever state other plugins/themes gave it.

## Data flow

```
VaultTreemapView (Obsidian ItemView — the only obsidian import in view/)
  ├─ VaultUtil.getTrackedFiles()      one vault walk; visit stamps included
  ├─ buildVaultTree(name, files)      TrackedFile[] → VaultNode tree
  └─ React root ← <App data fileOpener configStore
                        contentTermMatcher initialFolderPath>
                                          re-rendered live on vault changes
                                          (HeatmapRefreshScheduler — see "Live
                                          update") and on every recorded visit
                                          session (refreshOpenHeatmaps — VH
                                          writes are invisible to the Vault API)
```

### Live update

An open heatmap re-reads the vault by itself and keeps its view state.
`VaultTreemapView` feeds vault events to the obsidian-free
`HeatmapRefreshScheduler` (`view/HeatmapRefreshScheduler.ts`):

- `create`/`delete`/`rename` (structure) → refresh after a 500 ms trailing
  debounce. Covers external writes too (sync clients): Obsidian's file watcher
  turns them into the same events.
- vault `modify` and metadataCache `changed` (content: size, modified time,
  tags, emptiness) → refresh after a 2 s trailing debounce, so saves while
  typing do not walk the vault per save. `changed` arrives after `modify`
  (Obsidian parses after the save) and re-arms the debounce, so the refresh
  reads the parsed tags. A content change never postpones a pending
  structural refresh.
- A refresh that falls due while the view is hidden (`containerEl.isShown()`
  false — background tab, collapsed sidebar) is skipped and remembered;
  `onResize` (Obsidian calls it when the tab/sidebar is shown again) runs it.
- Every vault change counts, wherever it is: a drilled-in view still
  refreshes for files outside its folder. WHY-NOT a folder filter: at the
  vault root (the common case) it saves nothing, and moves out of the folder
  and the nearest-ancestor fallback make it easy to get wrong.

Cost: one refresh = one vault walk + tree build; ~55 ms walk, ~70 ms incl.
render for 10k notes on desktop (measured, e2e harness). A refresh only
re-renders `App` with new `data` under the same React key, so drill
(path-based nav), zoom/pan (`@visx/zoom` state in `TreemapViz`), filter terms,
open header popovers and the touch selection (by path) survive; hover is
tracked by path too, so a refresh under a resting pointer does not highlight
another tile. Content filter terms re-scan on each refresh (`data` dep), so
edits reach the content filter too (not e2e-covered). Guarded by
`e2e/heatmapLiveUpdate.e2e.ts`.

Folder targeting: the `file-menu` handler (`main.ts`) opens the view with
`{ folderPath }` (the OPEN target) in its view state. View state
(`viewModel/HeatmapViewState.ts`, per leaf, saved in workspace.json via
`getState`) also holds `currentFolderPath` — where the user is drilled in
now. `App` reports every nav change (`onFolderPathChange`, the raw path
intent); the host stores it and calls `workspace.requestSaveLayout()`. On
`setState` (layout restore after a reload, or a new open) App starts at
`currentFolderPath`, else `folderPath` (state saved by older versions has no
`currentFolderPath`). The vault root is saved as `currentFolderPath: ''`, not
undefined: JSON drops undefined keys, so a folder-targeted view backed out to
the root would come back at its open target. App is keyed by that START
folder: a different start remounts it, the same start keeps the live App and
its navigation. "Back" after a restore walks up to the parent as usual.
A CLOSED heatmap tab loses its leaf state; reopening via the vault-level
command/ribbon starts at `LastHeatmapFolderStore` (the last drill folder
viewed in any heatmap; the vault root after backing out), so the folder
choice survives close + reopen too.

Drill-down nav is PATH-based: `App` stores only `folderSegments` (vault-
relative folder path) and derives the ancestor trail / current root from the
canonical tree each render (`viewModel/folderTrail.ts`). WHY: TreemapViz
renders pruned/filtered COPIES — storing clicked nodes would pin navigation
to a stale copy (filter removals could never restore files; vault refreshes
would keep showing old subtrees). Folder clicks append the clicked node's
root-relative segments; "back" drops the last segment (one level at a time);
an unresolvable path (folder deleted/renamed, or not in the tree yet) renders
its nearest existing ancestor (vault root at worst) — `findNearestFolderTrail`.
The raw path is kept, so the folder shows again once it is back in the tree.

Folder-note following (setting `heatmapFollowsFolderNotes`, default ON, read
live): on workspace `file-open` of a FOLDER NOTE (`viewModel/FolderNoteRule.ts`:
name minus extension == its parent folder's name — INSIDE, `Projects/Projects.md`
— or == an existing folder next to it — SIBLING, `Projects.md` beside
`Projects/`; INSIDE wins when both apply), every open heatmap drills into that folder — same state change as clicking
it. `App` hands the host its drill function via
`registerFollowFolder` (like the zoom-reset relay). A folder absent from the
tree (e.g. created moments ago, before the debounced refresh) is ignored
rather than falling back to the root. Opening a non-folder note never moves
the view. Ceiling: `index.md` and `.excalidraw.md` folder notes are not
recognized.

Archive hiding: folders named `_archive` are hidden below the current view
root — `viewModel/pruneArchiveFolders.ts` prunes them (and folders left
empty by the prune) inside `TreemapViz` before layout. Scoping INTO an
archive (its file-tree context menu → "Open heatmap for folder") shows its
contents; backing out hides it again. While the view root is at or under an
`_archive` (`isWithinArchive` on App's derived trail), pruning is skipped
entirely — nested archives stay visible, so moving one archive under
another never loses visibility into it.

## Filtering

Include-only filter with two term kinds, OR across ALL terms
(`viewModel/heatmapConfig.ts`: `FilterTerm`):

- **path** — case-insensitive substring of the file's FULL vault path
  (folder names included).
- **content** — case-insensitive substring of file content. Resolved at the
  Obsidian boundary by `ContentTermMatcher`
  (`viewModel/ContentTermMatcher.ts`, wired in `PluginFactory`, injected
  into `App` as a prop): one pass over `VaultUtil.getTrackedTFiles()` with
  `cachedRead` per content-term-set change (no index; a failed read logs and
  counts as non-match). `App` runs a latest-wins effect (deps: content term
  set AND `data`, so renames re-resolve; file EDITS are accepted-stale like
  the rest of the tree) producing `contentMatchedPaths` — `undefined` means
  content filtering is inactive, an EMPTY set means "terms exist, nothing
  matched (or scan pending)".

The tree filter itself is pure: `viewModel/filterVaultTree.ts` (mirrors
`pruneArchiveFolders` — copy, drop non-matching leaves, prune emptied
folders, identity fast-path when inactive), composed AFTER archive pruning
in TreemapViz's `treeRoot` memo, so stats/legend automatically reflect the
filtered view. A zero-match active filter shows a centered empty-state
message with a "clear filters" escape hatch (removes ALL terms — the chips
may be scrolled out of view). Terms persist in
`HeatmapConfig.filterTerms` (data.json) — sticky
across restarts and drill-down. `FilterTermOps` normalizes UI adds (trim,
per-kind case-insensitive dedupe); `HeatmapConfigSanitizer` enforces the
same rules at the data.json boundary.

## Hide empty files

Config panel "Files" → "Hide empty files" (`HeatmapConfig.hideEmptyFiles`,
default off, sticky). "Empty" (`VaultUtil.isEmpty`, decided at the Obsidian
boundary from metadataCache, no file read) = 0 bytes, OR a plain `.md` note
whose sections are all frontmatter (`yaml`) or absent — a frontmatter-only
note IS empty; no cache entry yet → shown. Canvas/Excalidraw: only 0 bytes
counts (accepted gap). Pure `EmptyFileHiding.apply` composes after the filter
(before visit-time hiding), so stats/legend reflect it; when it hides every
file in view, the empty state says so and offers "show empty files" (instead
of the misleading "no filter match"). While any file in the current view is
hidden as empty, the header shows "N empty files hidden" (singular "1 empty
file hidden"; `EmptyFileHiding.hiddenNoticeText`) + a "Show" button that turns
the option off; nothing at 0 or with the option off. Emptiness updates live
with every content refresh (see "Live update").

`VaultNode` is a dual-purpose tree node: folders have `children`; leaves have
`path`, `type` (`md`/`canvas`/`excalidraw`), `size`, the three timestamps,
`totalFocusMs` (summed closed focus sessions, all users/devices), `tags` and
`isEmpty`.

## Component tree & state

```
App                     state owner: HeatmapConfig (color mode, gradient,
 │                      heat field, hot/cold thresholds, sizeBy + per-mode
 │                      sizing (curve + scales), filter terms), folder drill-down (folderSegments),
 │                      openPanel ('filter'|'field'|'info'|'config'|null —
 │                      at most ONE popover/panel open), contentMatchedPaths
 ├─ Header              actions only: breadcrumb + back, FilterGroup,
 │                      clustered-timestamps + hidden-notes banners, empty-files notice + Show, zoom reset (action lives in TreemapViz — bridged
 │                      up through a ref registered via registerResetZoom)
 │   └─ FilterGroup     filter icon trigger + removable term chips
 │                      (kind = glyph + tint + title, never color alone)
 ├─ FilterPopover       kind SegmentedToggle + Enter-to-add input
 ├─ FieldPopover        heat-field RadioGroup (SAME FIELD_OPTIONS as the
 │                      config panel — extracted to view/constants.ts)
 ├─ InfoPopover         title + stats + Legend (the collapsed header info)
 ├─ ConfigPanel         SegmentedToggle (color mode), HeatmapOptions
 │                      (field RadioGroup, gradient dropdown,
 │                      hot/cold RangeSliders), "Size" section (size-by
 │                      + curve SegmentedToggles, ACTIVE mode's per-type
 │                      scale RangeSliders)
 └─ TreemapViz          d3 treemap layout (useMemo), @visx/zoom pan/zoom,
     │                  hover + edge-flipping tooltip, filter empty-state,
     │                  all-unvisited empty-state ("size by content" CTA)
     ├─ FolderNode      click → drill into subtree (root-relative segments)
     ├─ CollapsedFolderNode  dense folder as ONE tile: name + "N files",
     │                  most-recent-file color, dashed border; click → drill in
     ├─ LeafNode        click → TileTapRules (mouse: open; touch: select);
     │                  wrapped title
     │                  top-left, active-field age ("3d ago" — created/modified/
     │                  visited per the timestamp field) bottom-right when the
     │                  tile fits title + blank line + label (TileLabelLayout)
     ├─ Tooltip         hover (mouse/pen only) ─┐ both render FileDetails
     └─ FileDetailsCard touch-selected file ─────┘ (name + stats) — one source
```

Popovers are always-rendered siblings of `#header` (it clips overflow),
shown via an `.open` class — the ConfigPanel pattern. All four panels close
on click-outside: App wraps the header chrome (header + popovers + config)
in one ref'd div and listens for pointerdown on its `ownerDocument` (popout
windows) while a panel is open. Esc dismissal is still ticketed.

Header icons (filter funnel / zoom-reset corners / info / config sliders /
chip ✕) are one lucide-style stroked-SVG family in
`view/components/icons.tsx` — colorless (`currentColor`), sized via CSS
(`.vt-icon`), uniform 28×28 triggers.

- Props drilling by design (small app, no context).
- Types are compile-time-safe unions: `ColorMode` (`type | heatmap`),
  `HeatField` (`createdAt | lastModifiedAt | lastVisitedAt`) and
  `GradientKey` (`nature | ember | mono`) — see `view/constants.ts`.
- Pure color/format helpers live in `view/utils.ts` (unit-tested).

## Config persistence

Config panel state is `HeatmapConfig` (`viewModel/heatmapConfig.ts`):
color mode, gradient, heat field, plus `BoundedValue`s — every slider
carries its own USER-EDITABLE `min`/`max` bounds alongside its `value`
(`RangeSlider` renders bound inputs flanking the track).

The config is persisted in the plugin's `data.json` (`settings.heatmap`)
so it sticks across restarts:

- `App` writes every change through `HeatmapConfigStore`
  (`viewModel/HeatmapConfigStore.ts`), handed in by `VaultTreemapView`
  from `PluginFactory`.
- `PluginHeatmapConfigStore` DEBOUNCES saves (slider drags fire a change
  per pixel) and flushes pending writes on plugin unload. `load()` returns a
  still-debounced pending config, so closing and reopening a heatmap inside
  the debounce window keeps the latest change.
- `HeatmapConfigSanitizer` validates the persisted shape at load
  (data.json is user-editable): invalid fields fall back to defaults,
  out-of-bounds values are clamped, `hot < cold` is enforced.
- Two heatmap views open at once each hold their own state; last save
  wins, and a view picks up persisted config when (re)opened.

## Opening a file (Back returns to the heatmap)

`VaultTreemapView` is a navigable view (`navigation = true`). `ObsidianFileOpener`
opens a file the way an Obsidian link click does: `openLinkText(path, '/',
Keymap.isModEvent(click))`.

- **Plain click / touch Open**: the note replaces the heatmap IN ITS OWN tab
  (the heatmap's tab is the active one). Obsidian records the heatmap's view
  state (incl. `currentFolderPath`) in that tab's history, so Back (tab ←,
  Ctrl/Cmd+Alt+Left, mouse back) remounts the heatmap at the same drilled-in
  folder, and Forward returns to the note. A PINNED heatmap tab is never
  replaced — Obsidian opens a new tab instead.
- **Mod-click / middle-click** (`auxclick`, button 1): new tab (Mod+Alt =
  split, Mod+Alt+Shift = window); the heatmap stays.
- **Side effect (Obsidian convention for navigable views, like Graph/Canvas)**:
  ANY plain "open in current tab" (file explorer, quick switcher, links in a
  sidebar) also replaces the heatmap when its tab is the active or most
  recently used one — Back restores it. Pin the heatmap tab to keep it.

The React side stays Obsidian-agnostic: it passes the native click
(`FileOpenTrigger`) through `IFileOpener`; the boundary reads it. Covered by
`e2e/heatmapBackNavigation.e2e.ts` (same tab + Back/Forward, status bar
class, Mod-click, middle-click, Back after a reload-restored heatmap).

## Touch input

Pure rules in `viewModel/TileTapRules.ts` (unit-tested), decided PER EVENT
from the pointer type (a touchscreen laptop mixes both):

- **Mouse / pen** (unchanged): hover shows the tooltip, a click opens the file
  or drills into a folder.
- **Touch**: a tap on a file tile SELECTS it (accent ring) and docks a
  `FileDetailsCard` at the bottom of `#viz` — full name, the tooltip's stats
  (shared `FileDetails`), a touch-sized **Open** and a close button (tiles
  cover nearly all of the canvas, so "tap empty space" alone is a thin
  target). Open, or a second tap on the selected tile, opens the file; another
  tile moves the selection; empty space closes the card; a folder (incl.
  collapsed) drills in at once and closes it. Long-press is NOT used (Obsidian
  mobile = context menu).

Mechanics (`TreemapViz`): the pointer kind comes from the canvas's latest
`pointerdown` (capture) — every `click` has its own. A touch tap is handled on
its ONE `click`; hover listens to POINTER events only, so the browser's compat
mouse events after a tap neither flash the tooltip nor act twice. A pan/drag
never reaches the handlers: @visx/zoom's @use-gesture drag (`filterTaps`)
swallows the click that ends a drag; the canvas sets `touch-action: none` so the
browser never claims a touch pan as a scroll (pointercancel), and `#viz` carries
`data-ignore-swipe` so Obsidian mobile's drawer swipe (a bubble-phase
`touchstart` on `.workspace`; undocumented, verified on 1.14.4 Android) skips
touches that start on the canvas; swipes elsewhere still open the drawers
(`e2e/heatmapMobileSwipe.e2e.ts`, via `app.emulateMobile`).
Tiles stop click propagation, so a click
reaching the svg means empty space. The selection is a file PATH; the card
derives from the rendered leaves (a refresh/filter that removes the file
closes the card and drops the selection). Covered by `e2e/heatmapTouchTap.e2e.ts` (real CDP touch input).

## Dense-folder collapse

`viewModel/partitionTreemapNodes.ts` splits the laid-out treemap (top-down)
into rendered folders, collapsed folders and leaves. A folder below the view
root whose rect gives each of its files (all depths) less than
`MIN_AREA_PER_FILE_PX2` (32×32 px — fixed, independent of the label font) on average
collapses into ONE `CollapsedFolderNode` tile; its subtree is not rendered.
The tile is colored like its most recent file (max of the active heat field;
all-null → first file) in both color modes. This bounds rendered file tiles
to ≈ viewport area / 1024 regardless of vault size (perf). Header stats and
the filter empty-state still count ALL laid-out files (computed from the full
hierarchy, not the partition). A collapsed tile's area is the d3 sum of its
files' tile values, so it follows the active sizing mode, curve and scales.
It carries the UNION of its laid-out files' attention marks (see "Attention
marker"), so a tagged note shows without drilling in.

Ceiling: decided on the UNZOOMED layout — zooming in does not expand
collapsed folders (upgrade path: re-partition per zoom scale); the view
root's own direct files never collapse.

## Tile labels

Pure rules in `viewModel/label/` (DOM-free; unit-tested with a fake measurer):

- `LabelLineFitter` breaks a name into lines by MEASURED char widths — at
  whitespace, after `-` `_` `.`, or next to any CJK char (a token with no break
  point breaks anywhere); the last allowed line ends in "…" when cut.
- `TileLabelLayout` decides show/hide + placement from the tile's ON-SCREEN
  (zoomed) size: file titles wrap over as many lines as fit; collapsed-folder
  titles and folder headers are one line; a shown corner label reserves its own
  bottom line (the title never overlaps it). So zooming in reveals names.
- Tag line: a file tile shows its note tags (`#a #b`, frontmatter + inline via
  metadataCache `getAllTags`, deduplicated case-insensitively, first spelling
  wins; md only — not canvas/Excalidraw) on ONE smaller line right under the
  name, only in height the name left unused and never over the corner band —
  the name keeps priority. `TagLineFitter`: all tags; else the whole tags that
  fit + " …"; else the first tag cut with "…" if ≥ 2 chars of it stay; else
  hidden. Font `.leaf-node__tags` (9 px). Tags are read once per tree build
  (`VaultUtil.getTags` → `TrackedFile.tags` → `buildLeafNode` → `VaultNode.tags`);
  tags update live with every content refresh (see "Live update").
- Labels render inside a `scale(1 / zoom)` group (`TileLabelText`, one
  `<tspan>` per line) → constant on-screen font size at every zoom.
  NOT `<foreignObject>`: iOS WebKit misplaces it under transformed parents.
- Font size lives only in `styles.css` (`.leaf-node__label`, 11 px);
  `view/label/CanvasLabelFontProbe` reads the rendered fonts once per mount and
  measures chars with canvas `measureText`, cached per char. Line height
  (1.2 em) and show thresholds derive from that size.
- Perf: fitting is memoized per node on (size, zoom scale, text), so pan and
  hover never re-fit; layout is untouched by zoom.

## Attention marker

Configurable marks centered on a file tile whose note carries a marker's tag:
rings (circle markers) and squares, NESTED when a note matches several
markers. Each mark sits over a darker halo — readable on any fill, light + dark.

- Settings (Settings → Visit History → "Heatmap attention markers"; NOT in the
  in-view config panel): `attentionMarkers` = list of
  `{shape: 'circle'|'square', tags, color: #rrggbb, order: integer}`
  (`AttentionMarkerSetting`). One row per marker (shape dropdown, tags text,
  color picker, order, remove) + "Add marker" (`AttentionMarkersSettingSection`;
  same rows on the declarative and the imperative path; rows never re-sort).
  Defaults (`AttentionMarkerDefaults`): square `#fail, #failure` red order 1 ⊃
  ring `#decision, #action` orange order 2 ⊃ ring `#wait` magenta order 3.
  `AttentionMarkerSettingsSanitizer` validates at load (bad entry dropped, bad
  color → shape default, non-integer order → list position); when
  `attentionMarkers` is absent it builds these 3 from the legacy keys
  `squareAttentionTags/Color`, `attentionTags`/`attentionRingColor`,
  `innerAttentionTags`/`innerAttentionRingColor` (never re-saved; cleanup after
  2027-June).
- Rules: `AttentionTagRule` owns the list format (trim, `#` added, empties
  dropped, case-insensitive dedupe) and the match (exact tag,
  case-insensitive; `#decision` does not match `#decision/done`).
  `AttentionMarkerRule` sorts the markers once — `order` ascending, then the
  tags text (case-insensitive), then list position — and returns the matched
  marks outermost first (`marksFor`); one cached array per match set (stable
  identity for memoization). md only — matches `VaultNode.tags` (Obsidian's
  `getAllTags`: on 1.12.7 a comma-string `tags: a, b` or the singular `tag:`
  key yields NO tags, so no mark — pinned by e2e; we follow Obsidian).
- Placement: `AttentionMarkerLayout` (via `TileLabelLayout`), on-screen px in
  a `scale(1 / zoom)` group (`AttentionMarker`), at the tile's center. The
  stack GROWS OUTWARD: the INNERMOST mark's extent (incl. halo) = the base size
  = 38% of the tile's shorter ON-SCREEN side, clamped 20–64 px (a lone mark has
  exactly this size). Each outer mark wraps the one inside it: hole = child
  extent + gap (a ring around a square circumscribes it: × √2), plus its halo
  on both sides. Band widths (ring/frame strokes, halos, gap) are fixed per
  stack, derived from the base size — outer rings do not get fatter. A stack
  wider than the shorter side − 2 × 3 px padding scales down uniformly; if the
  base would drop below 20 px, marks are dropped from the INNERMOST end (lowest
  priority, never the middle) until the rest fits — the new innermost takes the
  base size (a square left innermost is filled). Only a tile too small for the
  outermost mark alone (shorter side < 26 px) shows nothing.
  Circles are always rings; a square with a mark inside is a FRAME, the
  innermost square is FILLED. Mark colors are inline per-node strokes/fills;
  the halo color is in `styles.css`. Labels keep their full width and paint
  over the marks. Not on the tooltip / touch details card.
- DOM hooks: `data-attention-marker` on the group; per mark
  `data-attention-shape` + `data-attention-depth` (0 = outermost);
  `data-attention-square-hole` on a frame.
- Collapsed (grouped) folder tiles: `AttentionMarkerRule.marksForAny` = the
  UNION over the tile's laid-out files (after prune/filter/hiding — `leaves()`
  of the laid-out node; memoized per node), placed with the same rules and
  drawn by the same `AttentionMarker`; name + count paint over it.
- Live: the settings tab saves, then calls `refreshOpenHeatmaps` (debounced);
  `VaultTreemapView.refresh` builds the rule from
  `ConfigProvider.getAttentionMarkers()`.

## Heatmap coloring

- `heatColor(ts)`: newer than `hotMs` → hot color; older than `coldMs` →
  cold color; in between → RGB interpolation; `null` timestamp → `nil` color
  at reduced opacity ("no data").
- Thresholds come from the config panel's age unit (minutes / hours / days,
  default days). Each unit keeps its own hot/cold sliders (values + editable
  bounds); switching units never converts or overwrites another unit's.
  `LeafColorRule.settingsOf` converts the active unit to ms (`MS_PER_AGE_UNIT`).
- **Clustered-timestamps banner**: sync tools stamp every downloaded file
  with the download time (modified AND created; visit history never syncs),
  so a freshly synced vault renders in one uniform color. When the laid-out
  files of the CURRENT view (after prune/filter/visit-time hiding) are
  clustered on the color field, the header explains it ("N of M notes have
  the same modified time, probably from a sync…"; wraps to two lines — no
  hover on touch). Rule: `core/util/time/TimestampClusterDetector` (≥50% of
  ≥20 files inside one 60 s window; returns the members so a restore can
  target them); gating: `viewModel/ClusteredTimestampsRule` (heatmap color
  mode + modified/created only; App drops a finding stale vs. the live
  field). Stateless — derived per render, no "last sync" state.
- **Restore from git**: when `.git` is a FOLDER at the vault root, a
  modified-time banner (not created — the restore never sets created times)
  carries a "Restore from git" button; the command
  `restore-modified-times-from-git` runs the same `GitMtimeRestoreAction`.
  Targets = tracked files in the vault-wide mtime cluster (same detector,
  all files). After a confirm modal: hash each target (git blob id), walk
  history from HEAD newest → oldest (`GitCommitTimeResolver`: a file's time
  = the newest commit whose version is HEAD's and none of its parents'; folders
  whose tree id equals a parent's are never opened; stops when all are dated,
  at 20k commits or the shallow boundary — never stamping the boundary), then
  write: re-read the bytes, and only if still HEAD's version write the SAME
  bytes back with the commit time (`Vault.modifyBinary` + `{ mtime }`, so
  `TFile.stat.mtime` updates). Edited/uncommitted/older files keep their mtime
  (also files whose line endings git converted — skipped, the safe side).
  Read errors write nothing. Open heatmaps re-read afterwards
  (`refreshOpenHeatmaps`). Reads `.git` via isomorphic-git (pure JS, local
  read APIs only — no `http`) over a read-only DataAdapter fs, so it runs on
  mobile; `Buffer` is bundled via esbuild `inject` (no global assigned).
  Ceiling: isomorphic-git loads packfiles into memory; ~15 ms per commit on
  the Android emulator (1.5k commits ≈ 22 s).

## Tile sizing

Pure rules in `viewModel/tileSize.ts`; `App` resolves the ACTIVE mode into a
`TileSizing` (slider bounds stripped) for `TreemapViz`.

- **Size by** (`HeatmapConfig.sizeBy`): `contentSize` (bytes, default) or
  `visitTime` (`totalFocusMs` in SECONDS — so a few seconds of focus isn't
  thousands of units).
- **Curve** per mode: `linear` = raw, `sqrt` = √raw, `log` = log1p(raw).
  Default `sqrt` for BOTH modes — keeps a few huge files / heavily visited
  daily notes from swallowing the map. Behavior change: the content view was
  linear before; upgraded configs (no curve saved) get `sqrt`.
- Tile value = `curve(raw) × typeScale`, NOT rounded (sqrt/log values are
  small; rounding would erase their differences). Content raw is floored at
  1 byte BEFORE the curve so 0-byte notes stay visible.
- Each mode saves its own curve + per-type scales (`sizing.contentSize` /
  `sizing.visitTime`); switching modes never touches the other's values.
  Content defaults down-weight canvas ×0.3 / excalidraw ×0.2 so prose
  dominates; visit-time defaults are ×1 for all types. The sanitizer still
  reads the pre-per-mode top-level `scales` key as the content scales
  (legacy read, cleanup after 2027-April).
- **Hidden notes** (visit-time only): notes with no focus time are LEFT OUT
  of the layout (`hideUnvisitedFiles`, after archive pruning and filters);
  folders left empty disappear. The header banner (`N notes hidden · no
  visit history`, full sentence on hover) counts them for the CURRENT view.
  If every note in the view is hidden, an empty state offers "size by
  content". Raw `.excalidraw` files never get a doc id, so they are always
  hidden here (accepted gap). Visit times refresh when a session is
  recorded (i.e. once it closes — ~10 s after leaving the note).
- Tooltip shows "visited for" (total focus) and "tile size" — the active
  computation, e.g. `sqrt(12.3 KB) ×0.30` or `log(3h 05m) ×1.00`.

## Styling

All styles in `styles.css` at plugin root (class-based; inline styles only
for computed values like gradient previews and per-node cell fills).

Theme-awareness: chrome AND the treemap canvas derive from Obsidian theme
vars (`--vt-*` mapping at the top of `styles.css`). Folder chrome uses
`color-mix` over `--vt-text`/`--vt-bg` (depth tiers `folder-node__bg--d1..d4`,
deeper = closer to text color); folder headers outrank the file names inside
them — semibold muted text, top level bold full text (`.folder-node__label`,
10 / 12 px; must stay inside the 16 / 20 px header strip), collapsed-folder
names get a brighter fill + heavier halo (paint only, same font as file names
so their fit stays exact); leaf labels are white with a dark halo
(`paint-order: stroke`) so they stay readable over any cell color in both
themes; `body.theme-light` swaps the type fg tints to their darker badge
shades for chip/badge contrast. Floating surfaces (popovers, config panel,
tooltip) carry a two-part elevation shadow; all custom controls have an
accent `:focus-visible` ring (Obsidian's native button chrome is stripped
within the view).

Button rules are written as `.vault-heatmap-view button.<class>`, not
`.vault-heatmap-view .<class>`: Obsidian for tablets adds
`.is-tablet button:not(.clickable-icon) { padding: 4px 20px }` (specificity
0,2,1), which beats a 0,2,0 class rule and squeezed the 28px icon buttons'
SVGs to 0 width. A new `<button>` class in the view must follow the same
pattern (the details card's Open/close do). Anything rendered INSIDE `#viz`
(the details card) must also out-specify the canvas rule `#viz svg` (100% size,
grab cursor) for its own icons. Check on the tablet emulator (`docs/android-tablet-testing.md`).
The same applies to text inputs: Obsidian mobile's `.is-mobile input[type="text"]
{ width: 100% }` (0,2,1) widened the slider bound inputs and squeezed the range
tracks to 0px, so their rule carries an extra class (0,3,0).

Narrow panes (phone, tablet split view): the breadcrumb shrinks first and
ellipsizes (full path in its title), and below a 480px pane width (a container
query on `.vault-heatmap-view`) the header tightens its gaps and hides the
`field:` button — the config panel's timestamp-field radios do the same job.
Covered by `e2e/heatmapMobileLayout.e2e.ts`.
