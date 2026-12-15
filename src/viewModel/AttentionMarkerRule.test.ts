import { describe, expect, it } from 'vitest';
import { AttentionMarkerRule } from './AttentionMarkerRule';
import { AttentionTagRule } from './AttentionTagRule';

describe('AttentionMarkerRule', () => {
  // GIVEN outer tags #decision/#action and inner tag #wait
  const rule = new AttentionMarkerRule(
    new AttentionTagRule(['#decision', '#action']),
    new AttentionTagRule(['#wait']),
    { outer: '#e9973f', inner: '#e040fb' },
  );

  describe('ringsFor', () => {
    it('should give only the outer ring for an outer-list tag', () => {
      expect(rule.ringsFor(['#decision'])).toEqual({ outer: true, inner: false });
    });

    it('should give only the inner ring for an inner-list tag', () => {
      expect(rule.ringsFor(['#wait'])).toEqual({ outer: false, inner: true });
    });

    it('should give both rings when the note matches both lists', () => {
      expect(rule.ringsFor(['#action', '#wait'])).toEqual({ outer: true, inner: true });
    });

    it('should give no rings for a note without matching tags', () => {
      expect(rule.ringsFor(['#other'])).toBeUndefined();
    });

    it('should give no rings for a note without tags', () => {
      expect(rule.ringsFor(undefined)).toBeUndefined();
    });

    it('should match the inner list case-insensitively (shared AttentionTagRule)', () => {
      expect(rule.ringsFor(['#WAIT'])).toEqual({ outer: false, inner: true });
    });

    it('should return the same value for equal results (keeps view memoization stable)', () => {
      expect(rule.ringsFor(['#wait'])).toBe(rule.ringsFor(['#wait', '#other']));
    });
  });

  describe('colors', () => {
    it('should expose the configured ring colors', () => {
      expect(rule.colors).toEqual({ outer: '#e9973f', inner: '#e040fb' });
    });
  });
});
