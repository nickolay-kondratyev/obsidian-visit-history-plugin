import { AttentionTagRule } from './AttentionTagRule';
import {
  AttentionMarkerColor,
  DEFAULT_DECISION_MARKER_COLOR,
  DEFAULT_FAIL_MARKER_COLOR,
  DEFAULT_WAIT_MARKER_COLOR,
} from './AttentionMarkerColor';
import {
  AttentionMarkerDefaults,
  AttentionMarkerSetting,
  AttentionMarkerShapes,
  DEFAULT_DECISION_MARKER_TAGS,
  DEFAULT_FAIL_MARKER_TAGS,
  DEFAULT_WAIT_MARKER_TAGS,
} from './AttentionMarkerSetting';

/**
 * The loaded data.json keys the marker list is read from: `attentionMarkers`,
 * plus the pre-list keys of the three fixed marks (read ONLY when
 * `attentionMarkers` is absent; never re-saved — cleanup after 2027-June).
 */
export interface StoredAttentionMarkerKeys {
  readonly attentionMarkers?: unknown;
  readonly squareAttentionTags?: unknown;
  readonly squareAttentionColor?: unknown;
  readonly attentionTags?: unknown;
  readonly attentionRingColor?: unknown;
  readonly innerAttentionTags?: unknown;
  readonly innerAttentionRingColor?: unknown;
}

/**
 * Boundary validation of the attention marker list (data.json is
 * user-editable). Entry rules: not an object or unknown shape → dropped (no
 * sensible guess); bad color → the shape's default color; order not a whole
 * number → its 1-based list position; tags → canonical list (non-strings
 * dropped). A non-array list → the defaults; an EMPTY list is kept (all
 * markers removed on purpose).
 */
export class AttentionMarkerSettingsSanitizer {
  static sanitize(stored: StoredAttentionMarkerKeys): AttentionMarkerSetting[] {
    if (stored.attentionMarkers === undefined) return AttentionMarkerSettingsSanitizer.fromLegacyKeys(stored);
    if (!Array.isArray(stored.attentionMarkers)) return AttentionMarkerDefaults.markers();
    return stored.attentionMarkers.flatMap((entry: unknown, index) => {
      const marker = AttentionMarkerSettingsSanitizer.sanitizeEntry(entry, index);
      return marker ? [marker] : [];
    });
  }

  private static sanitizeEntry(entry: unknown, index: number): AttentionMarkerSetting | undefined {
    if (typeof entry !== 'object' || entry === null) return undefined;
    const { shape, tags, color, order } = entry as Partial<Record<keyof AttentionMarkerSetting, unknown>>;
    if (!AttentionMarkerShapes.isShape(shape)) return undefined;
    return {
      shape,
      tags: AttentionMarkerSettingsSanitizer.sanitizeTags(tags, []),
      color: AttentionMarkerColor.orDefault(color, AttentionMarkerDefaults.colorFor(shape)),
      order: typeof order === 'number' && Number.isInteger(order) ? order : index + 1,
    };
  }

  /**
   * Pre-list data.json (three fixed marks) → the equivalent list, so an
   * upgrade keeps the look: square 1 ⊃ outer ring 2 ⊃ inner ring 3. A missing
   * legacy key takes its old default — so fresh installs get the defaults too.
   * Cleanup after 2027-June.
   */
  private static fromLegacyKeys(stored: StoredAttentionMarkerKeys): AttentionMarkerSetting[] {
    const tags = (value: unknown, defaults: readonly string[]): string[] =>
      AttentionMarkerSettingsSanitizer.sanitizeTags(value, defaults);
    return [
      {
        shape: 'square',
        tags: tags(stored.squareAttentionTags, DEFAULT_FAIL_MARKER_TAGS),
        color: AttentionMarkerColor.orDefault(stored.squareAttentionColor, DEFAULT_FAIL_MARKER_COLOR),
        order: 1,
      },
      {
        shape: 'circle',
        tags: tags(stored.attentionTags, DEFAULT_DECISION_MARKER_TAGS),
        color: AttentionMarkerColor.orDefault(stored.attentionRingColor, DEFAULT_DECISION_MARKER_COLOR),
        order: 2,
      },
      {
        shape: 'circle',
        tags: tags(stored.innerAttentionTags, DEFAULT_WAIT_MARKER_TAGS),
        color: AttentionMarkerColor.orDefault(stored.innerAttentionRingColor, DEFAULT_WAIT_MARKER_COLOR),
        order: 3,
      },
    ];
  }

  /**
   * A non-array falls back to `defaults`; non-string entries are dropped; an
   * empty list is kept. Entries are split like the settings text field (a
   * hand-edited "decision action" is two tags — a tag never holds a space), so
   * a stored list always round-trips through that field unchanged.
   */
  private static sanitizeTags(value: unknown, defaults: readonly string[]): string[] {
    if (!Array.isArray(value)) return [...defaults];
    const entries = value.filter((tag): tag is string => typeof tag === 'string');
    return AttentionTagRule.parse(AttentionTagRule.format(entries));
  }
}
