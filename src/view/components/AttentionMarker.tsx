import type { MarkerSpot } from '../../viewModel/label/TileLabelLayout';

interface AttentionMarkerProps {
  spot: MarkerSpot;
  zoomScale: number;
}

/**
 * Orange donut on a file tile whose note carries an attention tag. Drawn in
 * ON-SCREEN px inside a `scale(1 / zoom)` group (like tile labels); its size
 * follows the tile's on-screen size (TileLabelLayout). Two rings: a contrasting halo under the
 * orange ring keeps it readable over any tile fill (incl. orange heat colors)
 * on light and dark themes — colors live in styles.css; stroke widths scale with
 * the marker, so they come from `spot`.
 */
export function AttentionMarker({ spot, zoomScale }: AttentionMarkerProps) {
  return (
    <g transform={`scale(${1 / zoomScale})`} className="leaf-node__attention-marker" data-attention-marker="">
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.haloStrokePx} className="leaf-node__attention-marker-halo" />
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.ringStrokePx} className="leaf-node__attention-marker-ring" />
    </g>
  );
}
