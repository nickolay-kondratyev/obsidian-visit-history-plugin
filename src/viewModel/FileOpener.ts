import { App, Keymap } from 'obsidian';

/**
 * The user's click (or middle-click) that asked to open a file. A plain DOM
 * event — the React side stays Obsidian-agnostic; the Obsidian boundary reads
 * its modifier keys/button to pick where the file opens.
 */
export type FileOpenTrigger = MouseEvent;

/**
 * Abstraction for opening a vault file by its path.
 *
 * The view components depend on this interface — never on Obsidian APIs directly.
 * The Obsidian-specific wiring lives in ObsidianFileOpener and is created
 * in VaultTreemapView (the boundary between Obsidian and React).
 */
export interface IFileOpener {
  /**
   * Open a file like an Obsidian link click: a plain click replaces the
   * heatmap in its own tab (so Back returns to it); a Mod-click or
   * middle-click opens a new tab and keeps the heatmap.
   * @param path — full vault path, e.g. "Projects/Alpha/overview.md"
   * @param trigger — the click that asked for it (decides the target tab)
   */
  openFile(path: string, trigger: FileOpenTrigger): void;
}

/**
 * Obsidian-backed implementation of {@link IFileOpener}.
 *
 * Wraps `app.workspace.openLinkText()` — the same path Obsidian uses for an
 * internal-link click, so tab choice follows Obsidian's conventions.
 * Constructed in VaultTreemapView with the Obsidian App instance.
 */
export class ObsidianFileOpener implements IFileOpener {
  constructor(private readonly app: App) {}

  openFile(path: string, trigger: FileOpenTrigger): void {
    // Keymap.isModEvent: false for a plain click → the active leaf, which is
    // the heatmap's own (it was just clicked; navigable views are reused, so
    // the heatmap enters that tab's Back history). 'tab'/'split'/'window' for
    // Mod/Mod+Alt/Mod+Alt+Shift or a middle click. A pinned heatmap tab is
    // never replaced — Obsidian opens a new tab then.
    void this.app.workspace.openLinkText(path, '/', Keymap.isModEvent(trigger));
  }
}
