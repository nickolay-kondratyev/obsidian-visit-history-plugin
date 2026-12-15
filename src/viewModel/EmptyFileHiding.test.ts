import { describe, expect, it } from 'vitest';
import { EmptyFileHiding } from './EmptyFileHiding';
import type { VaultNode } from '../core/data/VaultNode';

function folder(name: string, children: VaultNode[]): VaultNode {
  return { name, children };
}

function leaf(path: string, isEmpty: boolean): VaultNode {
  const name = path.split('/').at(-1) ?? path;
  return { name, path, type: 'md', size: 10, isEmpty };
}

function leafPaths(node: VaultNode): string[] {
  if (!node.children) return node.path ? [node.path] : [];
  return node.children.flatMap(leafPaths);
}

describe('EmptyFileHiding', () => {
  describe('apply', () => {
    const GIVEN_ROOT = folder('vault', [
      leaf('full.md', false),
      leaf('empty.md', true),
      folder('onlyEmpty', [leaf('onlyEmpty/e.md', true)]),
      folder('mixed', [leaf('mixed/e.md', true), leaf('mixed/f.md', false)]),
    ]);

    it('should return the SAME reference WHEN the option is off', () => {
      // WHEN applying with the option off
      // THEN the identical object comes back
      expect(EmptyFileHiding.apply(GIVEN_ROOT, false).tree).toBe(GIVEN_ROOT);
    });

    it('should count nothing hidden WHEN the option is off', () => {
      // WHEN applying with the option off
      // THEN no file is counted as hidden
      expect(EmptyFileHiding.apply(GIVEN_ROOT, false).hiddenCount).toBe(0);
    });

    it('should keep only non-empty leaves WHEN the option is on', () => {
      // WHEN applying with the option on
      const { tree } = EmptyFileHiding.apply(GIVEN_ROOT, true);
      // THEN empty leaves are gone, non-empty ones kept
      expect(leafPaths(tree)).toEqual(['full.md', 'mixed/f.md']);
    });

    it('should count every hidden empty leaf WHEN the option is on', () => {
      // WHEN applying with the option on
      // THEN all three empty leaves (incl. nested ones) are counted
      expect(EmptyFileHiding.apply(GIVEN_ROOT, true).hiddenCount).toBe(3);
    });

    it('should drop a folder left empty by the prune', () => {
      // WHEN applying with the option on
      const { tree } = EmptyFileHiding.apply(GIVEN_ROOT, true);
      // THEN the folder holding only empty files is gone
      expect(tree.children?.map(c => c.name)).toEqual(['full.md', 'mixed']);
    });

    it('should keep the root WHEN every file is empty', () => {
      // GIVEN a vault of only empty files
      const root = folder('vault', [leaf('e.md', true)]);
      // WHEN applying with the option on
      // THEN the root survives childless
      expect(EmptyFileHiding.apply(root, true).tree).toEqual({ name: 'vault', children: [] });
    });

    it('should not mutate the input tree', () => {
      // WHEN applying with the option on
      EmptyFileHiding.apply(GIVEN_ROOT, true);
      // THEN the input still holds all its leaves
      expect(leafPaths(GIVEN_ROOT)).toHaveLength(5);
    });
  });

  describe('hiddenNoticeText', () => {
    it('should use the singular WHEN one file is hidden', () => {
      expect(EmptyFileHiding.hiddenNoticeText(1)).toBe('1 empty file hidden');
    });

    it('should use the plural WHEN several files are hidden', () => {
      expect(EmptyFileHiding.hiddenNoticeText(3)).toBe('3 empty files hidden');
    });
  });
});
