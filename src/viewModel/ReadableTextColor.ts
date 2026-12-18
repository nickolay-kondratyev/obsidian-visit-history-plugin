/**
 * Pure: black or white text — whichever reads better on a `#rrggbb`
 * background (WCAG relative luminance; 0.179 is where both give equal contrast).
 */
export class ReadableTextColor {
  static readonly DARK = '#000000';
  static readonly LIGHT = '#ffffff';
  private static readonly EQUAL_CONTRAST_LUMINANCE = 0.179;

  private constructor() {}

  /** `backgroundHex` MUST be `#rrggbb`. */
  static on(backgroundHex: string): string {
    return ReadableTextColor.luminance(backgroundHex) > ReadableTextColor.EQUAL_CONTRAST_LUMINANCE
      ? ReadableTextColor.DARK
      : ReadableTextColor.LIGHT;
  }

  private static luminance(hex: string): number {
    const channel = (offset: number): number => {
      const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  }
}
