import type { AttentionMarkerSpots, MarkerSpot, SquareSpot } from '../../viewModel/label/TileLabelLayout';
import type { AttentionMarkerColors } from '../../viewModel/AttentionMarkerRule';

interface AttentionMarkerProps {
  spots: AttentionMarkerSpots;
  colors: AttentionMarkerColors;
  zoomScale: number;
}

/**
 * Attention marks on a file tile whose note carries an attention tag (or a
 * collapsed folder tile holding such a note — the union of its files' marks): a filled
 * square, an outer donut over it, and/or a smaller inner donut in the outer
 * one's hole (same center). Drawn in ON-SCREEN px inside a `scale(1 / zoom)`
 * group (like tile labels); sizes follow the tile's on-screen size
 * (TileLabelLayout). DOM order is paint order: square first, so the rings
 * paint over it. Each mark has a contrasting halo so it reads over any tile
 * fill on light and dark themes. Mark colors are settings (per-node inline
 * stroke/fill); the halo color lives in styles.css.
 */
export function AttentionMarker({ spots, colors, zoomScale }: AttentionMarkerProps) {
  return (
    <g transform={`scale(${1 / zoomScale})`} className="leaf-node__attention-marker" data-attention-marker="">
      {spots.square && <AttentionSquare spot={spots.square} color={colors.square} />}
      {spots.outer && <AttentionRing spot={spots.outer} color={colors.outer} ringName="outer" />}
      {spots.inner && <AttentionRing spot={spots.inner} color={colors.inner} ringName="inner" />}
    </g>
  );
}

/** One halo + colored ring pair (private to AttentionMarker). */
function AttentionRing({ spot, color, ringName }: { spot: MarkerSpot; color: string; ringName: 'outer' | 'inner' }) {
  return (
    <g data-attention-ring={ringName}>
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.haloStrokePx} className="leaf-node__attention-marker-halo" />
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.ringStrokePx} stroke={color} className="leaf-node__attention-marker-ring" />
    </g>
  );
}

/** The filled square with a halo outline (private to AttentionMarker). */
function AttentionSquare({ spot, color }: { spot: SquareSpot; color: string }) {
  return (
    <rect
      data-attention-square=""
      x={spot.xPx}
      y={spot.yPx}
      width={spot.sidePx}
      height={spot.sidePx}
      rx={spot.cornerRadiusPx}
      strokeWidth={spot.haloStrokePx}
      fill={color}
      className="leaf-node__attention-marker-square"
    />
  );
}
