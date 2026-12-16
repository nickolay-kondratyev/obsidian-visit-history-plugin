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
  /** Vault-LEVEL heatmap (opened with no target folder), not folder-targeted. */
  readonly isVaultLevel: boolean;
  /** Currently RENDERING the whole-vault root (not drilled into a folder). */
  readonly isAtVaultRoot: boolean;
  /** Vault folder the view is CURRENTLY drilled into; undefined = vault root. */
  readonly currentFolderPath: string | undefined;
}

/**
 * Selects the existing heatmap leaf to reveal instead of opening a new one.
 */
export class HeatmapLeafFinder {
  private constructor() {}

  /**
   * The first candidate that is a vault-level heatmap currently at the vault
   * root, or `null` when none — the caller then opens a new heatmap. A
   * drilled-in or folder-targeted view never blocks a fresh vault-level open
   * (owner decision).
   */
  static firstVaultRootLeaf<L>(
    candidates: ReadonlyArray<HeatmapLeafCandidate<L>>,
  ): L | null {
    return candidates.find(c => c.isVaultLevel && c.isAtVaultRoot)?.leaf ?? null;
  }

  /**
   * The first candidate (vault-level or folder-targeted) currently drilled
   * into `folderPath`, or `null` when none — the caller then opens a new
   * heatmap at that folder. The vault root is NOT a folder here: use
   * {@link firstVaultRootLeaf} for it.
   */
  static firstLeafAtFolder<L>(
    candidates: ReadonlyArray<HeatmapLeafCandidate<L>>,
    folderPath: string,
  ): L | null {
    return candidates.find(c => c.currentFolderPath === folderPath)?.leaf ?? null;
  }
}
