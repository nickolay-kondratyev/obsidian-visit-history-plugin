import { describe, expect, it } from 'vitest';
import { NoteTags } from './NoteTags';

describe('NoteTags', () => {
  describe('dedupe', () => {
    it('should keep distinct tags in their original order', () => {
      // GIVEN distinct tags
      const tags = ['#b', '#a', '#c'];
      // WHEN deduplicating
      const result = NoteTags.dedupe(tags);
      // THEN nothing changes
      expect(result).toEqual(['#b', '#a', '#c']);
    });

    it('should drop an exact repeat', () => {
      // GIVEN a tag both in frontmatter and inline
      const tags = ['#idea', '#project', '#idea'];
      // WHEN deduplicating
      const result = NoteTags.dedupe(tags);
      // THEN it appears once, at its first position
      expect(result).toEqual(['#idea', '#project']);
    });

    it('should drop a repeat that differs only in case, keeping the first spelling', () => {
      // GIVEN the same tag in two spellings
      const tags = ['#Idea', '#idea'];
      // WHEN deduplicating
      const result = NoteTags.dedupe(tags);
      // THEN the first spelling wins
      expect(result).toEqual(['#Idea']);
    });

    it('should return an empty list for no tags', () => {
      // GIVEN no tags
      // WHEN deduplicating
      const result = NoteTags.dedupe([]);
      // THEN the result is empty
      expect(result).toEqual([]);
    });
  });

  describe('sameList', () => {
    it('should be true for equal lists', () => {
      expect(NoteTags.sameList(['#a', '#b'], ['#a', '#b'])).toBe(true);
    });

    it('should be false when the order differs', () => {
      expect(NoteTags.sameList(['#a', '#b'], ['#b', '#a'])).toBe(false);
    });

    it('should be false when the spelling differs', () => {
      expect(NoteTags.sameList(['#a'], ['#A'])).toBe(false);
    });

    it('should be false when the lengths differ', () => {
      expect(NoteTags.sameList(['#a'], ['#a', '#b'])).toBe(false);
    });
  });
});
