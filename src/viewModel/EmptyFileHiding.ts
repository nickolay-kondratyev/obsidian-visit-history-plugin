import type { VaultNode } from '../core/data/VaultNode';

/** Tree with empty leaves left out, plus how many were left out. */
export interface EmptyFileHidingResult {
  tree: VaultNode;
  hiddenCount: number;
}

/**
 * The heatmap's "Hide empty files" option: drops empty leaves
 * ({@link VaultNode.isEmpty}) and folders left empty by that.
 */
export class EmptyFileHiding {
  /**
   * Header notice text for `hiddenCount` empty files hidden in the current
   * view, e.g. "3 empty files hidden" / "1 empty file hidden". Callers show
   * no notice at 0.
   */
  static hiddenNoticeText(hiddenCount: number): string {
    return hiddenCount === 1 ? '1 empty file hidden' : `${hiddenCount} empty files hidden`;
  }

  /**
   * Returns a copy of `root` without empty leaves; folders left empty are
   * dropped recursively, the root itself always survives (possibly childless).
   * `hiddenCount` lets the view tell "all files here are empty" apart from
   * "nothing matches the filter".
   *
   * Option off → returns `root` AS-IS (reference equality keeps the
   * TreemapViz layout memo cheap) with a count of 0.
   *
   * Pure: the input tree is never mutated. Mirrors hideUnvisitedFiles.
   */
  static apply(root: VaultNode, hideEmptyFiles: boolean): EmptyFileHidingResult {
    if (!hideEmptyFiles) return { tree: root, hiddenCount: 0 };
    const counter = { hidden: 0 };
    const tree = EmptyFileHiding.pruneFolder(root, counter);
    return { tree, hiddenCount: counter.hidden };
  }

  private static pruneFolder(folder: VaultNode, counter: { hidden: number }): VaultNode {
    const children: VaultNode[] = [];
    for (const child of folder.children ?? []) {
      if (child.children) {
        const kept = EmptyFileHiding.pruneFolder(child, counter);
        if (kept.children && kept.children.length > 0) children.push(kept);
      } else if (child.isEmpty === true) {
        counter.hidden += 1;
      } else {
        children.push(child);
      }
    }
    return { ...folder, children };
  }
}
