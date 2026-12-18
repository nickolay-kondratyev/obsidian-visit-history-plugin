import { describe, expect, it } from 'vitest';
import { ReadableTextColor } from './ReadableTextColor';

describe('ReadableTextColor', () => {
  describe('on', () => {
    it('should pick dark text on white', () => {
      expect(ReadableTextColor.on('#ffffff')).toBe(ReadableTextColor.DARK);
    });

    it('should pick light text on black', () => {
      expect(ReadableTextColor.on('#000000')).toBe(ReadableTextColor.LIGHT);
    });

    it('should pick dark text on a bright yellow', () => {
      expect(ReadableTextColor.on('#ffd700')).toBe(ReadableTextColor.DARK);
    });

    it('should pick light text on a deep blue', () => {
      expect(ReadableTextColor.on('#1f3a93')).toBe(ReadableTextColor.LIGHT);
    });
  });
});
