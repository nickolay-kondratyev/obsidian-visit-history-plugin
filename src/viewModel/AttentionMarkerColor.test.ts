import { describe, expect, it } from 'vitest';
import { AttentionMarkerColor } from './AttentionMarkerColor';

describe('AttentionMarkerColor', () => {
  describe('isValid', () => {
    it.each([['#e9973f'], ['#E040FB']])('should accept the #rrggbb color %s', (value) => {
      expect(AttentionMarkerColor.isValid(value)).toBe(true);
    });

    it.each([['e9973f'], ['#abc'], ['#e9973f00'], ['#zzzzzz'], [''], [undefined], [0xe9973f]])(
      'should reject %s',
      (value) => {
        expect(AttentionMarkerColor.isValid(value)).toBe(false);
      },
    );
  });

  describe('orDefault', () => {
    it('should lowercase a valid color', () => {
      expect(AttentionMarkerColor.orDefault('#ABCDEF', '#000000')).toBe('#abcdef');
    });

    it('should return the fallback for an invalid color', () => {
      expect(AttentionMarkerColor.orDefault('orange', '#000000')).toBe('#000000');
    });
  });
});
