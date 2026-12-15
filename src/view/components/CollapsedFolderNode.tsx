import { useMemo, type MouseEvent } from 'react';
import type { HierarchyRectangularNode } from 'd3-hierarchy';
import { fmtFileCount, leafFill, leafOpacity } from '../utils';
import { TileLabelText } from './TileLabelText';
import { AttentionMarker } from './AttentionMarker';
import type { TileLabelLayout } from '../../viewModel/label/TileLabelLayout';
import type { ColorMode, GradientKey, HeatField } from '../constants';
import type { VaultNode } from '../../core/data/VaultNode';
import type { CollapsedFolder } from '../../viewModel/partitionTreemapNodes';
import type { AttentionMarkerRule } from '../../viewModel/AttentionMarkerRule';

interface CollapsedFolderNodeProps {
  folder: CollapsedFolder;
  /** Marks the tile with the union of its laid-out files' attention marks. */
  attentionMarkerRule: AttentionMarkerRule;
  colorMode: ColorMode;
  gradKey: GradientKey;
  field: HeatField;
  hotMs: number;
  coldMs: number;
  /** Current zoom scale — labels fit the tile's ON-SCREEN size. */
  zoomScale: number;
  /** `undefined` until the label fonts are measured (first layout pass). */
  labelLayout: TileLabelLayout | undefined;
  /** Same drill-in handler as FolderNode (receives the folder's hierarchy node). */
  onClick: (d: HierarchyRectangularNode<VaultNode>) => void;
}

/**
 * A folder too dense to render file-by-file (see partitionTreemapNodes):
 * ONE tile colored like its most recent file, titled with the folder name and
 * its file count. Dashed border (styles.css) marks it as a folder, not a file;
 * clicking drills in like FolderNode. Hover feedback is CSS-only. Carries the
 * attention marks of ANY file inside (union), so a tagged note stays visible
 * without drilling in.
 */
export function CollapsedFolderNode({
  folder,
  attentionMarkerRule,
  colorMode,
  gradKey,
  field,
  hotMs,
  coldMs,
  zoomScale,
  labelLayout,
  onClick,
}: CollapsedFolderNodeProps) {
  const { node: d, fileCount, representative } = folder;
  const w = Math.max(0, d.x1 - d.x0);
  const h = Math.max(0, d.y1 - d.y0);
  const fill = leafFill(representative, false, colorMode, gradKey, field, hotMs, coldMs);
  const opacity = leafOpacity(representative, colorMode, field);
  const countLabel = fmtFileCount(fileCount);
  const title = d.data.name.toUpperCase();
  // Memoized: the walk is O(files inside); pan/hover re-renders must skip it.
  // leaves() = laid-out files only (after prune/filter/hiding); a file-less
  // folder leaf has no tags, so it never matches.
  const attentionMarks = useMemo(
    () => attentionMarkerRule.marksForAny(d.leaves().map(leaf => leaf.data.tags)),
    [attentionMarkerRule, d],
  );
  const labels = useMemo(
    () => labelLayout?.collapsedFolderLabels({ width: w, height: h }, zoomScale, title, countLabel, attentionMarks),
    [labelLayout, w, h, zoomScale, title, countLabel, attentionMarks],
  );

  return (
    <svg
      x={d.x0}
      y={d.y0}
      width={w}
      height={h}
      overflow="hidden"
      className="collapsed-folder-node"
      // Identifies the grouped tile for e2e specs (labels can be truncated or hidden).
      data-folder-name={d.data.name}
      style={{ cursor: 'pointer' }}
      onClick={(e: MouseEvent) => {
        // Handled here — the canvas-level click means "empty space".
        e.stopPropagation();
        onClick(d);
      }}
    >
      <title>{`${d.data.name} — ${countLabel}, click to drill in`}</title>
      <rect
        width={w}
        height={h}
        rx={2}
        fill={fill}
        fillOpacity={opacity}
        className="collapsed-folder-node__bg"
      />
      {/* Marker before labels: name + count paint over the marks where they overlap. */}
      {labels?.marker && <AttentionMarker spots={labels.marker} colors={attentionMarkerRule.colors} zoomScale={zoomScale} />}
      {labels && (
        <TileLabelText labels={labels} zoomScale={zoomScale} cornerClassName="collapsed-folder-node__count" />
      )}
    </svg>
  );
}
