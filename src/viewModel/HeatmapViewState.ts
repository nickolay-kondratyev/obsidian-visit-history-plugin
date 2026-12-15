/**
 * The heatmap leaf's persisted view state (Obsidian workspace.json and leaf
 * history, via VaultTreemapView getState/setState). Per leaf.
 */
export interface HeatmapViewState {
  /**
   * OPEN target: the folder the view was opened for (file-tree context menu),
   * or undefined for a vault-level heatmap. Never changes by drilling.
   */
  readonly folderPath: string | undefined;
  /**
   * The folder the user is CURRENTLY drilled into (vault-relative), or
   * undefined at the vault root. Restored on reload; state saved by older
   * versions (or a fresh open) lacks it — parse then yields {@link folderPath}.
   */
  readonly currentFolderPath: string | undefined;
}

/**
 * Saved form of {@link HeatmapViewState}. Parses untrusted saved state (junk
 * values read as absent) and serializes it back.
 */
export class HeatmapViewStateCodec {
  /**
   * Saved `currentFolderPath` of the vault root. WHY not undefined: JSON drops
   * undefined keys, so a root position would read back as "field absent" and
   * restore a folder-targeted view at its open target instead of the root.
   */
  private static readonly SAVED_VAULT_ROOT = '';

  private constructor() {}

  static parse(state: unknown): HeatmapViewState {
    const folderPath = HeatmapViewStateCodec.folderPathField(state, 'folderPath');
    const savedCurrent = HeatmapViewStateCodec.field(state, 'currentFolderPath');
    let currentFolderPath: string | undefined;
    if (typeof savedCurrent !== 'string') currentFolderPath = folderPath; // absent/junk → open target
    else if (savedCurrent === HeatmapViewStateCodec.SAVED_VAULT_ROOT) currentFolderPath = undefined;
    else currentFolderPath = savedCurrent;
    return { folderPath, currentFolderPath };
  }

  static serialize(state: HeatmapViewState): Record<string, unknown> {
    return {
      folderPath: state.folderPath,
      currentFolderPath: state.currentFolderPath ?? HeatmapViewStateCodec.SAVED_VAULT_ROOT,
    };
  }

  /** A non-empty string field, else undefined ('' would mean the vault root anyway). */
  private static folderPathField(state: unknown, key: string): string | undefined {
    const value = HeatmapViewStateCodec.field(state, key);
    return typeof value === 'string' && value !== '' ? value : undefined;
  }

  private static field(state: unknown, key: string): unknown {
    if (typeof state !== 'object' || state === null || !(key in state)) return undefined;
    return Reflect.get(state, key);
  }
}
