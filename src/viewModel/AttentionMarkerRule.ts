import type { AttentionTagRule } from './AttentionTagRule';

/** Which attention marks a file tile gets. Never all false — no marks is `undefined`. */
export interface AttentionMarks {
  readonly outer: boolean;
  readonly inner: boolean;
  /** Filled square drawn BEHIND the rings. */
  readonly square: boolean;
}

/** Mark colors, `#rrggbb` (sanitized settings): ring strokes + square fill. */
export interface AttentionMarkerColors {
  readonly outer: string;
  readonly inner: string;
  readonly square: string;
}

/**
 * Shared values, one per combination (index = outer·4 + inner·2 + square):
 * TreemapViz asks per tile per render, and LeafNode memoizes label layout on
 * this value — a fresh object each time would defeat the memo.
 */
const MARKS_BY_COMBINATION: readonly AttentionMarks[] = [false, true].flatMap(outer =>
  [false, true].flatMap(inner => [false, true].map(square => ({ outer, inner, square }))));

/**
 * Decides a heatmap file tile's attention marker: the OUTER ring when its note
 * matches the outer tag list, the INNER ring (drawn inside the outer ring's
 * hole) when it matches the inner list, the SQUARE (behind the rings) when it
 * matches the square list — independently. All lists use the same
 * AttentionTagRule. Carries the colors so the view gets one value.
 * Pure (obsidian-free).
 */
export class AttentionMarkerRule {
  constructor(
    private readonly outerRule: AttentionTagRule,
    private readonly innerRule: AttentionTagRule,
    private readonly squareRule: AttentionTagRule,
    readonly colors: AttentionMarkerColors,
  ) {}

  /** The marks for a note's `#`-prefixed tags; `undefined` when it gets none. */
  marksFor(noteTags: readonly string[] | undefined): AttentionMarks | undefined {
    const outer = this.outerRule.matches(noteTags);
    const inner = this.innerRule.matches(noteTags);
    const square = this.squareRule.matches(noteTags);
    if (!outer && !inner && !square) return undefined;
    return MARKS_BY_COMBINATION[(outer ? 4 : 0) + (inner ? 2 : 0) + (square ? 1 : 0)];
  }
}
