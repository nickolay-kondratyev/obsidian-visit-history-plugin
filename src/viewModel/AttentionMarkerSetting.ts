import {
  DEFAULT_DECISION_MARKER_COLOR,
  DEFAULT_FAIL_MARKER_COLOR,
  DEFAULT_NEW_MARKER_COLOR,
  DEFAULT_WAIT_MARKER_COLOR,
} from './AttentionMarkerColor';

/** A mark's shape: a CIRCLE is always a ring (donut); a SQUARE is filled, or a frame when it holds an inner mark. */
export type AttentionMarkerShape = 'circle' | 'square';

/** The shape vocabulary (settings dropdown order + boundary check). */
export class AttentionMarkerShapes {
  /** Every shape, in settings-dropdown order. */
  static readonly ALL: readonly AttentionMarkerShape[] = ['circle', 'square'];

  /** Whether `value` is a marker shape. */
  static isShape(value: unknown): value is AttentionMarkerShape {
    return AttentionMarkerShapes.ALL.some(shape => shape === value);
  }
}

/**
 * One user-configured heatmap attention marker (Settings → Visit History):
 * notes carrying ANY of `tags` get this mark on their tile. Matched marks nest
 * concentrically: lower `order` = further OUT (ties: see AttentionMarkerRule).
 */
export interface AttentionMarkerSetting {
  shape: AttentionMarkerShape;
  /** Canonical tag list (AttentionTagRule.normalize): `#`-prefixed, ci-deduped. Empty = matches nothing. */
  tags: string[];
  /** `#rrggbb` (AttentionMarkerColor). */
  color: string;
  /** Whole number; lower = outer. Ties allowed. */
  order: number;
}

/** Tags of the default `#fail` square marker (outermost by default). */
export const DEFAULT_FAIL_MARKER_TAGS: readonly string[] = ['#fail', '#failure'];
/** Tags of the default `#decision` ring marker. */
export const DEFAULT_DECISION_MARKER_TAGS: readonly string[] = ['#decision', '#action'];
/** Tags of the default `#wait` ring marker (innermost by default). */
export const DEFAULT_WAIT_MARKER_TAGS: readonly string[] = ['#wait'];

/**
 * Marker list defaults + the settings-tab "Add marker" template. Factories
 * (not shared constants): settings objects are mutated in place by the tab.
 */
export class AttentionMarkerDefaults {
  /** Fresh-install markers: `#fail` square (1) ⊃ `#decision` ring (2) ⊃ `#wait` ring (3). */
  static markers(): AttentionMarkerSetting[] {
    return [
      { shape: 'square', tags: [...DEFAULT_FAIL_MARKER_TAGS], color: DEFAULT_FAIL_MARKER_COLOR, order: 1 },
      { shape: 'circle', tags: [...DEFAULT_DECISION_MARKER_TAGS], color: DEFAULT_DECISION_MARKER_COLOR, order: 2 },
      { shape: 'circle', tags: [...DEFAULT_WAIT_MARKER_TAGS], color: DEFAULT_WAIT_MARKER_COLOR, order: 3 },
    ];
  }

  /** A new, tagless ring placed innermost (order = current max + 1, or 1 for an empty list). */
  static newMarker(existing: readonly AttentionMarkerSetting[]): AttentionMarkerSetting {
    const maxOrder = existing.reduce((max, marker) => Math.max(max, marker.order), 0);
    return { shape: 'circle', tags: [], color: DEFAULT_NEW_MARKER_COLOR, order: maxOrder + 1 };
  }

  /** Default color of a shape, for an entry whose stored color is invalid. */
  static colorFor(shape: AttentionMarkerShape): string {
    return shape === 'square' ? DEFAULT_FAIL_MARKER_COLOR : DEFAULT_DECISION_MARKER_COLOR;
  }
}

