/**
 * The slice of Obsidian's `App` the store needs: vault-scoped localStorage
 * (per vault AND per device — never synced). `App` satisfies it structurally.
 */
export interface VaultLocalStorage {
  loadLocalStorage(key: string): unknown;
  saveLocalStorage(key: string, data: unknown): void;
}

/**
 * Remembers the folder the user last viewed in ANY heatmap view (the drill
 * folder each view reports; undefined = vault root), so the status-bar button
 * and a fresh vault-level open (command/ribbon) reopen the heatmap there.
 *
 * WHY vault-scoped localStorage (not data.json): a folder path only means
 * something in its own vault, and the value changes on every drill — it must
 * neither sync to other devices nor rewrite data.json per click.
 */
export class LastHeatmapFolderStore {
  static readonly STORAGE_KEY = 'visit-history-last-heatmap-folder';

  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: VaultLocalStorage) {
  }

  /** The last viewed folder path; undefined = vault root (also when nothing is stored yet). */
  get(): string | undefined {
    const stored = this.storage.loadLocalStorage(LastHeatmapFolderStore.STORAGE_KEY);
    // Boundary: localStorage is user-editable — anything but a non-empty string means the root.
    return typeof stored === 'string' && stored !== '' ? stored : undefined;
  }

  /** Records the folder a heatmap now shows; undefined = vault root. Listeners fire only on a change. */
  set(folderPath: string | undefined): void {
    if (folderPath === this.get()) return;
    // null clears the entry (Obsidian's documented contract).
    this.storage.saveLocalStorage(LastHeatmapFolderStore.STORAGE_KEY, folderPath ?? null);
    for (const listener of this.listeners) listener();
  }

  /** Calls `listener` after each change of the stored folder. Returns the unsubscribe function. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
