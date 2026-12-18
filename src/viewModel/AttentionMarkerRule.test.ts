import { describe, expect, it } from 'vitest';
import { AttentionMarkerRule } from './AttentionMarkerRule';
import type { AttentionMarkerSetting, AttentionMarkerShape } from './AttentionMarkerSetting';

function marker(shape: AttentionMarkerShape, tags: string[], order: number, color = '#000000'): AttentionMarkerSetting {
  return { shape, tags, color, order };
}

describe('AttentionMarkerRule', () => {
  // GIVEN the default markers: #fail square (1), #decision ring (2), #wait ring (3) — listed out of order
  const rule = new AttentionMarkerRule([
    marker('circle', ['#wait'], 3, '#e040fb'),
    marker('square', ['#fail', '#failure'], 1, '#e53935'),
    marker('circle', ['#decision', '#action'], 2, '#e9973f'),
  ]);

  describe('marksFor', () => {
    it('should give the one matched mark with its shape and color', () => {
      expect(rule.marksFor(['#decision'])).toEqual([{ shape: 'circle', color: '#e9973f' }]);
    });

    it('should stack the matched marks by order, lowest (outermost) first', () => {
      const marks = rule.marksFor(['#wait', '#failure', '#action']);

      expect(marks?.map(m => m.color)).toEqual(['#e53935', '#e9973f', '#e040fb']);
    });

    it('should leave out markers the note does not match', () => {
      expect(rule.marksFor(['#wait', '#fail'])?.map(m => m.color)).toEqual(['#e53935', '#e040fb']);
    });

    it('should give no marks for a note without matching tags', () => {
      expect(rule.marksFor(['#other'])).toBeUndefined();
    });

    it('should give no marks for a note without tags', () => {
      expect(rule.marksFor(undefined)).toBeUndefined();
    });

    it('should match case-insensitively (shared AttentionTagRule)', () => {
      expect(rule.marksFor(['#WAIT'])).toEqual([{ shape: 'circle', color: '#e040fb' }]);
    });

    it('should return the same value for the same match set (LeafNode memo)', () => {
      expect(rule.marksFor(['#decision', '#wait'])).toBe(rule.marksFor(['#action', '#Wait']));
    });

    it('should give no marks when no markers are configured', () => {
      expect(new AttentionMarkerRule([]).marksFor(['#decision'])).toBeUndefined();
    });

    it('should never match a marker without tags', () => {
      expect(new AttentionMarkerRule([marker('circle', [], 1)]).marksFor(['#decision'])).toBeUndefined();
    });
  });

  describe('stacking ties', () => {
    it('should put the alphabetically first tags text outermost on an order tie', () => {
      const tied = new AttentionMarkerRule([
        marker('circle', ['#zeta'], 1, '#000002'),
        marker('circle', ['#alpha'], 1, '#000001'),
      ]);

      expect(tied.marksFor(['#zeta', '#alpha'])?.map(m => m.color)).toEqual(['#000001', '#000002']);
    });

    it('should compare the tags text case-insensitively on an order tie', () => {
      const tied = new AttentionMarkerRule([
        marker('circle', ['#beta'], 1, '#000002'),
        marker('circle', ['#Alpha'], 1, '#000001'),
      ]);

      expect(tied.marksFor(['#beta', '#alpha'])?.map(m => m.color)).toEqual(['#000001', '#000002']);
    });

    it('should keep the list position on an order AND tags tie', () => {
      const tied = new AttentionMarkerRule([
        marker('square', ['#x'], 1, '#000001'),
        marker('circle', ['#X'], 1, '#000002'),
      ]);

      expect(tied.marksFor(['#x'])?.map(m => m.color)).toEqual(['#000001', '#000002']);
    });

    it('should let order win over the tags text', () => {
      const ordered = new AttentionMarkerRule([
        marker('circle', ['#alpha'], 2, '#000002'),
        marker('circle', ['#zeta'], 1, '#000001'),
      ]);

      expect(ordered.marksFor(['#zeta', '#alpha'])?.map(m => m.color)).toEqual(['#000001', '#000002']);
    });

    it('should stack a negative order outside a positive one', () => {
      const ordered = new AttentionMarkerRule([
        marker('circle', ['#a'], 1, '#000002'),
        marker('circle', ['#b'], -1, '#000001'),
      ]);

      expect(ordered.marksFor(['#a', '#b'])?.map(m => m.color)).toEqual(['#000001', '#000002']);
    });
  });

  describe('marksForAny', () => {
    it('should give the union of the marks across notes, stacked', () => {
      const marks = rule.marksForAny([['#wait'], ['#plain'], ['#fail']]);

      expect(marks?.map(m => m.color)).toEqual(['#e53935', '#e040fb']);
    });

    it('should show a mark once when several notes match it', () => {
      expect(rule.marksForAny([['#decision'], ['#action']])).toEqual([{ shape: 'circle', color: '#e9973f' }]);
    });

    it('should give no marks when no note matches', () => {
      expect(rule.marksForAny([['#plain'], undefined])).toBeUndefined();
    });

    it('should give no marks for no notes', () => {
      expect(rule.marksForAny([])).toBeUndefined();
    });

    it('should return the same value as marksFor for the same match set', () => {
      expect(rule.marksForAny([['#wait'], ['#decision']])).toBe(rule.marksFor(['#decision', '#wait']));
    });
  });
});
