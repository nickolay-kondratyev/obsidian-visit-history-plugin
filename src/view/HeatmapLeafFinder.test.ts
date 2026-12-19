import { describe, expect, it } from 'vitest';
import { HeatmapLeafCandidate, HeatmapLeafFinder } from './HeatmapLeafFinder';

/** A leaf handle is opaque to the finder — a tagged string suffices in tests. */
type Leaf = string;

function candidate(
  leaf: Leaf,
  currentFolderPath?: string,
): HeatmapLeafCandidate<Leaf> {
  return { leaf, currentFolderPath };
}

describe('HeatmapLeafFinder', () => {
  describe('firstLeaf', () => {
    it('should return the leaf when a vault-level view is at the vault root', () => {
      const atRoot = candidate('vault-root-leaf');

      const result = HeatmapLeafFinder.firstLeaf([atRoot]);

      expect(result).toBe('vault-root-leaf');
    });

    it('should return the leaf when a vault-level view is drilled into a folder', () => {
      const drilledIn = candidate('drilled-leaf', 'Projects/Alpha');

      const result = HeatmapLeafFinder.firstLeaf([drilledIn]);

      expect(result).toBe('drilled-leaf');
    });

    it('should return the leaf when a folder-targeted view is open', () => {
      const folderTargeted = candidate('folder-leaf', 'Projects');

      const result = HeatmapLeafFinder.firstLeaf([folderTargeted]);

      expect(result).toBe('folder-leaf');
    });

    it('should return the FIRST leaf when multiple heatmaps are open', () => {
      const first = candidate('first-leaf');
      const second = candidate('second-leaf', 'Projects');

      const result = HeatmapLeafFinder.firstLeaf([first, second]);

      expect(result).toBe('first-leaf');
    });

    it('should return null when there are no candidate leaves', () => {
      const result = HeatmapLeafFinder.firstLeaf([]);

      expect(result).toBeNull();
    });
  });

  describe('firstLeafAtFolder', () => {
    it('should return a vault-level leaf currently drilled into the folder', () => {
      const drilled = candidate('drilled-leaf', 'Projects/Alpha');

      const result = HeatmapLeafFinder.firstLeafAtFolder([drilled], 'Projects/Alpha');

      expect(result).toBe('drilled-leaf');
    });

    it('should return a folder-targeted leaf currently at the folder', () => {
      const folderTargeted = candidate('folder-leaf', 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([folderTargeted], 'Projects');

      expect(result).toBe('folder-leaf');
    });

    it('should return null when a leaf is only at an ancestor of the folder', () => {
      const ancestor = candidate('ancestor-leaf', 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([ancestor], 'Projects/Alpha');

      expect(result).toBeNull();
    });

    it('should return null when the only leaf is at the vault root', () => {
      const atRoot = candidate('vault-root-leaf');

      const result = HeatmapLeafFinder.firstLeafAtFolder([atRoot], 'Projects');

      expect(result).toBeNull();
    });

    it('should return the FIRST matching leaf when multiple leaves are at the folder', () => {
      const first = candidate('first-leaf', 'Projects');
      const second = candidate('second-leaf', 'Projects');

      const result = HeatmapLeafFinder.firstLeafAtFolder([first, second], 'Projects');

      expect(result).toBe('first-leaf');
    });
  });
});
