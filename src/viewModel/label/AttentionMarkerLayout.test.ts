import { describe, expect, it } from 'vitest';
import { AttentionMarkerLayout, type MarkSpot, type RingSpot, type SquareSpot } from './AttentionMarkerLayout';
import type { AttentionMark, AttentionMarks } from '../AttentionMarkerRule';

// GIVEN outermost size = 38% of the shorter on-screen side, clamped to [20, 64];
// min tile side 20 + 2 × 3 pad = 26; nested marks below 12 px are not drawn.
const RING: AttentionMark = { shape: 'circle', color: '#e9973f' };
const RING_2: AttentionMark = { shape: 'circle', color: '#e040fb' };
const SQUARE: AttentionMark = { shape: 'square', color: '#e53935' };
const SQUARE_2: AttentionMark = { shape: 'square', color: '#123456' };
/** 400 px tile → outermost size 64 (the cap). */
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
  describe('place — outermost mark', () => {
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

    it('should give the outermost mark the same size whatever its shape', () => {
      expect(sizeOf(place([SQUARE, RING])[0])).toBeCloseTo(sizeOf(place([RING])[0]) ?? 0);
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

    it('should size a ring in a ring at half its parent (the pre-list inner ring look)', () => {
      const spots = place([RING, RING_2]);

      expect(sizeOf(spots[1])).toBeCloseTo(32);
    });

    it.each([
      ['ring in ring', [RING, RING_2]],
      ['ring in square', [SQUARE, RING]],
      ['square in ring', [RING, SQUARE]],
      ['square in square', [SQUARE, SQUARE_2]],
    ] as const)('should fit a %s inside the parent\'s hole', (_name, marks) => {
      const [parent, child] = place(marks);
      const childExtent = child?.shape === 'square' && parent?.shape === 'circle'
        ? (sizeOf(child) ?? 0) * Math.SQRT2 // a square's diagonal must fit a round hole
        : sizeOf(child) ?? 0;

      expect(parent && childExtent < holeOf(parent)).toBe(true);
    });

    it('should inscribe a square in a ring (side = ring\'s fit ÷ √2)', () => {
      const asRing = sizeOf(place([RING, RING_2])[1]) ?? 0;

      expect(sizeOf(place([RING, SQUARE])[1])).toBeCloseTo(asRing / Math.SQRT2);
    });

    it('should give a ring in a square the full hole width (bigger than in a ring)', () => {
      expect(sizeOf(place([SQUARE, RING])[1])).toBeGreaterThan(sizeOf(place([RING, RING_2])[1]) ?? 0);
    });

    it('should fit a ring and a square the same in a square hole', () => {
      expect(sizeOf(place([SQUARE, RING])[1])).toBeCloseTo(sizeOf(place([SQUARE, SQUARE_2])[1]) ?? 0);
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

  describe('place — depth cutoff', () => {
    it('should show a nested ring just above the minimum size', () => {
      // shorter side 64 → outer 24.32, nested ring 12.16 ≥ 12
      expect(place([RING, RING_2], 100, 64)).toHaveLength(2);
    });

    it('should drop a nested ring below the minimum size, keeping the outer one', () => {
      // shorter side 60 → outer 22.8, nested ring 11.4 < 12
      expect(place([RING, RING_2], 100, 60).map(s => s.color)).toEqual([RING.color]);
    });

    it('should drop every mark inside a dropped one', () => {
      // 64 → ring 32 → square (32 × 0.52 − 0.64) / √2 ≈ 11.3 < 12: dropped, and the ring inside it too
      expect(place([RING, RING_2, SQUARE, RING]).map(s => s.depth)).toEqual([0, 1]);
    });

    it('should drop a square inscribed in a ring when too small', () => {
      // shorter side 64 → ring 24.32 → square ≈ 8.6 < 12
      expect(place([RING, SQUARE, RING_2], 100, 64).map(s => s.shape)).toEqual(['circle']);
    });

    it('should fill a square whose inner mark is too small to draw', () => {
      // shorter side 40 → square 20 (min) → square 14.8 → ring 10.95 < 12: dropped
      const spots = place([SQUARE, SQUARE_2, RING], 100, 40);

      expect([spots.length, square(spots[1])?.frameStrokePx]).toEqual([2, undefined]);
    });
  });
});
