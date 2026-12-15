/**
 * Tree node for the vault heatmap visualization.
 *
 * Dual-purpose type:
 * - Folder nodes have `children`, no file-specific fields.
 * - Leaf nodes have `type`, `size`, and timestamp fields, no `children`.
 *
 * Used by:
 * - `buildVaultTree` (viewModel) — constructs the tree from vault files
 * - View components — render the tree as SVG
 *
 * Relationship to FileTimeMetadata:
 * - `FileTimeMetadata` (src/core/data/FileTimeMetadata.ts) is the flat per-file
 *   tracking record with `visitedMs`.
 * - `buildVaultTree` maps `FileTimeMetadata.visitedMs` → `VaultNode.lastVisitedAt`
 *   and `FileTimeMetadata.totalFocusMs` → `VaultNode.totalFocusMs`.
 * - They remain separate types — different purposes, different consumers.
 */
export interface VaultNode {
  /** Display name — file name (leaf) or folder name (branch). */
  name: string;

  /**
   * Full vault path (e.g. "Projects/Alpha/overview.md").
   * Only set on leaf (file) nodes; `undefined` on folder nodes.
   */
  path?: string;

  /** Present only on folder nodes. Absent on leaf nodes. */
  children?: VaultNode[];

  // ── Leaf-only fields (undefined on folders) ──────────────────

  /** File extension category. Only defined for leaf (file) nodes. */
  type?: 'md' | 'canvas' | 'excalidraw';

  /** File size in bytes. Only defined for leaf nodes. */
  size?: number;

  /** Unix milliseconds — from TFile.stat.ctime */
  createdAt?: number;

  /** Unix milliseconds — from TFile.stat.mtime */
  lastModifiedAt?: number;

  /**
   * Unix milliseconds — plugin-tracked last open time.
   * `null` means the file has never been opened (or tracking not yet active).
   * `undefined` on folder nodes.
   */
  lastVisitedAt?: number | null;

  /**
   * Sum of all closed focus session durations (ms), across all users and
   * devices. 0 = never visited. `undefined` on folder nodes.
   * Drives tile size in the heatmap's "visit time" sizing mode.
   */
  totalFocusMs?: number;

  /**
   * The note's tags (`#`-prefixed, deduplicated, frontmatter + inline), drawn
   * as a line under the tile name when there is room. Empty for canvas and
   * Excalidraw files. `undefined` on folder nodes.
   */
  tags?: readonly string[];

  /**
   * True when the file has no content worth showing (0 bytes, or a note whose
   * body after the frontmatter is whitespace-only — see VaultUtil.isEmpty).
   * Hidden by the heatmap's "Hide empty files" option. `undefined` on folders.
   */
  isEmpty?: boolean;
}
