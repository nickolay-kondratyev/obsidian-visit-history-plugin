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
  /** Colored ring stroke width; scales with the mark size. */
  readonly ringStrokePx: number;
  /** Contrast halo stroke width (wider than the ring, drawn under it). */
  readonly haloStrokePx: number;
}

/**
 * A square mark in ON-SCREEN px relative to the tile's top-left corner; its
 * outer extent (incl. the halo) is `sidePx + haloStrokePx`. FILLED when it is
 * the innermost drawn mark, else a FRAME (`frameStrokePx` set): a colored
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
/** Outermost mark size (outer extent incl. halo) as a share of the tile's shorter on-screen side. */
const MARKER_SIZE_TO_TILE_SIDE = 0.38;
/** Smallest outermost mark size; a tile that can't fit it (plus padding) shows no marker. */
const MARKER_MIN_SIZE_PX = 20;
/** Largest outermost mark size — the marker never dominates a huge tile. */
const MARKER_MAX_SIZE_PX = 64;
/** A tile shows the marker only when its shorter on-screen side fits the minimum size plus padding. */
const MARKER_MIN_TILE_PX = MARKER_MIN_SIZE_PX + 2 * MARKER_PAD_PX;
/** A nested mark smaller than this is too small to read: it and every mark inside it are not drawn. */
const NESTED_MARK_MIN_SIZE_PX = 12;
/** Colored ring stroke as a share of the ring's size. */
const RING_STROKE_TO_SIZE = 0.12;
/** Halo stroke relative to the ring stroke — the halo shows on both sides of the ring. */
const RING_HALO_TO_RING_STROKE = 2;
/** Square corner radius as a share of its size — slightly rounded, still reads as a square. */
const SQUARE_CORNER_RADIUS_TO_SIZE = 0.1;
/** Filled square halo outline as a share of its size (thinner than a ring's halo — it only edges the fill). */
const FILLED_SQUARE_HALO_TO_SIZE = 0.06;
/**
 * Colored frame stroke of a square with a hole, as a share of its size —
 * thinner than a ring's, keeping the hole big: at the 64 px cap a
 * square ⊃ ring ⊃ square ⊃ ring stack still draws all four marks.
 */
const FRAME_STROKE_TO_SIZE = 0.08;
/** Frame halo stroke as a share of its size: shows 0.02 on each side of the colored frame stroke. */
const FRAME_HALO_TO_SIZE = 0.12;
/**
 * Room left between a hole's halo edge and the nested mark, as a share of the
 * PARENT's size. A ring's hole is 1 − 2·0.24 = 0.52 of its size, so a ring in a
 * ring is exactly half its parent (the pre-list inner ring look).
 */
const NESTED_GAP_TO_PARENT_SIZE = 0.02;

/**
 * Places a tile's attention marks: concentric at the tile center, outermost
 * first. The outermost mark's size comes from the tile's shorter ON-SCREEN side
 * (clamped); each next mark fits inside the previous one's hole — a circle or
 * square in a square hole, or a circle in a ring hole, takes the hole's width;
 * a square in a ring hole is inscribed (÷ √2). Circles are always rings; a
 * square is a frame when a drawn mark sits inside it, else filled. Pure.
 */
export class AttentionMarkerLayout {
  /** The spots for `marks` (outermost first) on a tile of this on-screen size; `undefined` when the tile is too small. */
  static place(width: number, height: number, marks: AttentionMarks): AttentionMarkerSpots | undefined {
    const shorterSide = Math.min(width, height);
    if (shorterSide < MARKER_MIN_TILE_PX || marks.length === 0) return undefined;
    const sizes = AttentionMarkerLayout.nestedSizes(marks, shorterSide);
    return sizes.map(({ mark, size }, depth) => {
      const center = { cxPx: width / 2, cyPx: height / 2 };
      if (mark.shape === 'circle') return AttentionMarkerLayout.ringSpot(center, size, depth, mark.color);
      const holdsMark = depth < sizes.length - 1;
      return AttentionMarkerLayout.squareSpot(center, size, depth, mark.color, holdsMark);
    });
  }

  /** Each drawn mark with its size (outer extent incl. halo); stops at the first nested mark below the minimum. */
  private static nestedSizes(marks: AttentionMarks, shorterSide: number): { mark: AttentionMark; size: number }[] {
    const sized: { mark: AttentionMark; size: number }[] = [];
    let parent: { shape: AttentionMarkerShape; size: number } | undefined;
    for (const mark of marks) {
      const size = parent
        ? AttentionMarkerLayout.nestedSize(parent.shape, parent.size, mark.shape)
        : Math.min(MARKER_MAX_SIZE_PX, Math.max(MARKER_MIN_SIZE_PX, shorterSide * MARKER_SIZE_TO_TILE_SIDE));
      if (parent && size < NESTED_MARK_MIN_SIZE_PX) break;
      sized.push({ mark, size });
      parent = { shape: mark.shape, size };
    }
    return sized;
  }

  /** The size of a `childShape` mark fitted inside a `parentShape` mark's hole. */
  private static nestedSize(parentShape: AttentionMarkerShape, parentSize: number, childShape: AttentionMarkerShape): number {
    const haloToSize = parentShape === 'circle' ? RING_STROKE_TO_SIZE * RING_HALO_TO_RING_STROKE : FRAME_HALO_TO_SIZE;
    // The halo is the outermost stroke on both edges: the free hole is the size minus a halo on each side.
    const holeWidth = parentSize * (1 - 2 * haloToSize);
    const fit = holeWidth - parentSize * NESTED_GAP_TO_PARENT_SIZE;
    const isSquareInRing = parentShape === 'circle' && childShape === 'square';
    return isSquareInRing ? fit / Math.SQRT2 : fit;
  }

  /** A ring of the given size (incl. halo) at the center. */
  private static ringSpot(center: { cxPx: number; cyPx: number }, size: number, depth: number, color: string): RingSpot {
    const ringStrokePx = size * RING_STROKE_TO_SIZE;
    const haloStrokePx = ringStrokePx * RING_HALO_TO_RING_STROKE;
    // The halo's outer edge sits at r + halo / 2 = size / 2.
    return { shape: 'circle', depth, color, ...center, rPx: (size - haloStrokePx) / 2, ringStrokePx, haloStrokePx };
  }

  /** A square of the given size (incl. halo) at the center: a frame when it holds a mark, else filled. */
  private static squareSpot(
    center: { cxPx: number; cyPx: number },
    size: number,
    depth: number,
    color: string,
    holdsMark: boolean,
  ): SquareSpot {
    const haloStrokePx = size * (holdsMark ? FRAME_HALO_TO_SIZE : FILLED_SQUARE_HALO_TO_SIZE);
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
      frameStrokePx: holdsMark ? size * FRAME_STROKE_TO_SIZE : undefined,
    };
  }
}
