import type { AttentionMarkerSpots, RingSpot, SquareSpot } from '../../viewModel/label/AttentionMarkerLayout';

interface AttentionMarkerProps {
  spots: AttentionMarkerSpots;
  zoomScale: number;
}

/**
 * Attention marks on a file tile whose note carries configured marker tags (or
 * a collapsed folder tile — the union of its files' marks): concentric rings
 * and squares, outermost first, each in the previous one's hole (placement:
 * AttentionMarkerLayout). Drawn in ON-SCREEN px inside a `scale(1 / zoom)`
 * group (like tile labels). Each mark has a contrasting halo so it reads over
 * any tile fill on light and dark themes. Mark colors are settings (per-node
 * inline stroke/fill); the halo color lives in styles.css.
 *
 * Test hooks: `data-attention-shape`, `data-attention-depth` (0 = outermost),
 * `data-attention-square-hole` on a square drawn as a frame.
 */
export function AttentionMarker({ spots, zoomScale }: AttentionMarkerProps) {
  return (
    <g transform={`scale(${1 / zoomScale})`} className="leaf-node__attention-marker" data-attention-marker="">
      {spots.map(spot => spot.shape === 'circle'
        ? <AttentionRing key={spot.depth} spot={spot} />
        : <AttentionSquare key={spot.depth} spot={spot} />)}
    </g>
  );
}

/** One halo + colored ring pair (private to AttentionMarker). */
function AttentionRing({ spot }: { spot: RingSpot }) {
  return (
    <g data-attention-shape="circle" data-attention-depth={spot.depth}>
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.haloStrokePx} className="leaf-node__attention-marker-halo" />
      <circle cx={spot.cxPx} cy={spot.cyPx} r={spot.rPx} strokeWidth={spot.ringStrokePx} stroke={spot.color} className="leaf-node__attention-marker-ring" />
    </g>
  );
}

/** A filled square with a halo outline, or a frame (halo stroke under a colored stroke) around a hole (private to AttentionMarker). */
function AttentionSquare({ spot }: { spot: SquareSpot }) {
  const rect = { x: spot.xPx, y: spot.yPx, width: spot.sidePx, height: spot.sidePx, rx: spot.cornerRadiusPx };
  if (spot.frameStrokePx === undefined) {
    return (
      <g data-attention-shape="square" data-attention-depth={spot.depth}>
        <rect {...rect} strokeWidth={spot.haloStrokePx} fill={spot.color} className="leaf-node__attention-marker-square" />
      </g>
    );
  }
  return (
    <g data-attention-shape="square" data-attention-depth={spot.depth} data-attention-square-hole="">
      <rect {...rect} strokeWidth={spot.haloStrokePx} className="leaf-node__attention-marker-halo" />
      <rect {...rect} strokeWidth={spot.frameStrokePx} stroke={spot.color} className="leaf-node__attention-marker-ring" />
    </g>
  );
}
