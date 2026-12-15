import type { AttentionTagRule } from './AttentionTagRule';

/** Which attention rings a file tile gets. Never both false — no rings is `undefined`. */
export interface AttentionMarks {
  readonly outer: boolean;
  readonly inner: boolean;
}

/** Ring stroke colors, `#rrggbb` (sanitized settings). */
export interface AttentionMarkerColors {
  readonly outer: string;
  readonly inner: string;
}

// Shared constants: TreemapViz asks per tile per render, and LeafNode memoizes
// label layout on this value — a fresh object each time would defeat the memo.
const OUTER_ONLY: AttentionMarks = { outer: true, inner: false };
const INNER_ONLY: AttentionMarks = { outer: false, inner: true };
const BOTH: AttentionMarks = { outer: true, inner: true };

/**
 * Decides a heatmap file tile's attention marker: the OUTER ring when its note
 * matches the outer tag list, the INNER ring (drawn inside the outer ring's
 * hole) when it matches the inner list — independently. Both lists use the
 * same AttentionTagRule. Carries the ring colors so the view gets one value.
 * Pure (obsidian-free).
 */
export class AttentionMarkerRule {
  constructor(
    private readonly outerRule: AttentionTagRule,
    private readonly innerRule: AttentionTagRule,
    readonly colors: AttentionMarkerColors,
  ) {}

  /** The rings for a note's `#`-prefixed tags; `undefined` when it gets none. */
  marksFor(noteTags: readonly string[] | undefined): AttentionMarks | undefined {
    const outer = this.outerRule.matches(noteTags);
    const inner = this.innerRule.matches(noteTags);
    if (outer && inner) return BOTH;
    if (outer) return OUTER_ONLY;
    if (inner) return INNER_ONLY;
    return undefined;
  }
}
