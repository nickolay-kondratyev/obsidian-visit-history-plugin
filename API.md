# Visit History — API for other plugins

Read visit stats, heatmap colors, color settings and attention markers from your own Obsidian plugin.

- **Read-only**: nothing behind the API writes any file (not even doc ids).
- **Desktop and mobile.**
- **Paths are vault-relative** (e.g. `notes/a.md`), like `TFile.path`.

## 1. Get the API

The API is the `api` field of the Visit History plugin (id `visit-history`).
It is set only once Visit History is ready (Obsidian's layout is ready and the
vault is fully indexed): **if `api` exists, it is ready** — there is nothing to
poll. Plugins load in no fixed order, so handle both cases:

```ts
import { App, Events, Plugin } from 'obsidian';
import type { VisitHistoryApi } from './VisitHistoryApi'; // the block in section 2

/** `app.plugins` is not in Obsidian's public typings — the usual cross-plugin cast. */
function getVisitHistoryApi(app: App): VisitHistoryApi | undefined {
  const plugins = (app as App & { plugins: { getPlugin(id: string): { api?: VisitHistoryApi } | null } }).plugins;
  return plugins.getPlugin('visit-history')?.api;
}

export default class MyPlugin extends Plugin {
  private visitHistory: VisitHistoryApi | undefined;

  onload(): void {
    // Visit History already ready: pick it up once OUR layout-ready runs.
    this.app.workspace.onLayoutReady(() => {
      const api = getVisitHistoryApi(this.app);
      if (api) this.connect(api);
    });
    // Visit History not ready yet (or re-enabled later): it announces itself.
    // (Custom event names are not in Obsidian's Workspace typings → upcast to Events.)
    this.registerEvent(
      (this.app.workspace as Events).on('visit-history:api-ready', (api) => this.connect(api as VisitHistoryApi)),
    );
  }

  private connect(api: VisitHistoryApi): void {
    if (this.visitHistory === api) return; // both paths fired for the same instance
    this.visitHistory = api;
    // Re-query what you show whenever colors/stats may have changed.
    // this.register(...) unsubscribes on YOUR plugin's unload.
    this.register(api.onChangeV1(() => this.refreshColors()));
    this.refreshColors();
  }

  private refreshColors(): void {
    // Re-fetch per use: a held api keeps answering after Visit History is
    // disabled, but stops notifying — this way you notice it is gone.
    const api = getVisitHistoryApi(this.app);
    if (!api) return;
    void api.getFileColorV1('notes/a.md').then((color) => {
      if (color) console.log(color.fill, color.hasData);
    });
  }
}
```

When Visit History is disabled, `getPlugin('visit-history')` returns `null`
(and its `api` is `undefined`) — treat the data as unavailable. An `api` object
you kept still answers reads but never notifies again, so look it up again
before use (as `refreshColors` does above).

## 2. The interface

Copy this into your plugin (the source of truth is
[`src/api/VisitHistoryApi.ts`](src/api/VisitHistoryApi.ts)):

```ts
export interface VisitHistoryApi {
  /**
   * The file's color using the CURRENT heatmap color settings — exactly what the
   * heatmap draws for its tile (un-hovered). undefined = not a tracked file.
   */
  getFileColorV1(path: string): Promise<FileColorV1 | undefined>;

  /**
   * Visit stats across ALL users and devices, closed sessions only.
   * undefined = not a tracked file. Never visited → { lastVisitMs: null, totalFocusMs: 0 }.
   */
  getVisitStatsV1(path: string): Promise<VisitStatsV1 | undefined>;

  /**
   * The CURRENT heatmap color settings, resolved to plain values: what files are
   * colored by, and the colors + age thresholds in use. For coloring your own
   * elements; for a file's color prefer getFileColorV1. Settings are read at call
   * time; the result is a copy. How to turn it into a color: section 3 below.
   */
  getColorSettingsV1(): ColorSettingsV1;

  /**
   * The user's attention markers (Settings → Visit History → "Heatmap attention
   * markers"): notes carrying ANY of a marker's `tags` get its mark. OUTERMOST
   * first — already in stacking order, so draw matched markers in this order,
   * each nested inside the previous one. Settings are read at call time; the
   * result is a copy (editing it changes nothing here). Empty = no markers.
   * Matching + drawing rules: docs/attention-marker-rendering.md.
   */
  getAttentionMarkersV1(): AttentionMarkerV1[];

  /**
   * Called (no arguments) when colors/stats/attention markers may have changed. Returns unsubscribe —
   * call it on your plugin's unload.
   */
  onChangeV1(callback: () => void): () => void;
}

export interface FileColorV1 {
  /** '#rrggbb' */
  fill: string;
  /** false → fill is the "no data" color (e.g. never visited); the heatmap dims these. */
  hasData: boolean;
}

export interface VisitStatsV1 {
  /** Most recent session START (epoch ms), or null if never visited. */
  lastVisitMs: number | null;
  /** Sum of all closed session durations (ms); 0 if never visited. */
  totalFocusMs: number;
}

export interface ColorSettingsV1 {
  /** 'time' = by the age of `timeField`; 'type' = by file type (`typeFills`). */
  colorBy: 'time' | 'type';
  /** The time that is colored when `colorBy` is 'time'. */
  timeField: 'visited' | 'modified' | 'created';
  /**
   * Age (ms) up to which the color is fully `gradient.hot`. Normally < coldFromAgeMs, but NOT
   * guaranteed (the user can edit the slider bounds past each other): test this one first.
   */
  hotUntilAgeMs: number;
  /** Age (ms) from which the color is fully `gradient.cold`. */
  coldFromAgeMs: number;
  /** The gradient the user picked, each `#rrggbb`. noData = no time known (e.g. never visited). */
  gradient: { hot: string; cold: string; noData: string };
  /** Fill per file type, each `#rrggbb`. */
  typeFills: { md: string; canvas: string; excalidraw: string };
}

export interface AttentionMarkerV1 {
  /** circle = always a ring; square = filled, or a frame when another mark is drawn inside it. */
  shape: 'circle' | 'square';
  /** `#`-prefixed, no case-insensitive repeats. Empty = matches no note. */
  tags: string[];
  /** `#rrggbb`. */
  color: string;
}
```

## 3. What the values mean

- **Tracked file** = a note (`.md`), canvas, or Excalidraw drawing that the
  heatmap shows. Anything else (missing file, other extension, the plugin's own
  legacy history folders) → `undefined`.
- **Colors mirror the heatmap settings** the user picked: color mode (by
  **type**, or by **time**), the time field (**visited** / **modified** /
  **created**), gradient, and hot/cold age thresholds. If the heatmap colors by modified
  time, so does the API. Settings are read on every call.
- **Visits count once the session closes** — the user navigates away, switches
  windows, opens Settings, or goes idle. An open session is not counted yet.
- **All users and devices** in the vault are included (per-device history only
  syncs if the vault's sync copies dot-folders).
- **Using the color settings** (`getColorSettingsV1`) for your own elements, the
  way the heatmap does:
  - `colorBy: 'type'` → the file type's `typeFills` color; ignore the rest.
  - `colorBy: 'time'` → `age = Date.now() - time`. Test in this order (the first
    match wins, also when the two ages overlap): no time → `gradient.noData`.
    `age <= hotUntilAgeMs` → `gradient.hot`. `age >= coldFromAgeMs` →
    `gradient.cold`. In between, mix hot → cold linearly per RGB channel with
    `t = (age - hotUntilAgeMs) / (coldFromAgeMs - hotUntilAgeMs)`.
  - The heatmap draws tiles at opacity 0.88 (0.55 when there is no data) with
    `colorBy: 'time'`, and at 0.78 with `colorBy: 'type'`.
  - Colors do not depend on the light / dark theme.
- **Attention markers are data only**: you match the tags and draw the marks
  yourself. To look similar to the heatmap, follow
  [docs/attention-marker-rendering.md](docs/attention-marker-rendering.md).
  Older Visit History versions lack `getAttentionMarkersV1` and
  `getColorSettingsV1` — feature-detect them (section 4).
- **`onChangeV1` fires** after the heatmap settings are saved (any heatmap
  setting, so expect some calls where colors did not change), after the
  attention markers are edited, and after each saved visit session. It does NOT fire on file edits, renames, or deletes —
  listen to Obsidian's vault events for those. A throwing callback is logged and
  never affects other callbacks.

## 4. Versioning

Versioning is **per method**: every method and payload type ends in `V<n>`.

- A `V1` method's shape **never changes**.
- An incompatible change adds a new method (`getFileColorV2`) **alongside** the
  old one.
- There is no global API version. Feature-detect instead (declare newer
  methods as optional in your copy of the interface, e.g. `getFileColorV2?: …`):

```ts
if (typeof api.getFileColorV2 === 'function') {
  // newer Visit History
} else {
  // fall back to getFileColorV1
}
```
