import { color as d3Color } from 'd3-color';
import { interpolateRgb } from 'd3-interpolate';
import type { VaultNode } from '../core/data/VaultNode';
import { MS_PER_AGE_UNIT, type HeatmapConfig } from './heatmapConfig';
import { GRADIENTS, TYPE_C, type ColorMode, type GradientKey, type HeatField, type TypeColors } from '../view/constants';

/** The heatmap color settings a leaf's base color depends on (unit-agnostic ms thresholds). */
export interface LeafColorSettings {
  readonly colorMode: ColorMode;
  readonly gradKey: GradientKey;
  readonly field: HeatField;
  /** Age (ms) up to which a file gets the full hot color. */
  readonly hotMs: number;
  /** Age (ms) from which a file gets the full cold color. */
  readonly coldMs: number;
}

/** A leaf's un-hovered color. */
export interface LeafBaseColor {
  /** Always `#rrggbb` (the public API promises this format). */
  readonly fill: string;
  /** false → `fill` is the gradient's "no data" (nil) color; the heatmap dims these tiles. */
  readonly hasData: boolean;
}

/** The fill + hover pair a file type is drawn with in type color mode. */
export type TypeFillColors = Pick<TypeColors, 'fill' | 'hover'>;

/**
 * The ONE owner of how a file is colored: the heatmap's tiles (view/utils
 * leafFill/leafOpacity — hover brightening stays in the view) and the public
 * cross-plugin API both ask this rule, so they can never disagree.
 *
 * Pure (obsidian-free, no DOM); time is passed in as `nowMs`.
 */
export class LeafColorRule {
  /** Type-mode colors for a file type with no TYPE_C entry. */
  static readonly UNKNOWN_TYPE_COLORS: TypeFillColors = { fill: '#555555', hover: '#777777' };

  /** The color settings of a heatmap config (thresholds = the ACTIVE unit's slider values, in ms). */
  static settingsOf(config: HeatmapConfig): LeafColorSettings {
    const msPerUnit = MS_PER_AGE_UNIT[config.ageUnit];
    const thresholds = config.ageThresholds[config.ageUnit];
    return {
      colorMode: config.colorMode,
      gradKey: config.gradKey,
      field: config.field,
      hotMs: thresholds.hot.value * msPerUnit,
      coldMs: thresholds.cold.value * msPerUnit,
    };
  }

  /** The leaf's un-hovered fill and whether it has data under `settings`. */
  static baseColor(leaf: VaultNode, settings: LeafColorSettings, nowMs: number): LeafBaseColor {
    const hasData = LeafColorRule.hasData(leaf, settings.colorMode, settings.field);
    if (settings.colorMode === 'heatmap') {
      const ts = leaf[settings.field];
      return { fill: LeafColorRule.heatColor(ts, settings.gradKey, settings.hotMs, settings.coldMs, nowMs), hasData };
    }
    return { fill: LeafColorRule.typeColors(leaf.type).fill, hasData };
  }

  /** Whether the leaf has data to color by: always in type mode; heatmap mode needs the field's timestamp. */
  static hasData(leaf: VaultNode, colorMode: ColorMode, field: HeatField): boolean {
    return colorMode === 'type' || leaf[field] != null;
  }

  /**
   * Gradient color for a timestamp: hot within `hotMs` of age, cold from
   * `coldMs`, interpolated in between; the nil color when there is no timestamp.
   * Always `#rrggbb`.
   */
  static heatColor(
    ts: number | null | undefined,
    gradKey: GradientKey,
    hotMs: number,
    coldMs: number,
    nowMs: number,
  ): string {
    const g = GRADIENTS[gradKey];
    if (ts == null) return g.nil;

    const ageMs = nowMs - ts;
    if (ageMs <= hotMs) return g.hot;
    if (ageMs >= coldMs) return g.cold;

    // interpolateRgb yields `rgb(r, g, b)` — normalized to hex (same color) so
    // every fill this rule returns has ONE format.
    const interpolated = interpolateRgb(g.hot, g.cold)((ageMs - hotMs) / (coldMs - hotMs));
    return d3Color(interpolated)!.formatHex();
  }

  /** Type-mode colors for a file type (UNKNOWN_TYPE_COLORS when the type has no entry). */
  static typeColors(type: VaultNode['type']): TypeFillColors {
    return TYPE_C[type ?? ''] ?? LeafColorRule.UNKNOWN_TYPE_COLORS;
  }
}
