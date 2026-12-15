import { describe, expect, it } from 'vitest';
import { AttentionTagRule } from './AttentionTagRule';

describe('AttentionTagRule', () => {
  describe('matches', () => {
    // GIVEN the default-like attention tags
    const rule = new AttentionTagRule(['#decision', '#action']);

    it('should match when the note carries a configured tag', () => {
      expect(rule.matches(['#idea', '#decision'])).toBe(true);
    });

    it('should match case-insensitively', () => {
      expect(rule.matches(['#Decision'])).toBe(true);
    });

    it('should not match a note without a configured tag', () => {
      expect(rule.matches(['#idea'])).toBe(false);
    });

    it('should not match a nested child tag of a configured tag', () => {
      expect(rule.matches(['#decision/done'])).toBe(false);
    });

    it('should not match a tile without tags (non-md)', () => {
      expect(rule.matches(undefined)).toBe(false);
    });

    it('should not match an empty tag list', () => {
      expect(rule.matches([])).toBe(false);
    });

    it('should match nothing when no attention tags are configured', () => {
      expect(new AttentionTagRule([]).matches(['#decision'])).toBe(false);
    });

    it('should match configured tags given without "#"', () => {
      expect(new AttentionTagRule(['decision']).matches(['#decision'])).toBe(true);
    });
  });

  describe('normalize', () => {
    it('should add a missing "#"', () => {
      expect(AttentionTagRule.normalize(['decision'])).toEqual(['#decision']);
    });

    it('should trim whitespace', () => {
      expect(AttentionTagRule.normalize(['  #action '])).toEqual(['#action']);
    });

    it('should drop empty and "#"-only entries', () => {
      expect(AttentionTagRule.normalize(['', '  ', '#', '#a'])).toEqual(['#a']);
    });

    it('should collapse repeated leading "#"', () => {
      expect(AttentionTagRule.normalize(['##a'])).toEqual(['#a']);
    });

    it('should dedupe case-insensitively keeping the first spelling', () => {
      expect(AttentionTagRule.normalize(['#Decision', 'decision', '#DECISION'])).toEqual(['#Decision']);
    });

    it('should keep the original order', () => {
      expect(AttentionTagRule.normalize(['#b', '#a'])).toEqual(['#b', '#a']);
    });
  });

  describe('parse', () => {
    it('should split on commas', () => {
      expect(AttentionTagRule.parse('#decision,#action')).toEqual(['#decision', '#action']);
    });

    it('should split on whitespace', () => {
      expect(AttentionTagRule.parse('#decision  action')).toEqual(['#decision', '#action']);
    });

    it('should ignore trailing separators while typing', () => {
      expect(AttentionTagRule.parse('#decision, ')).toEqual(['#decision']);
    });

    it('should yield no tags for an empty field', () => {
      expect(AttentionTagRule.parse('')).toEqual([]);
    });
  });

  describe('format', () => {
    it('should join with comma + space (round-trips through parse)', () => {
      const tags = ['#decision', '#action'];

      expect(AttentionTagRule.parse(AttentionTagRule.format(tags))).toEqual(tags);
    });
  });
});
