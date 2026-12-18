import { describe, expect, it } from 'vitest';
import { AttentionMarkerLayout, type MarkSpot, type RingSpot, type SquareSpot } from './AttentionMarkerLayout';
import type { AttentionMark, AttentionMarks } from '../AttentionMarkerRule';

// GIVEN base (innermost / lone mark) size = 38% of the shorter on-screen side,
// clamped to [20, 64]; the stack grows outward and must fit the shorter side − 2 × 3 pad.
const RING: AttentionMark = { shape: 'circle', color: '#e9973f' };
const RING_2: AttentionMark = { shape: 'circle', color: '#e040fb' };
const SQUARE: AttentionMark = { shape: 'square', color: '#e53935' };
const SQUARE_2: AttentionMark = { shape: 'square', color: '#123456' };
/** 400 px tile → base size 64 (the cap). */
const HUGE = 400;

/** A spot's outer extent incl. halo: diameter of a ring, side of a square. */
function sizeOf(spot: MarkSpot | undefined): number | undefined {
  if (!spot) return undefined;
  return spot.shape === 'circle' ? 2 * spot.rPx + spot.haloStrokePx : spot.sidePx + spot.haloStrokePx;
}

/** Free hole width inside a spot's halo (ring hole diameter / frame hole side). */
function holeOf(spot: MarkSpot): number {
  return spot.shape === 'circle' ? 2 * spot.rPx - spot.haloStrokePx : spot.sidePx - spot.haloStrokePx;
}

function place(marks: AttentionMarks, width = HUGE, height = HUGE): readonly MarkSpot[] {
  return AttentionMarkerLayout.place(width, height, marks) ?? [];
}

function ring(spot: MarkSpot | undefined): RingSpot | undefined {
  return spot?.shape === 'circle' ? spot : undefined;
}

function square(spot: MarkSpot | undefined): SquareSpot | undefined {
  return spot?.shape === 'square' ? spot : undefined;
}

describe('AttentionMarkerLayout', () => {
  describe('place — lone mark', () => {
    it('should center a ring on the tile', () => {
      const spot = ring(place([RING], 100, 60)[0]);

      expect([spot?.cxPx, spot?.cyPx]).toEqual([50, 30]);
    });

    it('should size it from the shorter tile side', () => {
      // 60 × 0.38 = 22.8
      expect(sizeOf(place([RING], 100, 60)[0])).toBeCloseTo(22.8);
    });

    it('should keep the minimum size on a small tile', () => {
      // 30 × 0.38 = 11.4 < 20 → 20
      expect(sizeOf(place([RING], 100, 30)[0])).toBeCloseTo(20);
    });

    it('should cap the size on a huge tile', () => {
      expect(sizeOf(place([RING])[0])).toBeCloseTo(64);
    });

    it('should scale the ring stroke with the size', () => {
      // 64 × 0.12
      expect(ring(place([RING])[0])?.ringStrokePx).toBeCloseTo(7.68);
    });

    it('should show the marker on a tile exactly at the minimum size', () => {
      expect(AttentionMarkerLayout.place(26, 26, [RING])).toBeDefined();
    });

    it('should hide the marker on a tile too narrow for it', () => {
      expect(AttentionMarkerLayout.place(25, 60, [RING])).toBeUndefined();
    });

    it('should hide the marker on a tile too short for it', () => {
      expect(AttentionMarkerLayout.place(100, 25, [SQUARE])).toBeUndefined();
    });

    it('should place nothing for no marks', () => {
      expect(AttentionMarkerLayout.place(HUGE, HUGE, [])).toBeUndefined();
    });

    it('should give a lone square the full marker size, centered', () => {
      // shorter side 100 → 38 → square spans [81, 31]..[119, 69] on a 200 × 100 tile
      const spot = square(place([SQUARE], 200, 100)[0]);
      const half = (spot?.haloStrokePx ?? 0) / 2;

      expect([spot && spot.xPx - half, spot && spot.yPx - half, sizeOf(spot)].map(v => Number(v?.toFixed(6))))
        .toEqual([81, 31, 38]);
    });

    it('should round a square\'s corners only slightly', () => {
      const spot = square(place([SQUARE])[0]);

      expect(spot && spot.cornerRadiusPx / spot.sidePx).toBeLessThan(0.15);
    });
  });

  describe('place — nesting', () => {
    it('should keep the marks in stacking order with depth 0 outermost (all four fit at the size cap)', () => {
      const spots = place([SQUARE, RING, SQUARE_2, RING_2]);

      expect(spots.map(s => [s.depth, s.shape, s.color])).toEqual([
        [0, 'square', SQUARE.color], [1, 'circle', RING.color], [2, 'square', SQUARE_2.color], [3, 'circle', RING_2.color],
      ]);
    });

    it('should center every nested mark on the tile', () => {
      const spots = place([SQUARE, RING], 200, 100);
      const sq = square(spots[0]);
      const center = sq ? [sq.xPx + sq.sidePx / 2, sq.yPx + sq.sidePx / 2] : [];

      expect([...center, ring(spots[1])?.cxPx, ring(spots[1])?.cyPx]).toEqual([100, 50, 100, 50]);
    });

    it('should give the innermost mark of a stack the lone-mark size', () => {
      expect(sizeOf(place([SQUARE, RING, SQUARE_2, RING_2])[3])).toBeCloseTo(sizeOf(place([RING_2])[0]) ?? 0);
    });

    it('should grow a ring around a ring by its halo on both sides plus a gap', () => {
      // 64 + 64 × (0.02 + 2 × 0.24) = 96
      expect(sizeOf(place([RING, RING_2])[0])).toBeCloseTo(96);
    });

    it('should circumscribe a square with a ring (diagonal + gap + halos)', () => {
      // 64 × √2 + 64 × (0.02 + 2 × 0.24)
      expect(sizeOf(place([RING, SQUARE])[0])).toBeCloseTo(64 * Math.SQRT2 + 32);
    });

    it('should keep the band widths of an outer ring at the base size\'s, not its own', () => {
      const [outer, inner] = place([RING, RING_2]);

      expect(ring(outer)?.ringStrokePx).toBeCloseTo(ring(inner)?.ringStrokePx ?? 0);
    });

    it.each([
      ['ring in ring', [RING, RING_2]],
      ['ring in square', [SQUARE, RING]],
      ['square in ring', [RING, SQUARE]],
      ['square in square', [SQUARE, SQUARE_2]],
    ] as const)('should wrap a %s with the child inside the parent\'s hole', (_name, marks) => {
      const [parent, child] = place(marks);
      const childExtent = child?.shape === 'square' && parent?.shape === 'circle'
        ? (sizeOf(child) ?? 0) * Math.SQRT2 // a square's diagonal must fit a round hole
        : sizeOf(child) ?? 0;

      expect(parent && childExtent < holeOf(parent)).toBe(true);
    });

    it('should make every outer mark larger than the mark inside it', () => {
      const sizes = place([SQUARE, RING, SQUARE_2, RING_2]).map(s => sizeOf(s) ?? 0);

      expect(sizes.every((size, i) => i === 0 || size < (sizes[i - 1] ?? 0))).toBe(true);
    });

    it('should draw a square that holds a mark as a frame', () => {
      expect(square(place([SQUARE, RING])[0])?.frameStrokePx).toBeGreaterThan(0);
    });

    it('should fill the innermost square', () => {
      expect(square(place([RING, SQUARE])[1])?.frameStrokePx).toBeUndefined();
    });

    it('should fill a lone square', () => {
      expect(square(place([SQUARE])[0])?.frameStrokePx).toBeUndefined();
    });

    it('should leave a frame\'s halo outside its colored stroke on both edges', () => {
      const frame = square(place([SQUARE, RING])[0]);

      expect(frame && frame.haloStrokePx > (frame.frameStrokePx ?? Infinity)).toBe(true);
    });
  });

  describe('place — fitting the tile', () => {
    // GIVEN [SQUARE, RING, SQUARE_2, RING_2] grows to ≈ 2.54 × the base size.
    const STACK = [SQUARE, RING, SQUARE_2, RING_2];

    it('should scale a stack too big for the tile down so it fits inside the padding', () => {
      // shorter side 100 → base 38 → stack ≈ 96.6 > 94 → scaled to 94
      expect(sizeOf(place(STACK, 200, 100)[0])).toBeCloseTo(94);
    });

    it('should scale the whole stack uniformly (inner-to-outer size ratio kept)', () => {
      const big = place(STACK);
      const fitted = place(STACK, 200, 100);
      const ratio = (spots: readonly MarkSpot[]): number => (sizeOf(spots[3]) ?? 0) / (sizeOf(spots[0]) ?? 1);

      expect(ratio(fitted)).toBeCloseTo(ratio(big));
    });

    it('should scale the band widths with the stack', () => {
      // base 38 → scaled by 94 / 96.6: ring stroke < 38 × 0.12
      expect(ring(place(STACK, 200, 100)[1])?.ringStrokePx).toBeLessThan(38 * 0.12);
    });

    it('should keep all marks when the scaled base stays at the minimum or above', () => {
      // shorter side 36 → base 20, two rings 30 ≤ 30
      expect(place([RING, RING_2], 100, 36)).toHaveLength(2);
    });

    it('should drop the innermost ring when the stack can\'t fit at the minimum base', () => {
      // shorter side 35 → two rings need base 29 / 1.5 ≈ 19.3 < 20 → outer ring alone
      expect(place([RING, RING_2], 100, 35).map(s => s.color)).toEqual([RING.color]);
    });

    it('should give the kept outermost mark the base size after trimming', () => {
      expect(sizeOf(place([RING, RING_2], 100, 35)[0])).toBeCloseTo(sizeOf(place([RING], 100, 35)[0]) ?? 0);
    });

    it('should fill a square that became the innermost after trimming', () => {
      // shorter side 30 → square ⊃ ring needs base 24 / 1.26 ≈ 19 < 20 → square alone, filled
      const spots = place([SQUARE, RING], 100, 30);

      expect([spots.length, square(spots[0])?.frameStrokePx]).toEqual([1, undefined]);
    });

    it('should trim only as far as needed, keeping the outer marks in order', () => {
      // shorter side 54 → the 4-stack (≈ 2.54 bases) needs ≥ 56.8; square ⊃ ring ⊃ filled square (≈ 2.17) needs ≥ 49.5
      const spots = place(STACK, 100, 54);

      expect(spots.map(s => s.color)).toEqual([SQUARE.color, RING.color, SQUARE_2.color]);
    });

    it('should hide the marker only when the outermost mark alone can\'t fit', () => {
      expect(AttentionMarkerLayout.place(100, 25, [RING, RING_2])).toBeUndefined();
    });
  });
});
