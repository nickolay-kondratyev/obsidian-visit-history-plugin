/** Default `#decision` ring color: Obsidian's dark-theme `--color-orange`. */
export const DEFAULT_DECISION_MARKER_COLOR = '#e9973f';
/**
 * Default `#wait` ring color: magenta — clearly apart from the orange
 * `#decision` ring AND from the tile palettes (blue/teal/green/orange/red).
 */
export const DEFAULT_WAIT_MARKER_COLOR = '#e040fb';
/** Default `#fail` square color: red. */
export const DEFAULT_FAIL_MARKER_COLOR = '#e53935';
/** Color of a marker added in the settings tab (the user then picks its own). */
export const DEFAULT_NEW_MARKER_COLOR = DEFAULT_DECISION_MARKER_COLOR;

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
