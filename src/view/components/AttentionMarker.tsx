import type { MarkerSpot } from '../../viewModel/label/TileLabelLayout';

interface AttentionMarkerProps {
  spot: MarkerSpot;
  zoomScale: number;
}

/**
 * Orange donut on a file tile whose note carries an attention tag. Drawn in
 * ON-SCREEN px inside a `scale(1 / zoom)` group (like tile labels), so it keeps
 * a constant size at every zoom level. Two rings: a contrasting halo under the
 * orange ring keeps it readable over any tile fill (incl. orange heat colors)
 * on light and dark themes — colors + stroke widths live in styles.css.
 */
export function AttentionMarker({ spot, zoomScale }: AttentionMarkerProps) {
  return (
    <g transform={`scale(${1 / zoomScale})`} className="leaf-node__attention-marker" data-attention-marker="">
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} className="leaf-node__attention-marker-halo" />
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} className="leaf-node__attention-marker-ring" />
    </g>
  );
}
