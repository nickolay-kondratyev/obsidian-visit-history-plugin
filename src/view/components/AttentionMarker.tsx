import type { AttentionMarkerSpots, MarkerSpot } from '../../viewModel/label/TileLabelLayout';
import type { AttentionMarkerColors } from '../../viewModel/AttentionMarkerRule';

interface AttentionMarkerProps {
  spots: AttentionMarkerSpots;
  colors: AttentionMarkerColors;
  zoomScale: number;
}

/**
 * Attention rings on a file tile whose note carries an attention tag: an outer
 * donut and/or a smaller inner one in its hole (same center). Drawn in
 * ON-SCREEN px inside a `scale(1 / zoom)` group (like tile labels); sizes
 * follow the tile's on-screen size (TileLabelLayout). Each ring has a
 * contrasting halo under it so it reads over any tile fill on light and dark
 * themes. Ring colors are settings (per-node inline stroke); the halo color
 * lives in styles.css.
 */
export function AttentionMarker({ spots, colors, zoomScale }: AttentionMarkerProps) {
  return (
    <g transform={`scale(${1 / zoomScale})`} className="leaf-node__attention-marker" data-attention-marker="">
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
