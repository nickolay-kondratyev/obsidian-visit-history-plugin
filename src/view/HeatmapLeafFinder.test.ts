import { describe, expect, it } from 'vitest';
import { HeatmapLeafCandidate, HeatmapLeafFinder } from './HeatmapLeafFinder';

/** A leaf handle is opaque to the finder — a tagged string suffices in tests. */
type Leaf = string;

function candidate(
  leaf: Leaf,
  isVaultLevel: boolean,
  isAtVaultRoot: boolean,
  currentFolderPath?: string,
): HeatmapLeafCandidate<Leaf> {
  return { leaf, isVaultLevel, isAtVaultRoot, currentFolderPath };
}

describe('HeatmapLeafFinder', () => {
  describe('firstVaultRootLeaf', () => {
    it('should return the leaf when a vault-level view is at the vault root', () => {
      const atRoot = candidate('vault-root-leaf', true, true);

      const result = HeatmapLeafFinder.firstVaultRootLeaf([atRoot]);

      expect(result).toBe('vault-root-leaf');
    });

    it('should return null when the only vault-level view is drilled into a folder', () => {
      const drilledIn = candidate('drilled-leaf', true, false);

      const result = HeatmapLeafFinder.firstVaultRootLeaf([drilledIn]);

      expect(result).toBeNull();
    });

    it('should return null when a folder-targeted view is at its own root', () => {
      // Folder-targeted (isVaultLevel false) must never block a vault-level open,
      // even though its own view happens to render its target folder's root.
      const folderTargeted = candidate('folder-leaf', false, true);

      const result = HeatmapLeafFinder.firstVaultRootLeaf([folderTargeted]);

      expect(result).toBeNull();
    });

    it('should return the FIRST matching leaf when multiple vault-root views exist', () => {
      const first = candidate('first-leaf', true, true);
      const second = candidate('second-leaf', true, true);

      const result = HeatmapLeafFinder.firstVaultRootLeaf([first, second]);

      expect(result).toBe('first-leaf');
    });

    it('should skip non-matching leaves before returning the first vault-root leaf', () => {
      const drilledIn = candidate('drilled-leaf', true, false);
      const folderTargeted = candidate('folder-leaf', false, true);
      const atRoot = candidate('vault-root-leaf', true, true);

      const result = HeatmapLeafFinder.firstVaultRootLeaf([
        drilledIn,
        folderTargeted,
        atRoot,
      ]);

      expect(result).toBe('vault-root-leaf');
    });

    it('should return null when there are no candidate leaves', () => {
      const result = HeatmapLeafFinder.firstVaultRootLeaf([]);

      expect(result).toBeNull();
    });
  });

  describe('firstLeafAtFolder', () => {
    it('should return a vault-level leaf currently drilled into the folder', () => {
      const drilled = candidate('drilled-leaf', true, false, 'Projects/Alpha');

      const result = HeatmapLeafFinder.firstLeafAtFolder([drilled], 'Projects/Alpha');

      expect(result).toBe('drilled-leaf');
    });

    it('should return a folder-targeted leaf currently at the folder', () => {
      const folderTargeted = candidate('folder-leaf', false, true, 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([folderTargeted], 'Projects');

      expect(result).toBe('folder-leaf');
    });

    it('should return null when a leaf is only at an ancestor of the folder', () => {
      const ancestor = candidate('ancestor-leaf', true, false, 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([ancestor], 'Projects/Alpha');

      expect(result).toBeNull();
    });

    it('should return null when the only leaf is at the vault root', () => {
      const atRoot = candidate('vault-root-leaf', true, true, undefined);

      const result = HeatmapLeafFinder.firstLeafAtFolder([atRoot], 'Projects');

      expect(result).toBeNull();
    });

    it('should return the FIRST matching leaf when multiple leaves are at the folder', () => {
      const first = candidate('first-leaf', true, false, 'Projects');
      const second = candidate('second-leaf', false, true, 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([first, second], 'Projects');

      expect(result).toBe('first-leaf');
    });
  });
});
