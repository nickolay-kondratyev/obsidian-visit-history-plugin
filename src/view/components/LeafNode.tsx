import { useMemo, type MouseEvent, type PointerEvent } from 'react';
import type { HierarchyRectangularNode } from 'd3-hierarchy';
import { leafFieldAgo, leafFill, leafOpacity } from '../utils';
import { TileLabelText } from './TileLabelText';
import { AttentionMarker } from './AttentionMarker';
import type { TileLabelLayout } from '../../viewModel/label/TileLabelLayout';
import type { ColorMode, GradientKey, HeatField } from '../constants';
import type { VaultNode } from '../../core/data/VaultNode';
import type { AttentionMarkerColors, AttentionMarks } from '../../viewModel/AttentionMarkerRule';
import type { FileOpenTrigger } from '../../viewModel/FileOpener';

/** `MouseEvent.button` of the middle (wheel) button — opens in a new tab, like a link. */
const MIDDLE_MOUSE_BUTTON = 1;

interface LeafNodeProps {
  d: HierarchyRectangularNode<VaultNode>;
  hovered: boolean;
  /** Selected by a touch tap (its details card is open). */
  selected: boolean;
  /** The note's attention marks (outer/inner donut and/or square behind them, centered on the tile); `undefined` = none. */
  attentionMarks: AttentionMarks | undefined;
  attentionMarkerColors: AttentionMarkerColors;
  colorMode: ColorMode;
  gradKey: GradientKey;
  field: HeatField;
  hotMs: number;
  coldMs: number;
  /** Pointer (not mouse) events: touch taps must not trigger the hover path via compat mouse events. */
  onPointerMove: (e: PointerEvent) => void;
  onPointerLeave: () => void;
  /** Current zoom scale — labels fit the tile's ON-SCREEN size. */
  zoomScale: number;
  /** `undefined` until the label fonts are measured (first layout pass). */
  labelLayout: TileLabelLayout | undefined;
  /**
   * Pre-wired by TreemapViz to apply the tap rules (open / select) for this
   * file. Gets the click (or middle-click) — it picks where the file opens.
   */
  onClick?: (trigger: FileOpenTrigger) => void;
}

function leafBgClassName(hovered: boolean, selected: boolean): string | undefined {
  const classes = [hovered && 'leaf-node__bg--hovered', selected && 'leaf-node__bg--selected'].filter(Boolean);
  return classes.length > 0 ? classes.join(' ') : undefined;
}

/**
 * Pure SVG leaf rect — color-coded by type or heatmap.
 * Hover state owned by parent (TreemapViz).
 * No internal state.
 */
export function LeafNode({
  d,
  hovered,
  selected,
  attentionMarks,
  attentionMarkerColors,
  colorMode,
  gradKey,
  field,
  hotMs,
  coldMs,
  onPointerMove,
  onPointerLeave,
  zoomScale,
  labelLayout,
  onClick,
}: LeafNodeProps) {
  const lw = Math.max(0, d.x1 - d.x0);
  const lh = Math.max(0, d.y1 - d.y0);
  const fill = leafFill(d, hovered, colorMode, gradKey, field, hotMs, coldMs);
  const opacity = hovered ? 1 : leafOpacity(d, colorMode, field);
  // Follows the active heat field even in type color mode — the field setting
  // stays meaningful there; the tooltip still shows all three stamps.
  const fieldAgo = leafFieldAgo(d.data, field, Date.now());
  const name = d.data.name;
  const tags = d.data.tags;
  // Memoized so pan frames and hover re-renders skip re-fitting; only a zoom
  // change (new on-screen size) re-fits.
  const labels = useMemo(
    () => labelLayout?.leafLabels({ width: lw, height: lh }, zoomScale, name, fieldAgo, tags, attentionMarks),
    [labelLayout, lw, lh, zoomScale, name, fieldAgo, tags, attentionMarks],
  );

  return (
    <svg
      x={d.x0}
      y={d.y0}
      width={lw}
      height={lh}
      overflow="hidden"
      // Identifies the file's tile for e2e specs (labels can be truncated or hidden).
      data-path={d.data.path}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={onClick ? (e: MouseEvent) => {
        // Handled here — the canvas-level click means "empty space".
        e.stopPropagation();
        onClick(e.nativeEvent);
      } : undefined}
      // A middle click fires `auxclick`, never `click`.
      onAuxClick={onClick ? (e: MouseEvent) => {
        if (e.button !== MIDDLE_MOUSE_BUTTON) return;
        e.stopPropagation();
        onClick(e.nativeEvent);
      } : undefined}
      style={{ cursor: 'pointer' }}
    >
      {/* Hover stroke + label styling live in styles.css (theme-aware);
          fill/opacity stay inline — computed per node from data. */}
      <rect
        width={lw}
        height={lh}
        rx={2}
        fill={fill}
        fillOpacity={opacity}
        className={leafBgClassName(hovered, selected)}
      />
      {/* Marker before labels: text paints over the marks where they overlap on small tiles. */}
      {labels?.marker && <AttentionMarker spots={labels.marker} colors={attentionMarkerColors} zoomScale={zoomScale} />}
      {labels && (
        <TileLabelText labels={labels} zoomScale={zoomScale} cornerClassName="leaf-node__field-ago" />
      )}
    </svg>
  );
}
