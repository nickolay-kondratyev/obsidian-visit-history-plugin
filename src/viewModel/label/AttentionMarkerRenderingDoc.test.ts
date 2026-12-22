import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AttentionMarkerLayout, type MarkSpot } from './AttentionMarkerLayout';
import type { AttentionMarkerShape } from '../AttentionMarkerSetting';

/** Published to other plugin authors, so its numbers must not drift from the layout code. */
const DOC_URL = new URL('../../../docs/attention-marker-rendering.md', import.meta.url);

/** The doc's worked examples: square tile side + marks, outermost first. */
const EXAMPLES: readonly { readonly tilePx: number; readonly shapes: readonly AttentionMarkerShape[] }[] = [
  { tilePx: 100, shapes: ['circle'] },
  { tilePx: 100, shapes: ['square'] },
  { tilePx: 100, shapes: ['circle', 'square'] },
  { tilePx: 200, shapes: ['square', 'circle', 'circle'] },
  { tilePx: 100, shapes: ['circle', 'circle', 'circle', 'circle', 'circle'] },
  { tilePx: 40, shapes: ['square', 'circle', 'circle'] },
];

const px = (value: number): string => value.toFixed(1);

/** One table row per drawn mark. */
function row(tilePx: number, shapes: readonly AttentionMarkerShape[], spot: MarkSpot): string {
  const [drawn, pathSize, coloredStroke] = spot.shape === 'circle'
    ? ['ring', 2 * spot.rPx, px(spot.ringStrokePx)]
    : spot.frameStrokePx === undefined
      ? ['filled square', spot.sidePx, '—']
      : ['frame', spot.sidePx, px(spot.frameStrokePx)];
  const cells = [`${tilePx}`, shapes.join(' ⊃ '), drawn, px(pathSize + spot.haloStrokePx), coloredStroke, px(spot.haloStrokePx)];
  return `| ${cells.join(' | ')} |`;
}

describe('docs/attention-marker-rendering.md', () => {
  it('should list the worked examples exactly as AttentionMarkerLayout places them', () => {
    // GIVEN the real layout of every example
    const expected = EXAMPLES.flatMap(({ tilePx, shapes }) => {
      const marks = shapes.map(shape => ({ shape, color: '#000000' }));
      return (AttentionMarkerLayout.place(tilePx, tilePx, marks) ?? []).map(spot => row(tilePx, shapes, spot));
    });
    // WHEN reading the doc's example rows (the only ones starting with a tile size)
    const documented = readFileSync(DOC_URL, 'utf8').split('\n').filter(line => /^\| \d+ \|/.test(line));
    // THEN they are the same
    expect(documented).toEqual(expected);
  });
});
