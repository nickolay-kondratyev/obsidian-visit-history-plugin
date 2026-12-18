import { describe, expect, it } from 'vitest';
import { AttentionMarkerDefaults, AttentionMarkerShapes } from './AttentionMarkerSetting';

describe('AttentionMarkerShapes', () => {
  describe('isShape', () => {
    it.each([['circle'], ['square']])('should accept %s', (value) => {
      expect(AttentionMarkerShapes.isShape(value)).toBe(true);
    });

    it.each([['Circle'], ['ring'], [''], [undefined], [1]])('should reject %s', (value) => {
      expect(AttentionMarkerShapes.isShape(value)).toBe(false);
    });
  });
});

describe('AttentionMarkerDefaults', () => {
  describe('markers', () => {
    it('should stack the #fail square outside the #decision ring outside the #wait ring', () => {
      const markers = AttentionMarkerDefaults.markers();

      expect(markers.map(m => [m.shape, m.tags[0], m.order])).toEqual([
        ['square', '#fail', 1], ['circle', '#decision', 2], ['circle', '#wait', 3],
      ]);
    });

    it('should return fresh objects each call (the settings tab mutates them)', () => {
      expect(AttentionMarkerDefaults.markers()[0]).not.toBe(AttentionMarkerDefaults.markers()[0]);
    });
  });

  describe('newMarker', () => {
    it('should place a new marker one order past the highest, wherever it is listed', () => {
      const existing = AttentionMarkerDefaults.markers().map((m, i) => ({ ...m, order: [5, 2, 3][i] ?? 0 }));

      expect(AttentionMarkerDefaults.newMarker(existing).order).toBe(6);
    });

    it('should give order 1 to the first marker of an empty list', () => {
      expect(AttentionMarkerDefaults.newMarker([]).order).toBe(1);
    });

    it('should start without tags', () => {
      expect(AttentionMarkerDefaults.newMarker([]).tags).toEqual([]);
    });
  });
});
