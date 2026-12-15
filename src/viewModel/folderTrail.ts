import type { VaultNode } from '../core/data/VaultNode';

/**
 * Resolves a vault folder path (e.g. "Projects/Alpha") to the chain of folder
 * nodes from the tree root down to that folder: `[Projects, Alpha]`.
 *
 * Used to open the heatmap pre-drilled into a folder (file-tree context menu)
 * while keeping "back" navigation to every ancestor working.
 *
 * @returns The ancestor trail ending at the target folder, or `null` when the
 *          path does not resolve to a folder node (e.g. folder contains no
 *          tracked files, so it was never added to the tree).
 */
export function findFolderTrail(root: VaultNode, folderPath: string): VaultNode[] | null {
  const segments = folderPath.split('/');
  const trail = findNearestFolderTrail(root, segments);
  return trail.length === segments.length ? trail : null;
}

/**
 * Like {@link findFolderTrail}, but never fails: resolves the LONGEST prefix
 * of the folder path `segments` that exists as a folder in the tree. A
 * deleted/renamed (or not-yet-indexed) folder thus falls back to its nearest
 * existing ancestor, or `[]` (the vault root) when even the first segment is
 * missing (or `segments` is empty).
 */
export function findNearestFolderTrail(root: VaultNode, segments: readonly string[]): VaultNode[] {
  const trail: VaultNode[] = [];
  let node = root;
  for (const part of segments) {
    const child = node.children?.find(c => c.name === part && c.children);
    if (!child) break;
    trail.push(child);
    node = child;
  }
  return trail;
}
