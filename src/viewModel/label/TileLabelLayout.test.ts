import { describe, expect, it } from 'vitest';
import { TileLabelLayout, type LabelFont, type TileLabels } from './TileLabelLayout';
import { FakeCharWidthMeasurer } from '../../testSupport/FakeCharWidthMeasurer';
import type { AttentionMarks } from '../AttentionMarkerRule';

// GIVEN all label fonts at 10 px over fake widths (Latin 6 px) →
// line height 12, pad 3, title needs width > 35.
const FONT_SIZE_PX = 10;
const LINE_HEIGHT_PX = 12;
const FONT: LabelFont = { measurer: new FakeCharWidthMeasurer(), fontSizePx: FONT_SIZE_PX };
// Tag font 5 px → tag line height 6 (same fake char widths).
const TAG_FONT_SIZE_PX = 5;
const TAG_FONT: LabelFont = { measurer: new FakeCharWidthMeasurer(), fontSizePx: TAG_FONT_SIZE_PX };
const layout = new TileLabelLayout({ tile: FONT, tileTags: TAG_FONT, folder: FONT, topFolder: FONT });

const ZOOM_1 = 1;
const LONG_NAME = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda';
// '33m ago' = 7 chars × 6 = 42 px + 2 × 3 px pad → fits from width 48.
const AGO = '33m ago';
const AGO_MIN_WIDTH = 48;
const CORNER_MIN_HEIGHT = 3 * LINE_HEIGHT_PX;

function titleTexts(labels: TileLabels): string[] {
  return labels.title.map((l) => l.text);
}

describe('TileLabelLayout', () => {
  describe('leafLabels', () => {
    describe('title', () => {
      it('should show a name that fits in full on one line', () => {
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'Short.md', undefined);

        expect(titleTexts(labels)).toEqual(['Short.md']);
      });

      it('should wrap over as many lines as the tile height allows', () => {
        // (60 − 3 pad) / 12 → 4 lines
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, LONG_NAME, undefined);

        expect(labels.title).toHaveLength(4);
      });

      it('should end the last visible line with an ellipsis when the name is cut', () => {
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, LONG_NAME, undefined);

        expect(labels.title.at(-1)?.text.endsWith('…')).toBe(true);
      });

      it('should stack lines one line height apart', () => {
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, LONG_NAME, undefined);

        expect(labels.title.map((l) => l.baselinePx)).toEqual([13, 25, 37, 49]);
      });

      it('should show no title on a tile exactly at the minimum width', () => {
        const labels = layout.leafLabels({ width: 35, height: 60 }, ZOOM_1, 'ab', undefined);

        expect(labels.title).toEqual([]);
      });

      it('should show a title on a tile one px wider than the minimum width', () => {
        const labels = layout.leafLabels({ width: 36, height: 60 }, ZOOM_1, 'ab', undefined);

        expect(titleTexts(labels)).toEqual(['ab']);
      });

      it('should show no title on a tile shorter than one line', () => {
        const labels = layout.leafLabels({ width: 100, height: 14 }, ZOOM_1, 'ab', undefined);

        expect(labels.title).toEqual([]);
      });

      it('should show one title line on a tile exactly one line tall', () => {
        const labels = layout.leafLabels({ width: 100, height: 15 }, ZOOM_1, 'ab', undefined);

        expect(titleTexts(labels)).toEqual(['ab']);
      });
    });

    describe('corner label', () => {
      it('should fit when the tile has room for title, blank line and label', () => {
        const labels = layout.leafLabels({ width: AGO_MIN_WIDTH, height: CORNER_MIN_HEIGHT }, ZOOM_1, 'a', AGO);

        expect(labels.corner?.text).toBe(AGO);
      });

      it('should not fit when the tile is one px short of three lines', () => {
        const labels = layout.leafLabels({ width: 200, height: CORNER_MIN_HEIGHT - 1 }, ZOOM_1, 'a', AGO);

        expect(labels.corner).toBeUndefined();
      });

      it('should not fit when the tile is one px narrower than the measured label', () => {
        const labels = layout.leafLabels({ width: AGO_MIN_WIDTH - 1, height: 200 }, ZOOM_1, 'a', AGO);

        expect(labels.corner).toBeUndefined();
      });

      it('should require more width for a longer label', () => {
        // '400d ago' = 8 chars → needs 8 × 6 + 2 × 3 = 54 px, more than '33m ago' fits in
        const labels = layout.leafLabels({ width: AGO_MIN_WIDTH, height: 200 }, ZOOM_1, 'a', '400d ago');

        expect(labels.corner).toBeUndefined();
      });

      it('should sit in the bottom-right corner', () => {
        const labels = layout.leafLabels({ width: 100, height: 50 }, ZOOM_1, 'a', AGO);

        expect(labels.corner).toEqual({ text: AGO, xPx: 97, baselinePx: 47 });
      });

      it('should never let the title overlap it', () => {
        // GIVEN tiles of many heights, each with a long name AND a corner label
        const heights = [36, 40, 47, 48, 59, 60, 61, 100, 137];

        // WHEN laid out, THEN the last title baseline stays a full line above the corner baseline
        const overlapping = heights.filter((height) => {
          const { title, corner } = layout.leafLabels({ width: 100, height }, ZOOM_1, LONG_NAME, AGO);
          const last = title.at(-1);
          return !corner || !last || last.baselinePx > corner.baselinePx - LINE_HEIGHT_PX;
        });
        expect(overlapping).toEqual([]);
      });

      it('should leave the title one line fewer than without a corner label', () => {
        const tile = { width: 100, height: 60 };

        const withCorner = layout.leafLabels(tile, ZOOM_1, LONG_NAME, AGO);

        expect(withCorner.title).toHaveLength(layout.leafLabels(tile, ZOOM_1, LONG_NAME, undefined).title.length - 1);
      });
    });

    describe('tag line', () => {
      const TAGS = ['#project', '#idea'];

      it('should show the tags on the line right under a one-line name', () => {
        const labels = layout.leafLabels({ width: 200, height: 60 }, ZOOM_1, 'Short.md', undefined, TAGS);

        // top of line 2 = 3 pad + 12 → baseline 15 + 5
        expect(labels.tags).toEqual({ text: '#project #idea', xPx: 3, baselinePx: 20 });
      });

      it('should cut the tags with an ellipsis when not all fit the width', () => {
        // inner width 104 px → 17 chars: "#project #idea …" (16) fits, all 3 tags (20) don't
        const labels = layout.leafLabels({ width: 110, height: 60 }, ZOOM_1, 'Short.md', undefined, [...TAGS, '#todo']);

        expect(labels.tags?.text).toBe('#project #idea …');
      });

      it('should hide the tags when the tile has no height left under the name', () => {
        // one title line ends at 15; the 6 px tag line needs height ≥ 21
        const labels = layout.leafLabels({ width: 200, height: 20 }, ZOOM_1, 'Short.md', undefined, TAGS);

        expect(labels.tags).toBeUndefined();
      });

      it('should show the tags once the tile is exactly tall enough', () => {
        const labels = layout.leafLabels({ width: 200, height: 21 }, ZOOM_1, 'Short.md', undefined, TAGS);

        expect(labels.tags).toBeDefined();
      });

      it('should hide the tags when the tile is too narrow for any name', () => {
        const labels = layout.leafLabels({ width: 30, height: 60 }, ZOOM_1, 'Short.md', undefined, TAGS);

        expect(labels.tags).toBeUndefined();
      });

      it('should hide the tags when the wrapped name leaves less than a tag line of height', () => {
        // 4 name lines end at 51; the tag line would end at 57
        const labels = layout.leafLabels({ width: 100, height: 56 }, ZOOM_1, LONG_NAME, undefined, TAGS);

        expect(labels.tags).toBeUndefined();
      });

      it('should never change the name lines', () => {
        // GIVEN tiles of many sizes, each laid out with and without tags
        const sizes = [20, 21, 30, 36, 47, 60, 100].flatMap((height) =>
          [36, 60, 100, 200].map((width) => ({ width, height })),
        );

        // WHEN compared, THEN the title is identical in every tile
        const changed = sizes.filter((tile) => {
          const withTags = layout.leafLabels(tile, ZOOM_1, LONG_NAME, AGO, TAGS);
          const without = layout.leafLabels(tile, ZOOM_1, LONG_NAME, AGO);
          return JSON.stringify(withTags.title) !== JSON.stringify(without.title);
        });
        expect(changed).toEqual([]);
      });

      it('should never let the tags overlap the corner label', () => {
        // GIVEN tiles of many heights with a short name, tags AND a corner label
        const heights = [36, 40, 41, 42, 47, 48, 60, 100];

        // WHEN laid out, THEN the tag line ends above the corner line's top
        const overlapping = heights.filter((height) => {
          const { tags, corner } = layout.leafLabels({ width: 200, height }, ZOOM_1, 'Short.md', AGO, TAGS);
          if (!tags || !corner) return false;
          const tagBottom = tags.baselinePx - TAG_FONT_SIZE_PX + TAG_FONT_SIZE_PX * 1.2;
          const cornerTop = corner.baselinePx - LINE_HEIGHT_PX;
          return tagBottom > cornerTop;
        });
        expect(overlapping).toEqual([]);
      });

      it('should reveal the tags when zooming in', () => {
        // GIVEN a tile with no room for tags at zoom 1
        const tile = { width: 100, height: 20 };

        const labels = layout.leafLabels(tile, 2, 'Short.md', undefined, TAGS);

        expect(labels.tags?.text).toBe('#project #idea');
      });
    });

    describe('attention marker', () => {
      // GIVEN outer diameter = 38% of the shorter on-screen side, clamped to [20, 64];
      // ring stroke = 12% of the diameter; min tile side 20 + 2 × 3 pad = 26.
      const WITH_MARKER: AttentionMarks = { outer: true, inner: false, square: false };
      const INNER_ONLY: AttentionMarks = { outer: false, inner: true, square: false };
      const BOTH: AttentionMarks = { outer: true, inner: true, square: false };
      const SQUARE_ONLY: AttentionMarks = { outer: false, inner: false, square: true };
      const SQUARE_AND_OUTER: AttentionMarks = { outer: true, inner: false, square: true };
      // 14 chars × 6 = 84 px: fits one line of width 90 − 6.
      const NAME_84PX = 'abcdefghijklmn';

      function outerRadius(labels: TileLabels): number | undefined {
        const ring = labels.marker?.outer;
        return ring ? ring.rPx + ring.haloStrokePx / 2 : undefined;
      }

      function innerRadius(labels: TileLabels): number | undefined {
        const ring = labels.marker?.inner;
        return ring ? ring.rPx + ring.haloStrokePx / 2 : undefined;
      }

      it('should not place a marker when not asked for', () => {
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], undefined);

        expect(labels.marker).toBeUndefined();
      });

      it('should center the marker on the tile', () => {
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect([labels.marker?.outer?.cxPx, labels.marker?.outer?.cyPx]).toEqual([50, 30]);
      });

      it('should size the marker from the shorter tile side', () => {
        // 60 × 0.38 = 22.8 diameter → outer radius 11.4
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(outerRadius(labels)).toBeCloseTo(11.4);
      });

      it('should keep the minimum diameter on a small tile', () => {
        // 30 × 0.38 = 11.4 < 20 → diameter 20
        const labels = layout.leafLabels({ width: 100, height: 30 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(outerRadius(labels)).toBeCloseTo(10);
      });

      it('should cap the diameter on a huge tile', () => {
        // 400 × 0.38 = 152 > 64 → diameter 64
        const labels = layout.leafLabels({ width: 400, height: 400 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(outerRadius(labels)).toBeCloseTo(32);
      });

      it('should scale the ring stroke with the diameter', () => {
        // diameter 64 × 0.12
        const labels = layout.leafLabels({ width: 400, height: 400 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(labels.marker?.outer?.ringStrokePx).toBeCloseTo(7.68);
      });

      it('should show the marker on a tile exactly at the minimum size', () => {
        const labels = layout.leafLabels({ width: 26, height: 26 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(labels.marker).toBeDefined();
      });

      it('should hide the marker on a tile too narrow for it', () => {
        const labels = layout.leafLabels({ width: 25, height: 60 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(labels.marker).toBeUndefined();
      });

      it('should hide the marker on a tile too short for it', () => {
        const labels = layout.leafLabels({ width: 100, height: 25 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(labels.marker).toBeUndefined();
      });

      it('should place the marker from the ON-SCREEN size when zoomed', () => {
        // 50 × 30 at zoom 2 = 100 × 60 on screen
        const zoomed = layout.leafLabels({ width: 50, height: 30 }, 2, 'a.md', undefined, [], WITH_MARKER);
        const unzoomed = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(zoomed.marker).toEqual(unzoomed.marker);
      });

      it('should give the title its full width next to a marker', () => {
        const labels = layout.leafLabels({ width: 90, height: 30 }, ZOOM_1, NAME_84PX, undefined, [], WITH_MARKER);

        // Precondition: the marker IS shown, else this would pass without testing anything.
        expect(labels.marker).toBeDefined();
        expect(titleTexts(labels)).toEqual([NAME_84PX]);
      });

      it('should place no marker on a collapsed folder tile without marks', () => {
        const labels = layout.collapsedFolderLabels({ width: 100, height: 60 }, ZOOM_1, 'dir', '12');

        expect(labels.marker).toBeUndefined();
      });

      it('should place a collapsed folder tile\'s marker exactly like a file tile\'s', () => {
        const tile = { width: 100, height: 60 };

        const folderLabels = layout.collapsedFolderLabels(tile, ZOOM_1, 'dir', '12', SQUARE_AND_OUTER);

        expect(folderLabels.marker).toEqual(layout.leafLabels(tile, ZOOM_1, 'a.md', undefined, [], SQUARE_AND_OUTER).marker);
      });

      it('should center the outer ring on a collapsed folder tile', () => {
        const labels = layout.collapsedFolderLabels({ width: 100, height: 60 }, ZOOM_1, 'dir', '12', WITH_MARKER);

        expect([labels.marker?.outer?.cxPx, labels.marker?.outer?.cyPx]).toEqual([50, 30]);
      });

      it('should hide the marker on a collapsed folder tile too small for it', () => {
        const labels = layout.collapsedFolderLabels({ width: 100, height: 25 }, ZOOM_1, 'dir', '12', WITH_MARKER);

        expect(labels.marker).toBeUndefined();
      });

      it('should keep the collapsed folder name and count next to its marker', () => {
        const labels = layout.collapsedFolderLabels({ width: 200, height: 100 }, ZOOM_1, 'notes', '12 files', WITH_MARKER);

        // Precondition: the marker IS shown, else this would pass without testing anything.
        expect(labels.marker).toBeDefined();
        expect([titleTexts(labels), labels.corner?.text]).toEqual([['notes'], '12 files']);
      });

      it('should place only the inner ring for an inner-only match', () => {
        const labels = layout.leafLabels({ width: 100, height: 100 }, ZOOM_1, 'a.md', undefined, [], INNER_ONLY);

        // Inner presence checked too, else a missing marker would pass vacuously.
        expect([labels.marker?.outer, labels.marker?.inner !== undefined]).toEqual([undefined, true]);
      });

      it('should center the inner ring on the tile', () => {
        const labels = layout.leafLabels({ width: 100, height: 80 }, ZOOM_1, 'a.md', undefined, [], INNER_ONLY);

        expect([labels.marker?.inner?.cxPx, labels.marker?.inner?.cyPx]).toEqual([50, 40]);
      });

      it('should size the inner ring at half the outer diameter', () => {
        // 400 → outer diameter 64 → inner 32 → outer radius 16
        const labels = layout.leafLabels({ width: 400, height: 400 }, ZOOM_1, 'a.md', undefined, [], BOTH);

        expect(innerRadius(labels)).toBeCloseTo(16);
      });

      it('should fit the inner ring inside the outer ring\'s halo hole', () => {
        const labels = layout.leafLabels({ width: 400, height: 400 }, ZOOM_1, 'a.md', undefined, [], BOTH);
        const outer = labels.marker?.outer;
        const holeRadius = outer ? outer.rPx - outer.haloStrokePx / 2 : 0;

        expect(innerRadius(labels)).toBeLessThan(holeRadius);
      });

      it('should size an inner-only ring like the outer ring would be', () => {
        // GIVEN the same tile with an outer-only and an inner-only match
        const alone = layout.leafLabels({ width: 100, height: 80 }, ZOOM_1, 'a.md', undefined, [], INNER_ONLY);
        const outerOnly = layout.leafLabels({ width: 100, height: 80 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        // THEN the lone inner ring takes the outer ring's spot and size
        expect(alone.marker?.inner).toEqual(outerOnly.marker?.outer);
      });

      it('should show the inner ring just above its minimum size', () => {
        // shorter side 64 → outer 24.32, inner 12.16 ≥ 12
        const labels = layout.leafLabels({ width: 100, height: 64 }, ZOOM_1, 'a.md', undefined, [], BOTH);

        expect(labels.marker?.inner).toBeDefined();
      });

      it('should hide the inner ring when it would be too small, keeping the outer ring', () => {
        // shorter side 60 → outer 22.8, inner 11.4 < 12
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], BOTH);

        expect([labels.marker?.outer !== undefined, labels.marker?.inner]).toEqual([true, undefined]);
      });

      it('should keep an inner-only ring on a mid-size tile', () => {
        // GIVEN a tile where the nested inner ring would be too small (outer 22.8)
        const labels = layout.leafLabels({ width: 100, height: 60 }, ZOOM_1, 'a.md', undefined, [], INNER_ONLY);

        // THEN the lone inner ring still shows
        expect(labels.marker?.inner).toBeDefined();
      });

      it('should place no marker for an inner-only match on a tile below the marker minimum', () => {
        const labels = layout.leafLabels({ width: 100, height: 20 }, ZOOM_1, 'a.md', undefined, [], INNER_ONLY);

        expect(labels.marker).toBeUndefined();
      });

      /** The square's outer extent (outline incl. its halo): [left, top, right, bottom]. */
      function squareBounds(labels: TileLabels): number[] | undefined {
        const sq = labels.marker?.square;
        if (!sq) return undefined;
        const half = sq.haloStrokePx / 2;
        return [sq.xPx - half, sq.yPx - half, sq.xPx + sq.sidePx + half, sq.yPx + sq.sidePx + half];
      }

      it('should not place a square when the marks do not ask for it', () => {
        const labels = layout.leafLabels({ width: 100, height: 80 }, ZOOM_1, 'a.md', undefined, [], BOTH);

        expect(labels.marker?.square).toBeUndefined();
      });

      it('should place a lone square centered with the outer ring diameter as its side', () => {
        // shorter side 100 → diameter 38 → square spans [81, 31]..[119, 69] on a 200×100 tile
        const labels = layout.leafLabels({ width: 200, height: 100 }, ZOOM_1, 'a.md', undefined, [], SQUARE_ONLY);

        expect(squareBounds(labels)?.map(v => Number(v.toFixed(6)))).toEqual([81, 31, 119, 69]);
      });

      it('should size the square exactly to the outer ring it sits behind', () => {
        const labels = layout.leafLabels({ width: 200, height: 100 }, ZOOM_1, 'a.md', undefined, [], SQUARE_AND_OUTER);
        const bounds = squareBounds(labels);

        expect(bounds && (bounds[2]! - bounds[0]!) / 2).toBeCloseTo(outerRadius(labels)!);
      });

      it('should not move the outer ring when a square is added', () => {
        const withSquare = layout.leafLabels({ width: 200, height: 100 }, ZOOM_1, 'a.md', undefined, [], SQUARE_AND_OUTER);
        const ringOnly = layout.leafLabels({ width: 200, height: 100 }, ZOOM_1, 'a.md', undefined, [], WITH_MARKER);

        expect(withSquare.marker?.outer).toEqual(ringOnly.marker?.outer);
      });

      it('should clamp the square to the maximum marker size on a huge tile', () => {
        const labels = layout.leafLabels({ width: 1000, height: 1000 }, ZOOM_1, 'a.md', undefined, [], SQUARE_ONLY);
        const bounds = squareBounds(labels);

        expect(bounds && bounds[2]! - bounds[0]!).toBeCloseTo(64);
      });

      it('should show the square on a tile exactly at the minimum marker size', () => {
        const labels = layout.leafLabels({ width: 100, height: 26 }, ZOOM_1, 'a.md', undefined, [], SQUARE_ONLY);

        expect(labels.marker?.square).toBeDefined();
      });

      it('should hide the square on a tile below the minimum marker size', () => {
        const labels = layout.leafLabels({ width: 100, height: 25 }, ZOOM_1, 'a.md', undefined, [], SQUARE_ONLY);

        expect(labels.marker).toBeUndefined();
      });

      it('should round the square\'s corners only slightly', () => {
        const labels = layout.leafLabels({ width: 200, height: 100 }, ZOOM_1, 'a.md', undefined, [], SQUARE_ONLY);
        const sq = labels.marker?.square;

        expect(sq && sq.cornerRadiusPx / sq.sidePx).toBeLessThan(0.15);
      });
    });

    describe('zoom', () => {
      // GIVEN a tile too small for any label at zoom 1
      const tinyTile = { width: 20, height: 10 };

      it('should show no name at zoom 1 on a tiny tile', () => {
        expect(layout.leafLabels(tinyTile, ZOOM_1, 'alpha', undefined).title).toEqual([]);
      });

      it('should show the name once zoomed in enough', () => {
        const zoomed = layout.leafLabels(tinyTile, 4, 'alpha', undefined);

        expect(titleTexts(zoomed)).toEqual(['alpha']);
      });

      it('should fit the name to the ON-SCREEN width', () => {
        // 50 layout px × 3 = 150 on-screen px → the whole name fits on one line
        const labels = layout.leafLabels({ width: 50, height: 20 }, 3, 'alpha beta gamma', undefined);

        expect(titleTexts(labels)).toEqual(['alpha beta gamma']);
      });

      it('should truncate the same name at zoom 1', () => {
        const labels = layout.leafLabels({ width: 50, height: 20 }, ZOOM_1, 'alpha beta gamma', undefined);

        expect(titleTexts(labels)).toEqual(['alpha…']);
      });

      it('should keep label positions in constant on-screen px at any zoom', () => {
        const tile = { width: 100, height: 50 };

        const zoomed = layout.leafLabels(tile, 4, 'alpha', undefined).title[0];

        expect(zoomed).toEqual(layout.leafLabels(tile, ZOOM_1, 'alpha', undefined).title[0]);
      });

      it('should place the corner label at the on-screen corner', () => {
        const labels = layout.leafLabels({ width: 25, height: 20 }, 4, 'a', AGO);

        expect(labels.corner).toEqual({ text: AGO, xPx: 97, baselinePx: 77 });
      });
    });
  });

  describe('collapsedFolderLabels', () => {
    it('should truncate the name to a single line even on a tall tile', () => {
      const labels = layout.collapsedFolderLabels({ width: 60, height: 200 }, ZOOM_1, LONG_NAME, '12 files');

      expect(titleTexts(labels)).toEqual(['alpha be…']);
    });

    it('should show no tag line', () => {
      const labels = layout.collapsedFolderLabels({ width: 200, height: 100 }, ZOOM_1, 'notes', '12 files');

      expect(labels.tags).toBeUndefined();
    });

    it('should show the file count in the corner', () => {
      const labels = layout.collapsedFolderLabels({ width: 100, height: 100 }, ZOOM_1, 'notes', '12 files');

      expect(labels.corner?.text).toBe('12 files');
    });
  });

  describe('folderLabel', () => {
    it('should show a name that fits in full', () => {
      const label = layout.folderLabel({ width: 200, height: 100 }, ZOOM_1, 'NOTES', 2);

      expect(label?.text).toBe('NOTES');
    });

    it('should truncate a long name to one line with an ellipsis', () => {
      // (60 − 2 × 5 px inset) = 50 px → 7 chars + "…"
      const label = layout.folderLabel({ width: 60, height: 100 }, ZOOM_1, LONG_NAME, 2);

      expect(label?.text).toBe('alpha b…');
    });

    it('should hide the label on a rect exactly at the minimum height', () => {
      expect(layout.folderLabel({ width: 200, height: 14 }, ZOOM_1, 'NOTES', 2)).toBeUndefined();
    });

    it('should show the label once zoomed in enough', () => {
      const label = layout.folderLabel({ width: 200, height: 14 }, 2, 'NOTES', 2);

      expect(label?.text).toBe('NOTES');
    });

    it('should use the top-level baseline for a depth-1 folder', () => {
      const label = layout.folderLabel({ width: 200, height: 100 }, ZOOM_1, 'NOTES', 1);

      expect(label?.baselinePx).toBe(14);
    });

    it('should use the nested baseline below the top level', () => {
      const label = layout.folderLabel({ width: 200, height: 100 }, ZOOM_1, 'NOTES', 2);

      expect(label?.baselinePx).toBe(12);
    });
  });
});
