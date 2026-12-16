import { describe, expect, it } from 'vitest';
import { HeatmapStatusBarLabel } from './HeatmapStatusBarLabel';

describe('HeatmapStatusBarLabel', () => {
  describe('forFolder', () => {
    it('should name the vault heatmap when the last folder is the vault root', () => {
      expect(HeatmapStatusBarLabel.forFolder(undefined)).toBe('Open vault heatmap');
    });

    it('should name the full folder path when the last folder is a folder', () => {
      expect(HeatmapStatusBarLabel.forFolder('Projects/Alpha')).toBe('Open heatmap: Projects/Alpha');
    });
  });
});
