import { describe, expect, it } from 'vitest';
import { AttentionMarkerRule } from './AttentionMarkerRule';
import { AttentionTagRule } from './AttentionTagRule';

describe('AttentionMarkerRule', () => {
  // GIVEN outer tags #decision/#action, inner tag #wait and square tags #fail/#failure
  const rule = new AttentionMarkerRule(
    new AttentionTagRule(['#decision', '#action']),
    new AttentionTagRule(['#wait']),
    new AttentionTagRule(['#fail', '#failure']),
    { outer: '#e9973f', inner: '#e040fb', square: '#e53935' },
  );

  describe('marksFor', () => {
    it('should give only the outer ring for an outer-list tag', () => {
      expect(rule.marksFor(['#decision'])).toEqual({ outer: true, inner: false, square: false });
    });

    it('should give only the inner ring for an inner-list tag', () => {
      expect(rule.marksFor(['#wait'])).toEqual({ outer: false, inner: true, square: false });
    });

    it('should give both rings when the note matches both lists', () => {
      expect(rule.marksFor(['#action', '#wait'])).toEqual({ outer: true, inner: true, square: false });
    });

    it('should give no rings for a note without matching tags', () => {
      expect(rule.marksFor(['#other'])).toBeUndefined();
    });

    it('should give no rings for a note without tags', () => {
      expect(rule.marksFor(undefined)).toBeUndefined();
    });

    it('should match the inner list case-insensitively (shared AttentionTagRule)', () => {
      expect(rule.marksFor(['#WAIT'])).toEqual({ outer: false, inner: true, square: false });
    });

    it('should give only the square for a square-list tag', () => {
      expect(rule.marksFor(['#failure'])).toEqual({ outer: false, inner: false, square: true });
    });

    it('should give the square together with both rings when the note matches all lists', () => {
      expect(rule.marksFor(['#decision', '#wait', '#Fail'])).toEqual({ outer: true, inner: true, square: true });
    });

    it('should give the square with the outer ring for a #decision #fail note', () => {
      expect(rule.marksFor(['#decision', '#fail'])).toEqual({ outer: true, inner: false, square: true });
    });

    it('should not treat a nested tag as the square tag', () => {
      expect(rule.marksFor(['#fail/flaky'])).toBeUndefined();
    });

    it('should return the same value for equal results (keeps view memoization stable)', () => {
      expect(rule.marksFor(['#wait'])).toBe(rule.marksFor(['#wait', '#other']));
    });

    it('should return the same value for equal square results', () => {
      expect(rule.marksFor(['#fail', '#decision'])).toBe(rule.marksFor(['#decision', '#failure']));
    });
  });

  describe('marksForAny', () => {
    it('should give no marks for no notes', () => {
      expect(rule.marksForAny([])).toBeUndefined();
    });

    it('should give no marks when no note matches', () => {
      expect(rule.marksForAny([['#other'], undefined, []])).toBeUndefined();
    });

    it('should give a single matching note\'s marks', () => {
      expect(rule.marksForAny([undefined, ['#decision'], ['#other']])).toEqual({ outer: true, inner: false, square: false });
    });

    it('should union the marks across notes', () => {
      expect(rule.marksForAny([['#wait'], ['#fail'], ['#action']])).toEqual({ outer: true, inner: true, square: true });
    });

    it('should union outer and square from different notes without adding inner', () => {
      expect(rule.marksForAny([['#decision'], ['#failure']])).toEqual({ outer: true, inner: false, square: true });
    });

    it('should return the same shared value as marksFor for the same marks (keeps view memoization stable)', () => {
      expect(rule.marksForAny([['#wait'], ['#decision']])).toBe(rule.marksFor(['#decision', '#wait']));
    });
  });

  describe('colors', () => {
    it('should expose the configured mark colors', () => {
      expect(rule.colors).toEqual({ outer: '#e9973f', inner: '#e040fb', square: '#e53935' });
    });
  });
});
