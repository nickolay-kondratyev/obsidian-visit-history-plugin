import type { CharWidthMeasurer } from './CharWidthMeasurer';
import { LabelLineFitter } from './LabelLineFitter';
import { TagLineFitter } from './TagLineFitter';
import type { AttentionMarks } from '../AttentionMarkerRule';

/** A label font as actually rendered: its measured char widths + CSS font size. */
export interface LabelFont {
  readonly measurer: CharWidthMeasurer;
  readonly fontSizePx: number;
}

/** The treemap label fonts (`styles.css` classes in parentheses). */
export interface LabelFonts {
  /** File + collapsed-folder tiles, incl. corner labels (`.leaf-node__label`). */
  readonly tile: LabelFont;
  /** Tag line under a file tile's name (`.leaf-node__tags`). */
  readonly tileTags: LabelFont;
  /** Folder header below the top level (`.folder-node__label`). */
  readonly folder: LabelFont;
  /** Top-level folder header (`.folder-node__label--top`). */
  readonly topFolder: LabelFont;
}

/** A tile's rect size in LAYOUT units (the unzoomed treemap). */
export interface TileSize {
  readonly width: number;
  readonly height: number;
}

/**
 * One text line in ON-SCREEN px relative to the tile's top-left corner — the
 * renderer draws labels inside a `scale(1 / zoom)` group, so text keeps a
 * constant on-screen size at every zoom level.
 */
export interface LabelLine {
  readonly text: string;
  readonly xPx: number;
  readonly baselinePx: number;
}

/**
 * One attention ring (donut) in ON-SCREEN px relative to the tile's top-left
 * corner. Drawn as a halo ring under the colored ring, both on the same
 * centerline; the outer extent is `rPx + haloStrokePx / 2`.
 */
export interface MarkerSpot {
  readonly cxPx: number;
  readonly cyPx: number;
  /** Ring centerline radius. */
  readonly rPx: number;
  /** Colored ring stroke width; scales with the marker size. */
  readonly ringStrokePx: number;
  /** Contrast halo stroke width (wider than the ring, drawn under it). */
  readonly haloStrokePx: number;
}

/**
 * The filled square attention mark in ON-SCREEN px relative to the tile's
 * top-left corner; its outer extent (incl. the halo outline) is `sidePx`.
 */
export interface SquareSpot {
  /** Top-left corner of the square's outline path (inset by half the halo). */
  readonly xPx: number;
  readonly yPx: number;
  /** Side of the outline path; the outline's outer edge spans `sidePx + haloStrokePx`. */
  readonly sidePx: number;
  readonly cornerRadiusPx: number;
  /** Contrast outline stroke width, so the fill reads over a same-hue tile. */
  readonly haloStrokePx: number;
}

/**
 * The attention marker at the tile center: up to two concentric rings over a
 * square. The inner ring sits inside the outer ring's hole; drawn ALONE
 * (inner-only match) it takes the outer ring's size, so a tagged note never
 * loses its marker on a mid-size tile. The square's side equals the outer
 * ring's diameter (with or without rings), so a ring touches its sides and its
 * corners show. At least one mark is defined.
 */
export interface AttentionMarkerSpots {
  readonly outer: MarkerSpot | undefined;
  readonly inner: MarkerSpot | undefined;
  readonly square: SquareSpot | undefined;
}

export interface TileLabels {
  /** Title lines, left-aligned from the top; empty when no name fits. */
  readonly title: readonly LabelLine[];
  /** Bottom-right corner label (right edge at `xPx`), when it fits. */
  readonly corner: LabelLine | undefined;
  /** File tiles only: one tag line right under the title, when it fits. */
  readonly tags: LabelLine | undefined;
  /** File + collapsed-folder tiles: the attention marks centered on the tile, when asked for and the tile is big enough. */
  readonly marker: AttentionMarkerSpots | undefined;
}

const NO_LABELS: TileLabels = { title: [], corner: undefined, tags: undefined, marker: undefined };
const NO_TAGS: readonly string[] = [];

/** Inset of tile labels from the tile edges. */
const LABEL_PAD_PX = 3;
const LINE_HEIGHT_EM = 1.2;
/**
 * A tile shows a title only when STRICTLY wider than this — keeps ~3 chars
 * minimum instead of littering slivers with "X…" (was 32 px at the old 9 px font).
 */
const TITLE_MIN_WIDTH_EM = 3.5;
/** Corner label needs title line + spacer line + its own line of height. */
const CORNER_LABEL_MIN_LINES = 3;
const FOLDER_LABEL_X_PX = 5;
/** A folder shows its header label only when its on-screen rect is STRICTLY taller. */
const FOLDER_LABEL_MIN_HEIGHT_PX = 14;
const TOP_FOLDER_BASELINE_PX = 14;
const FOLDER_BASELINE_PX = 12;
const TOP_FOLDER_DEPTH = 1;
/** Attention marker outer diameter (incl. halo) as a share of the tile's shorter on-screen side. */
const MARKER_DIAMETER_TO_TILE_SIDE = 0.38;
/** Smallest marker outer diameter; a tile that can't fit it (plus padding) shows no marker. */
const MARKER_MIN_DIAMETER_PX = 20;
/** Largest marker outer diameter — the donut never dominates a huge tile. */
const MARKER_MAX_DIAMETER_PX = 64;
/** Colored ring stroke as a share of the ring's outer diameter. */
const MARKER_RING_STROKE_TO_DIAMETER = 0.12;
/** Halo stroke relative to the ring stroke — the halo shows on both sides of the ring. */
const MARKER_HALO_TO_RING_STROKE = 2;
/** A tile shows the marker only when its shorter on-screen side fits the minimum diameter plus padding. */
const MARKER_MIN_TILE_PX = MARKER_MIN_DIAMETER_PX + 2 * LABEL_PAD_PX;
/**
 * Inner ring outer diameter (incl. halo) as a share of the outer ring's. The
 * outer ring's hole (inside its halo) is 1 − 2·2·0.12 = 0.52 of its diameter,
 * so 0.5 fits the inner ring in it with a hairline of tile fill between halos.
 */
const INNER_RING_DIAMETER_TO_OUTER = 0.5;
/** Below this outer diameter the inner ring is too small to read; it is hidden. */
const INNER_RING_MIN_DIAMETER_PX = 12;
/** Square corner radius as a share of its side — slightly rounded, still reads as a square. */
const SQUARE_CORNER_RADIUS_TO_SIDE = 0.1;
/** Square halo outline as a share of its side (thinner than a ring's halo — it only edges the fill). */
const SQUARE_HALO_TO_SIDE = 0.06;

/**
 * Decides which treemap labels show and where, from each tile's ON-SCREEN
 * (zoomed) size — so zooming in reveals names that did not fit at zoom 1.
 * Pure: measurement comes in via `LabelFonts`, so this is DOM-free.
 *
 * Tile titles wrap over as many lines as the height allows (collapsed folders:
 * one line) and end in "…" when cut; a shown corner label reserves its own
 * bottom line, so the title never overlaps it. A file tile's tags take ONE
 * smaller line right under the title — only in height the title left unused
 * (the name keeps priority), never over the corner band. An attention marker
 * (file and collapsed-folder tiles: outer and/or inner ring over a square) is centered on the tile, sized from its shorter side; labels keep
 * their full width and are drawn over it. Folder headers are one line
 * ("…" when cut) — the header strip has a fixed height.
 */
export class TileLabelLayout {
  private readonly tileFitter: LabelLineFitter;
  private readonly tagFitter: TagLineFitter;
  private readonly tagLineHeightPx: number;
  private readonly folderFitter: LabelLineFitter;
  private readonly topFolderFitter: LabelLineFitter;
  private readonly lineHeightPx: number;
  private readonly titleMinWidthPx: number;

  constructor(private readonly fonts: LabelFonts) {
    this.tileFitter = new LabelLineFitter(fonts.tile.measurer);
    this.tagFitter = new TagLineFitter(fonts.tileTags.measurer);
    this.tagLineHeightPx = fonts.tileTags.fontSizePx * LINE_HEIGHT_EM;
    this.folderFitter = new LabelLineFitter(fonts.folder.measurer);
    this.topFolderFitter = new LabelLineFitter(fonts.topFolder.measurer);
    this.lineHeightPx = fonts.tile.fontSizePx * LINE_HEIGHT_EM;
    this.titleMinWidthPx = fonts.tile.fontSizePx * TITLE_MIN_WIDTH_EM;
  }

  /**
   * File tile: wrapped name + optional tag line + optional corner label (e.g.
   * "3d ago") + the attention `marks` that fit the tile.
   */
  leafLabels(
    tile: TileSize,
    zoomScale: number,
    name: string,
    cornerText: string | undefined,
    tags: readonly string[] = NO_TAGS,
    marks: AttentionMarks | undefined = undefined,
  ): TileLabels {
    return this.tileLabels(tile, zoomScale, name, cornerText, Number.POSITIVE_INFINITY, tags, marks);
  }

  /**
   * Collapsed dense folder tile: single-line name + file-count corner label +
   * the union of its files' attention `marks` (same placement as a file tile).
   */
  collapsedFolderLabels(
    tile: TileSize,
    zoomScale: number,
    name: string,
    countLabel: string,
    marks: AttentionMarks | undefined = undefined,
  ): TileLabels {
    return this.tileLabels(tile, zoomScale, name, countLabel, 1, NO_TAGS, marks);
  }

  /** Folder header: single line, `undefined` when the rect is too small for it. */
  folderLabel(tile: TileSize, zoomScale: number, name: string, depth: number): LabelLine | undefined {
    if (tile.height * zoomScale <= FOLDER_LABEL_MIN_HEIGHT_PX) return undefined;
    const isTop = depth === TOP_FOLDER_DEPTH;
    const fitter = isTop ? this.topFolderFitter : this.folderFitter;
    const [text] = fitter.fitLines(name, tile.width * zoomScale - 2 * FOLDER_LABEL_X_PX, 1);
    if (text === undefined) return undefined;
    return { text, xPx: FOLDER_LABEL_X_PX, baselinePx: isTop ? TOP_FOLDER_BASELINE_PX : FOLDER_BASELINE_PX };
  }

  private tileLabels(
    tile: TileSize,
    zoomScale: number,
    title: string,
    cornerText: string | undefined,
    maxTitleLines: number,
    tags: readonly string[],
    marks: AttentionMarks | undefined,
  ): TileLabels {
    const width = tile.width * zoomScale;
    const height = tile.height * zoomScale;
    const marker = marks ? TileLabelLayout.markerSpots(width, height, marks) : undefined;
    // Cheap early exit — most tiles of a big vault are slivers at zoom 1.
    if (height < LABEL_PAD_PX + this.lineHeightPx) return marker ? { ...NO_LABELS, marker } : NO_LABELS;

    const corner = this.cornerLine(width, height, cornerText);
    // Title line i occupies [pad + i·lh, pad + (i+1)·lh]; a corner label keeps
    // its own bottom band [height − pad − lh, height − pad] free.
    const titleBottom = corner ? height - LABEL_PAD_PX - this.lineHeightPx : height;
    const lineCount = Math.min(maxTitleLines, Math.floor((titleBottom - LABEL_PAD_PX) / this.lineHeightPx));
    const textWidth = width - 2 * LABEL_PAD_PX;
    const lines = width > this.titleMinWidthPx
      ? this.tileFitter.fitLines(title, textWidth, lineCount)
      : [];
    return {
      title: lines.map((text, i) => ({
        text,
        xPx: LABEL_PAD_PX,
        baselinePx: LABEL_PAD_PX + this.fonts.tile.fontSizePx + i * this.lineHeightPx,
      })),
      corner,
      tags: lines.length > 0 ? this.tagLine(textWidth, titleBottom, lines.length, tags) : undefined,
      marker,
    };
  }

  /**
   * Tile center; outer diameter from the shorter side (clamped). With both
   * rings the inner one is a fixed share of it (hidden when too small — the
   * outer still marks the tile); an inner-only ring uses the outer diameter.
   * The square's side is the outer diameter. Nothing when the tile can't fit
   * the outer minimum.
   */
  private static markerSpots(width: number, height: number, marks: AttentionMarks): AttentionMarkerSpots | undefined {
    const shorterSide = Math.min(width, height);
    if (shorterSide < MARKER_MIN_TILE_PX) return undefined;
    const outerDiameter = Math.min(
      MARKER_MAX_DIAMETER_PX,
      Math.max(MARKER_MIN_DIAMETER_PX, shorterSide * MARKER_DIAMETER_TO_TILE_SIDE),
    );
    const outer = marks.outer ? TileLabelLayout.ringSpot(width, height, outerDiameter) : undefined;
    const innerDiameter = marks.outer ? outerDiameter * INNER_RING_DIAMETER_TO_OUTER : outerDiameter;
    const inner = marks.inner && innerDiameter >= INNER_RING_MIN_DIAMETER_PX
      ? TileLabelLayout.ringSpot(width, height, innerDiameter)
      : undefined;
    const square = marks.square ? TileLabelLayout.squareSpot(width, height, outerDiameter) : undefined;
    return outer || inner || square ? { outer, inner, square } : undefined;
  }

  /** The square of the given outer side (incl. halo outline) centered on the tile. */
  private static squareSpot(width: number, height: number, side: number): SquareSpot {
    const haloStrokePx = side * SQUARE_HALO_TO_SIDE;
    // The outline is centered on the path: inset by half of it so the outer edge spans exactly `side`.
    const sidePx = side - haloStrokePx;
    return {
      xPx: (width - sidePx) / 2,
      yPx: (height - sidePx) / 2,
      sidePx,
      cornerRadiusPx: side * SQUARE_CORNER_RADIUS_TO_SIDE,
      haloStrokePx,
    };
  }

  /** One ring of the given outer diameter (incl. halo) centered on the tile. */
  private static ringSpot(width: number, height: number, diameter: number): MarkerSpot {
    const ringStrokePx = diameter * MARKER_RING_STROKE_TO_DIAMETER;
    const haloStrokePx = ringStrokePx * MARKER_HALO_TO_RING_STROKE;
    // The halo is the outermost stroke: its outer edge sits at r + halo / 2 = diameter / 2.
    return { cxPx: width / 2, cyPx: height / 2, rPx: (diameter - haloStrokePx) / 2, ringStrokePx, haloStrokePx };
  }

  /** The tag line (at most `textWidth` wide) right under `titleLineCount` title lines, if it fits above `bottomPx`. */
  private tagLine(textWidth: number, bottomPx: number, titleLineCount: number, tags: readonly string[]): LabelLine | undefined {
    const topPx = LABEL_PAD_PX + titleLineCount * this.lineHeightPx;
    if (tags.length === 0 || topPx + this.tagLineHeightPx > bottomPx) return undefined;
    const text = this.tagFitter.fit(tags, textWidth);
    if (text === undefined) return undefined;
    return { text, xPx: LABEL_PAD_PX, baselinePx: topPx + this.fonts.tileTags.fontSizePx };
  }

  private cornerLine(width: number, height: number, text: string | undefined): LabelLine | undefined {
    if (text === undefined || height < CORNER_LABEL_MIN_LINES * this.lineHeightPx) return undefined;
    if (width < this.tileTextWidth(text) + 2 * LABEL_PAD_PX) return undefined;
    return { text, xPx: width - LABEL_PAD_PX, baselinePx: height - LABEL_PAD_PX };
  }

  private tileTextWidth(text: string): number {
    let sum = 0;
    for (const ch of text) sum += this.fonts.tile.measurer.charWidth(ch);
    return sum;
  }
}
