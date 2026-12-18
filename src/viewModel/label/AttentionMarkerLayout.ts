import type { AttentionMark, AttentionMarks } from '../AttentionMarkerRule';
import type { AttentionMarkerShape } from '../AttentionMarkerSetting';

/** What every placed mark carries: its stacking depth (0 = outermost) and color. */
interface MarkSpotBase {
  readonly depth: number;
  /** `#rrggbb` ring stroke / square fill. */
  readonly color: string;
}

/**
 * A circle mark = a ring (donut) in ON-SCREEN px relative to the tile's
 * top-left corner. Drawn as a halo ring under the colored ring, both on the
 * same centerline; the outer extent is `rPx + haloStrokePx / 2`.
 */
export interface RingSpot extends MarkSpotBase {
  readonly shape: 'circle';
  readonly cxPx: number;
  readonly cyPx: number;
  /** Ring centerline radius. */
  readonly rPx: number;
  /** Colored ring stroke width; fixed per stack (from the base size). */
  readonly ringStrokePx: number;
  /** Contrast halo stroke width (wider than the ring, drawn under it). */
  readonly haloStrokePx: number;
}

/**
 * A square mark in ON-SCREEN px relative to the tile's top-left corner; its
 * outer extent (incl. the halo) is `sidePx + haloStrokePx`. FILLED when it is
 * the innermost mark, else a FRAME (`frameStrokePx` set): a colored
 * stroke over a wider halo stroke on the same path, leaving a hole for the
 * marks inside it.
 */
export interface SquareSpot extends MarkSpotBase {
  readonly shape: 'square';
  /** Top-left corner of the square's path (inset by half the halo). */
  readonly xPx: number;
  readonly yPx: number;
  /** Side of the path. */
  readonly sidePx: number;
  readonly cornerRadiusPx: number;
  /** Contrast halo stroke width: the outline of a filled square; under the colored stroke of a frame. */
  readonly haloStrokePx: number;
  /** Colored frame stroke width; `undefined` = filled square (no hole). */
  readonly frameStrokePx: number | undefined;
}

export type MarkSpot = RingSpot | SquareSpot;

/** The placed marks, OUTERMOST first (paint order); never empty. */
export type AttentionMarkerSpots = readonly MarkSpot[];

/** Same inset as the tile labels (TileLabelLayout). */
const MARKER_PAD_PX = 3;
/**
 * Base size (outer extent incl. halo) = the INNERMOST mark's size, as a share of
 * the tile's shorter on-screen side. A lone mark has exactly this size.
 */
const MARKER_SIZE_TO_TILE_SIDE = 0.38;
/** Smallest base size; a stack that can't fit with at least this base is trimmed from its innermost end. */
const MARKER_MIN_SIZE_PX = 20;
/** Smallest shorter side that fits a lone mark (1 base unit) at the minimum base plus padding. */
const MARKER_MIN_TILE_PX = MARKER_MIN_SIZE_PX + 2 * MARKER_PAD_PX;
/** Largest base size — a lone mark never dominates a huge tile. */
const MARKER_MAX_SIZE_PX = 64;
/*
 * Band widths below are shares of the BASE size and FIXED for the whole stack:
 * outer marks grow by these bands, they do not thicken with their own size.
 */
/** Colored ring stroke as a share of the base size. */
const RING_STROKE_TO_BASE = 0.12;
/** Halo stroke relative to the ring stroke — the halo shows on both sides of the ring. */
const RING_HALO_TO_RING_STROKE = 2;
/** Square corner radius as a share of its OWN size — slightly rounded at any size, still reads as a square. */
const SQUARE_CORNER_RADIUS_TO_SIZE = 0.1;
/** Filled square halo outline as a share of the base size (thinner than a ring's halo — it only edges the fill). */
const FILLED_SQUARE_HALO_TO_BASE = 0.06;
/** Colored frame stroke of a square with a hole, as a share of the base size — thinner than a ring's. */
const FRAME_STROKE_TO_BASE = 0.08;
/** Frame halo stroke as a share of the base size: shows 0.02 on each side of the colored frame stroke. */
const FRAME_HALO_TO_BASE = 0.12;
/** Room between a hole's halo edge and the mark inside it, as a share of the base size. */
const NESTED_GAP_TO_BASE = 0.02;

/** A mark with its outer extent (incl. halo) in base-size units (innermost = 1). */
interface UnitSizedMark {
  readonly mark: AttentionMark;
  readonly unitSize: number;
}

/**
 * Places a tile's attention marks: concentric at the tile center, outermost
 * first. The stack GROWS OUTWARD: the innermost mark takes the base size (from
 * the tile's shorter ON-SCREEN side, clamped — a lone mark's size), and each
 * outer mark wraps the one inside it with a band (its halo on both sides + a
 * gap) of fixed width derived from the base size. A ring around a square
 * circumscribes it (× √2). When the stack is wider than the tile (minus
 * padding), the whole stack scales down uniformly; if that takes the base
 * below its minimum, marks are dropped from the INNERMOST end (lowest
 * priority) until the rest fits — only a tile too small for the outermost mark
 * alone shows nothing. Circles are always rings; a square is
 * a frame when a mark sits inside it, else filled. Pure.
 */
export class AttentionMarkerLayout {
  /** The spots for `marks` (outermost first) on a tile of this on-screen size; `undefined` when the tile is too small. */
  static place(width: number, height: number, marks: AttentionMarks): AttentionMarkerSpots | undefined {
    const shorterSide = Math.min(width, height);
    // Cheap exit for slivers (most tiles of a big vault): no trimmed stack can fit.
    if (shorterSide < MARKER_MIN_TILE_PX) return undefined;
    // Trim from the INNERMOST end (lowest priority), never the middle: a deep stack keeps its outer marks.
    for (let drawn = marks.length; drawn > 0; drawn--) {
      const unitSized = AttentionMarkerLayout.unitSizes(marks.slice(0, drawn));
      const base = AttentionMarkerLayout.fittingBase(shorterSide, unitSized[0]?.unitSize ?? 1);
      if (base !== undefined) return AttentionMarkerLayout.spots(width, height, unitSized, base);
    }
    return undefined;
  }

  /** The base size for a stack this many base units wide: preferred, else scaled to fit; `undefined` below the minimum. */
  private static fittingBase(shorterSide: number, outermostUnitSize: number): number | undefined {
    const preferredBase = Math.min(MARKER_MAX_SIZE_PX, Math.max(MARKER_MIN_SIZE_PX, shorterSide * MARKER_SIZE_TO_TILE_SIDE));
    const base = Math.min(preferredBase, (shorterSide - 2 * MARKER_PAD_PX) / outermostUnitSize);
    return base < MARKER_MIN_SIZE_PX ? undefined : base;
  }

  /** The drawn spots (outermost first) for a stack that fits at `base`. */
  private static spots(width: number, height: number, unitSized: readonly UnitSizedMark[], base: number): MarkSpot[] {
    const center = { cxPx: width / 2, cyPx: height / 2 };
    return unitSized.map(({ mark, unitSize }, depth) => {
      const size = unitSize * base;
      if (mark.shape === 'circle') return AttentionMarkerLayout.ringSpot(center, size, base, depth, mark.color);
      const holdsMark = depth < unitSized.length - 1;
      return AttentionMarkerLayout.squareSpot(center, size, base, depth, mark.color, holdsMark);
    });
  }

  /** Each mark (outermost first) with its size in base units, grown outward from the innermost (= 1). */
  private static unitSizes(marks: AttentionMarks): UnitSizedMark[] {
    const sized: UnitSizedMark[] = [];
    let child: UnitSizedMark | undefined;
    for (const mark of [...marks].reverse()) {
      const unitSize = child ? AttentionMarkerLayout.wrappingUnitSize(mark.shape, child) : 1;
      child = { mark, unitSize };
      sized.unshift(child);
    }
    return sized;
  }

  /** The base-unit size of a `shape` mark wrapping `child`: its hole fits the child plus a gap, plus its halo on both sides. */
  private static wrappingUnitSize(shape: AttentionMarkerShape, child: UnitSizedMark): number {
    const isRingAroundSquare = shape === 'circle' && child.mark.shape === 'square';
    // A square's diagonal must fit a round hole.
    const childExtent = isRingAroundSquare ? child.unitSize * Math.SQRT2 : child.unitSize;
    const haloToBase = shape === 'circle' ? RING_STROKE_TO_BASE * RING_HALO_TO_RING_STROKE : FRAME_HALO_TO_BASE;
    return childExtent + NESTED_GAP_TO_BASE + 2 * haloToBase;
  }

  /** A ring of the given size (incl. halo) at the center, banded from the base size. */
  private static ringSpot(center: { cxPx: number; cyPx: number }, size: number, base: number, depth: number, color: string): RingSpot {
    const ringStrokePx = base * RING_STROKE_TO_BASE;
    const haloStrokePx = ringStrokePx * RING_HALO_TO_RING_STROKE;
    // The halo's outer edge sits at r + halo / 2 = size / 2.
    return { shape: 'circle', depth, color, ...center, rPx: (size - haloStrokePx) / 2, ringStrokePx, haloStrokePx };
  }

  /** A square of the given size (incl. halo) at the center: a frame when it holds a mark, else filled. */
  private static squareSpot(
    center: { cxPx: number; cyPx: number },
    size: number,
    base: number,
    depth: number,
    color: string,
    holdsMark: boolean,
  ): SquareSpot {
    const haloStrokePx = base * (holdsMark ? FRAME_HALO_TO_BASE : FILLED_SQUARE_HALO_TO_BASE);
    // The halo is centered on the path: inset by half of it so the outer edge spans exactly `size`.
    const sidePx = size - haloStrokePx;
    return {
      shape: 'square',
      depth,
      color,
      xPx: center.cxPx - sidePx / 2,
      yPx: center.cyPx - sidePx / 2,
      sidePx,
      cornerRadiusPx: size * SQUARE_CORNER_RADIUS_TO_SIZE,
      haloStrokePx,
      frameStrokePx: holdsMark ? base * FRAME_STROKE_TO_BASE : undefined,
    };
  }
}
