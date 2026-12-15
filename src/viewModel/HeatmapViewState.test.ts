import { describe, it, expect } from 'vitest';
import { HeatmapViewStateCodec } from './HeatmapViewState';

describe('HeatmapViewStateCodec', () => {
  describe('parse', () => {
    it('should read both fields when both are folder paths', () => {
      // GIVEN state saved by this version
      const state = { folderPath: 'Projects', currentFolderPath: 'Projects/Alpha' };
      // WHEN / THEN
      expect(HeatmapViewStateCodec.parse(state)).toEqual({
        folderPath: 'Projects',
        currentFolderPath: 'Projects/Alpha',
      });
    });

    it('should start at the open target when state predates currentFolderPath', () => {
      expect(HeatmapViewStateCodec.parse({ folderPath: 'Projects' }).currentFolderPath).toBe('Projects');
    });

    it('should read the open target when state predates currentFolderPath', () => {
      expect(HeatmapViewStateCodec.parse({ folderPath: 'Projects' }).folderPath).toBe('Projects');
    });

    it('should read the vault root when currentFolderPath is the saved root of a folder-targeted view', () => {
      expect(
        HeatmapViewStateCodec.parse({ folderPath: 'Projects', currentFolderPath: '' }).currentFolderPath,
      ).toBeUndefined();
    });

    it.each([
      ['undefined', undefined],
      ['null', null],
      ['a string', 'Projects'],
      ['an array', ['Projects']],
      ['an empty object', {}],
    ])('should read no paths when state is %s', (_label, state) => {
      expect(HeatmapViewStateCodec.parse(state)).toEqual({
        folderPath: undefined,
        currentFolderPath: undefined,
      });
    });

    it.each([
      ['a number', 42],
      ['null', null],
      ['an object', { path: 'x' }],
      ['undefined', undefined],
    ])('should fall back to the open target when currentFolderPath is %s', (_label, value) => {
      expect(
        HeatmapViewStateCodec.parse({ folderPath: 'Projects', currentFolderPath: value }).currentFolderPath,
      ).toBe('Projects');
    });

    it('should read folderPath as undefined when it is not a string', () => {
      expect(HeatmapViewStateCodec.parse({ folderPath: 7 }).folderPath).toBeUndefined();
    });
  });

  describe('serialize', () => {
    it('should restore the vault root WHEN a folder-targeted view at the root goes through JSON', () => {
      // GIVEN a view opened for Projects, navigated back up to the vault root
      const saved = HeatmapViewStateCodec.serialize({ folderPath: 'Projects', currentFolderPath: undefined });
      // WHEN saved to workspace.json and read back
      const restored = HeatmapViewStateCodec.parse(JSON.parse(JSON.stringify(saved)));
      // THEN it is still at the vault root, not the open target
      expect(restored.currentFolderPath).toBeUndefined();
    });

    it('should restore the drilled folder WHEN the state goes through JSON', () => {
      const state = { folderPath: undefined, currentFolderPath: 'Projects/Alpha' };
      const restored = HeatmapViewStateCodec.parse(JSON.parse(JSON.stringify(HeatmapViewStateCodec.serialize(state))));
      expect(restored).toEqual(state);
    });
  });
});
