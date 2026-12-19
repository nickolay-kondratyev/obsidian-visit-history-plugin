/**
 * A treemap leaf paired with the facts the "already open?" guards need.
 *
 * Kept obsidian-free (predicates precomputed at the Obsidian boundary in
 * main.ts) so the selection logic is a pure, unit-testable function.
 *
 * @typeParam L - the leaf handle type (WorkspaceLeaf in production).
 */
export interface HeatmapLeafCandidate<L> {
  readonly leaf: L;
  /** Vault folder the view is CURRENTLY drilled into; undefined = vault root. */
  readonly currentFolderPath: string | undefined;
}

/**
 * Selects the existing heatmap leaf to reveal instead of opening a new one.
 */
export class HeatmapLeafFinder {
  private constructor() {}

  /**
   * The first already-open heatmap leaf — whatever it shows (vault root,
   * drilled into a folder, folder-targeted) — or `null` when none: the caller
   * then opens a new heatmap. Revealing keeps that tab's state (drill, zoom,
   * filters). A deferred (restored, never-shown) leaf counts too: it IS open.
   */
  static firstLeaf<L>(
    candidates: ReadonlyArray<HeatmapLeafCandidate<L>>,
  ): L | null {
    return candidates[0]?.leaf ?? null;
  }

  /**
   * The first candidate (vault-level or folder-targeted) currently drilled
   * into `folderPath`, or `null` when none — the caller then opens a new
   * heatmap at that folder. The vault root is NOT a folder here: a root
   * target goes through the vault-level open ({@link firstLeaf}).
   */
  static firstLeafAtFolder<L>(
    candidates: ReadonlyArray<HeatmapLeafCandidate<L>>,
    folderPath: string,
  ): L | null {
    return candidates.find(c => c.currentFolderPath === folderPath)?.leaf ?? null;
  }
}
