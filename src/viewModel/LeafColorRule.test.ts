import { describe, expect, it } from 'vitest';
import { color as d3Color } from 'd3-color';
import { LeafColorRule, type LeafColorSettings } from './LeafColorRule';
import { GRADIENTS, TYPE_C } from '../view/constants';
import type { VaultNode } from '../core/data/VaultNode';
import { DEFAULT_HEATMAP_CONFIG, type AgeUnit, type HeatmapConfig } from './heatmapConfig';

const MS_PER_HOUR = 3_600_000;
const NOW_MS = Date.UTC(2026, 9, 22, 12, 0, 0);
const HOT_HOURS = 10;
const COLD_HOURS = 30;
const HOT_MS = HOT_HOURS * MS_PER_HOUR;
const COLD_MS = COLD_HOURS * MS_PER_HOUR;
/** Exactly halfway between HOT_HOURS and COLD_HOURS → interpolation t = 0.5. */
const MIDPOINT_HOURS = 20;
/** nature hot #1db954 and cold #1a3a7a averaged per channel (rounded): (28, 122, 103). */
const NATURE_MIDPOINT_HEX = '#1c7a67';
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/;

function hoursAgo(hours: number): number {
  return NOW_MS - hours * MS_PER_HOUR;
}

function leaf(overrides: Partial<VaultNode> = {}): VaultNode {
  return {
    name: 'a.md',
    path: 'a.md',
    type: 'md',
    size: 1,
    createdAt: hoursAgo(500),
    lastModifiedAt: hoursAgo(1),
    lastVisitedAt: null,
    totalFocusMs: 0,
    ...overrides,
  };
}

const HEATMAP: LeafColorSettings = {
  colorMode: 'heatmap',
  gradKey: 'nature',
  field: 'lastModifiedAt',
  hotMs: HOT_MS,
  coldMs: COLD_MS,
};
const TYPE: LeafColorSettings = { ...HEATMAP, colorMode: 'type' };

describe('LeafColorRule', () => {
  describe('baseColor', () => {
    describe('heatmap mode', () => {
      it('should color by the modified time WHEN the field is lastModifiedAt', () => {
        // GIVEN a recently modified, long-ago created leaf
        // WHEN coloring by modified time
        const color = LeafColorRule.baseColor(leaf(), HEATMAP, NOW_MS);
        // THEN it is hot
        expect(color.fill).toBe(GRADIENTS.nature.hot);
      });

      it('should color by the created time WHEN the field is createdAt', () => {
        // GIVEN a long-ago created leaf
        // WHEN coloring by created time
        const color = LeafColorRule.baseColor(leaf(), { ...HEATMAP, field: 'createdAt' }, NOW_MS);
        // THEN it is cold
        expect(color.fill).toBe(GRADIENTS.nature.cold);
      });

      it('should color by the last visit WHEN the field is lastVisitedAt', () => {
        // GIVEN a leaf visited an hour ago
        const visited = leaf({ lastVisitedAt: hoursAgo(1) });
        // WHEN coloring by visit time
        const color = LeafColorRule.baseColor(visited, { ...HEATMAP, field: 'lastVisitedAt' }, NOW_MS);
        // THEN it is hot
        expect(color.fill).toBe(GRADIENTS.nature.hot);
      });

      it('should use the active gradient', () => {
        // GIVEN the ember gradient
        // WHEN coloring a hot leaf
        const color = LeafColorRule.baseColor(leaf(), { ...HEATMAP, gradKey: 'ember' }, NOW_MS);
        // THEN it is ember's hot color
        expect(color.fill).toBe(GRADIENTS.ember.hot);
      });

      it('should return the nil color WHEN the field has no timestamp', () => {
        // GIVEN a never-visited leaf
        // WHEN coloring by visit time
        const color = LeafColorRule.baseColor(leaf(), { ...HEATMAP, field: 'lastVisitedAt' }, NOW_MS);
        // THEN it is the nil color
        expect(color.fill).toBe(GRADIENTS.nature.nil);
      });

      it('should report no data WHEN the field has no timestamp', () => {
        // GIVEN a never-visited leaf
        // WHEN coloring by visit time
        const color = LeafColorRule.baseColor(leaf(), { ...HEATMAP, field: 'lastVisitedAt' }, NOW_MS);
        // THEN it has no data
        expect(color.hasData).toBe(false);
      });

      it('should report data WHEN the field has a timestamp', () => {
        // GIVEN a leaf with a modified time
        // WHEN coloring by modified time
        const color = LeafColorRule.baseColor(leaf(), HEATMAP, NOW_MS);
        // THEN it has data
        expect(color.hasData).toBe(true);
      });
    });

    describe('type mode', () => {
      it('should use the type fill', () => {
        // GIVEN a canvas leaf
        // WHEN coloring by type
        const color = LeafColorRule.baseColor(leaf({ type: 'canvas' }), TYPE, NOW_MS);
        // THEN it is the canvas fill
        expect(color.fill).toBe(TYPE_C.canvas!.fill);
      });

      it('should use the unknown-type fill WHEN the leaf has no type', () => {
        // GIVEN a leaf without a type
        // WHEN coloring by type
        const color = LeafColorRule.baseColor(leaf({ type: undefined }), TYPE, NOW_MS);
        // THEN it is the unknown-type fill
        expect(color.fill).toBe(LeafColorRule.UNKNOWN_TYPE_COLORS.fill);
      });

      it('should report data even WHEN the field has no timestamp', () => {
        // GIVEN a never-visited leaf, field = visited
        // WHEN coloring by type
        const color = LeafColorRule.baseColor(leaf(), { ...TYPE, field: 'lastVisitedAt' }, NOW_MS);
        // THEN it still has data (type mode needs no timestamp)
        expect(color.hasData).toBe(true);
      });
    });
  });

  describe('heatColor', () => {
    it('should return the hot color AT exactly hotMs of age', () => {
      // GIVEN a stamp exactly HOT_MS old
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(HOT_HOURS), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is still hot (inclusive boundary)
      expect(fill).toBe(GRADIENTS.nature.hot);
    });

    it('should return the cold color AT exactly coldMs of age', () => {
      // GIVEN a stamp exactly COLD_MS old
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(COLD_HOURS), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is cold (inclusive boundary)
      expect(fill).toBe(GRADIENTS.nature.cold);
    });

    it('should return the hot color for a future stamp (clock skew)', () => {
      // GIVEN a stamp one hour in the future
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(-1), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is hot
      expect(fill).toBe(GRADIENTS.nature.hot);
    });

    it('should interpolate linearly between hot and cold AT the midpoint', () => {
      // GIVEN a stamp halfway between the thresholds
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(MIDPOINT_HOURS), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is the per-channel average of hot and cold
      expect(d3Color(fill)?.formatHex()).toBe(NATURE_MIDPOINT_HEX);
    });

    it('should return the interpolated color as #rrggbb', () => {
      // GIVEN a stamp between the thresholds
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(MIDPOINT_HOURS), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is a 6-digit hex color
      expect(fill).toMatch(HEX_COLOR_RE);
    });

    it('should return the hot color WHEN the stamp is within hotMs', () => {
      // GIVEN a stamp one hour old
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(1), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is hot
      expect(fill).toBe(GRADIENTS.nature.hot);
    });

    it('should return the cold color WHEN the stamp is beyond coldMs', () => {
      // GIVEN a stamp 500 hours old
      // WHEN coloring
      const fill = LeafColorRule.heatColor(hoursAgo(500), 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is cold
      expect(fill).toBe(GRADIENTS.nature.cold);
    });

    it('should return the nil color for a null stamp', () => {
      // GIVEN a null stamp (never visited)
      // WHEN coloring
      const fill = LeafColorRule.heatColor(null, 'nature', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is the nil color
      expect(fill).toBe(GRADIENTS.nature.nil);
    });

    it('should return the nil color for an undefined stamp', () => {
      // GIVEN no stamp at all
      // WHEN coloring
      const fill = LeafColorRule.heatColor(undefined, 'mono', HOT_MS, COLD_MS, NOW_MS);
      // THEN it is the nil color
      expect(fill).toBe(GRADIENTS.mono.nil);
    });
  });

  describe('settingsOf', () => {
    function configIn(unit: AgeUnit): HeatmapConfig {
      return {
        ...DEFAULT_HEATMAP_CONFIG,
        ageUnit: unit,
        ageThresholds: {
          ...DEFAULT_HEATMAP_CONFIG.ageThresholds,
          [unit]: { hot: { value: 2, min: 1, max: 10 }, cold: { value: 5, min: 3, max: 20 } },
        },
      };
    }

    it('should pass the color mode, gradient and field through', () => {
      // GIVEN the default config
      // WHEN extracting its color settings
      const { colorMode, gradKey, field } = LeafColorRule.settingsOf(DEFAULT_HEATMAP_CONFIG);
      // THEN they mirror the config
      expect({ colorMode, gradKey, field }).toEqual({
        colorMode: DEFAULT_HEATMAP_CONFIG.colorMode,
        gradKey: DEFAULT_HEATMAP_CONFIG.gradKey,
        field: DEFAULT_HEATMAP_CONFIG.field,
      });
    });

    it('should convert MINUTE thresholds to ms', () => {
      // GIVEN hot 2 / cold 5 minutes
      // WHEN extracting
      const { hotMs, coldMs } = LeafColorRule.settingsOf(configIn('minutes'));
      // THEN they are in ms
      expect({ hotMs, coldMs }).toEqual({ hotMs: 2 * 60_000, coldMs: 5 * 60_000 });
    });

    it('should convert HOUR thresholds to ms', () => {
      const { hotMs, coldMs } = LeafColorRule.settingsOf(configIn('hours'));
      expect({ hotMs, coldMs }).toEqual({ hotMs: 2 * MS_PER_HOUR, coldMs: 5 * MS_PER_HOUR });
    });

    it('should convert DAY thresholds to ms', () => {
      const { hotMs, coldMs } = LeafColorRule.settingsOf(configIn('days'));
      expect({ hotMs, coldMs }).toEqual({ hotMs: 2 * 24 * MS_PER_HOUR, coldMs: 5 * 24 * MS_PER_HOUR });
    });

    it('should ignore the sliders of the inactive units', () => {
      // GIVEN minutes active with default minute sliders, custom day sliders
      const config: HeatmapConfig = { ...configIn('days'), ageUnit: 'minutes' };
      // WHEN extracting
      const { hotMs } = LeafColorRule.settingsOf(config);
      // THEN the minute slider is used
      expect(hotMs).toBe(DEFAULT_HEATMAP_CONFIG.ageThresholds.minutes.hot.value * 60_000);
    });
  });

  describe('hasData', () => {
    it('should be false in heatmap mode WHEN the field stamp is missing', () => {
      // GIVEN a never-visited leaf
      // WHEN asking for visit-time data
      // THEN there is none
      expect(LeafColorRule.hasData(leaf(), 'heatmap', 'lastVisitedAt')).toBe(false);
    });

    it('should be true in type mode WHEN the field stamp is missing', () => {
      // GIVEN a never-visited leaf
      // WHEN asking in type mode
      // THEN there is data
      expect(LeafColorRule.hasData(leaf(), 'type', 'lastVisitedAt')).toBe(true);
    });
  });

  describe('typeColors', () => {
    it('should return the TYPE_C colors for a known type', () => {
      // GIVEN the excalidraw type
      // WHEN resolving its colors
      // THEN its hover is the TYPE_C hover
      expect(LeafColorRule.typeColors('excalidraw').hover).toBe(TYPE_C.excalidraw!.hover);
    });

    it('should return a #rrggbb unknown-type fill', () => {
      // GIVEN no type
      // WHEN resolving colors
      // THEN the fill is a 6-digit hex color (the public API's promised format)
      expect(LeafColorRule.typeColors(undefined).fill).toMatch(HEX_COLOR_RE);
    });

    it('should return the unknown-type colors for no type', () => {
      // GIVEN no type
      // WHEN resolving colors
      // THEN the unknown-type colors come back
      expect(LeafColorRule.typeColors(undefined)).toBe(LeafColorRule.UNKNOWN_TYPE_COLORS);
    });
  });
});
