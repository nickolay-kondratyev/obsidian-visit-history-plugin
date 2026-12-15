/**
 * Default outer attention-ring color: Obsidian's dark-theme `--color-orange`
 * (the ring's look before its color became a setting).
 */
export const DEFAULT_OUTER_ATTENTION_RING_COLOR = '#e9973f';
/**
 * Default inner attention-ring color: magenta — clearly apart from the orange
 * outer ring AND from the tile palettes (blue/teal/green/orange/red).
 */
export const DEFAULT_INNER_ATTENTION_RING_COLOR = '#e040fb';
/** Default square attention-mark fill: red ("fail"), drawn behind the rings. */
export const DEFAULT_SQUARE_ATTENTION_COLOR = '#e53935';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * The attention-marker color format: `#rrggbb` (what Obsidian's color picker
 * emits). Shared by the load boundary (SettingsSanitizer) and the settings tab
 * so the rule can never drift. Pure.
 */
export class AttentionMarkerColor {
  /** Whether `value` is a `#rrggbb` hex color (case-insensitive). */
  static isValid(value: unknown): value is string {
    return typeof value === 'string' && HEX_COLOR.test(value);
  }

  /** Canonical form of a valid color, else `fallback`. */
  static orDefault(value: unknown, fallback: string): string {
    return AttentionMarkerColor.isValid(value) ? value.toLowerCase() : fallback;
  }
}
