import { AttentionTagRule } from './AttentionTagRule';
import type { AttentionMarkerSetting, AttentionMarkerShape } from './AttentionMarkerSetting';

/** One mark to draw on a tile. */
export interface AttentionMark {
  readonly shape: AttentionMarkerShape;
  /** `#rrggbb`. */
  readonly color: string;
}

/**
 * A tile's matched marks, OUTERMOST first (each next one nests inside the
 * previous one's hole). Never empty — no marks is `undefined`.
 */
export type AttentionMarks = readonly AttentionMark[];

/** A configured marker ready to match: its stacking rank is its index in the rule's sorted list. */
interface RankedMarker {
  readonly mark: AttentionMark;
  readonly tagRule: AttentionTagRule;
}

/** Separates stacking ranks in a match-set cache key (`"0,2"`). */
const RANK_KEY_SEPARATOR = ',';

/**
 * Decides a heatmap file tile's attention marks (and, via `marksForAny`, a
 * collapsed folder tile's union over its files): every configured marker whose
 * tags the note carries (AttentionTagRule), stacked outermost first — by
 * `order` ascending, a tie by the marker's canonical tags text
 * (case-insensitive), then by its settings list position.
 *
 * Returns the SAME `AttentionMarks` value for the same match set (cached per
 * rule instance): TreemapViz asks per tile per render, and LeafNode memoizes
 * label layout on this value — a fresh array each time would defeat the memo.
 * Pure (obsidian-free).
 */
export class AttentionMarkerRule {
  /** Stacking order: index = rank (0 = outermost). */
  private readonly ranked: readonly RankedMarker[];
  private readonly marksByRankKey = new Map<string, AttentionMarks>();

  constructor(markers: readonly AttentionMarkerSetting[]) {
    this.ranked = AttentionMarkerRule.stackingOrder(markers).map(marker => ({
      mark: { shape: marker.shape, color: marker.color },
      tagRule: new AttentionTagRule(marker.tags),
    }));
  }

  /** The marks for a note's `#`-prefixed tags; `undefined` when it gets none. */
  marksFor(noteTags: readonly string[] | undefined): AttentionMarks | undefined {
    return this.marksOfRanks(this.matchedRanks(noteTags));
  }

  /**
   * Union of the marks over several notes (a collapsed folder's files): a
   * marker shows when ANY note gets it (once); `undefined` when none gets any.
   */
  marksForAny(noteTagLists: Iterable<readonly string[] | undefined>): AttentionMarks | undefined {
    const ranks = new Set<number>();
    for (const noteTags of noteTagLists) {
      for (const rank of this.matchedRanks(noteTags)) ranks.add(rank);
      if (ranks.size === this.ranked.length) break;
    }
    return this.marksOfRanks([...ranks].sort((a, b) => a - b));
  }

  /** Ranks of the markers a note matches, ascending. */
  private matchedRanks(noteTags: readonly string[] | undefined): number[] {
    const ranks: number[] = [];
    this.ranked.forEach((marker, rank) => {
      if (marker.tagRule.matches(noteTags)) ranks.push(rank);
    });
    return ranks;
  }

  /** The shared marks value for ascending ranks. */
  private marksOfRanks(ranks: readonly number[]): AttentionMarks | undefined {
    if (ranks.length === 0) return undefined;
    const key = ranks.join(RANK_KEY_SEPARATOR);
    const cached = this.marksByRankKey.get(key);
    if (cached) return cached;
    const marks = ranks.flatMap(rank => {
      const marker = this.ranked[rank];
      return marker ? [marker.mark] : [];
    });
    this.marksByRankKey.set(key, marks);
    return marks;
  }

  /** Outermost first: order asc, then canonical tags text (case-insensitive), then list position (stable sort). */
  private static stackingOrder(markers: readonly AttentionMarkerSetting[]): AttentionMarkerSetting[] {
    const tagsText = (marker: AttentionMarkerSetting): string => AttentionTagRule.format(marker.tags).toLowerCase();
    return [...markers].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      const aText = tagsText(a);
      const bText = tagsText(b);
      return aText < bText ? -1 : aText > bText ? 1 : 0;
    });
  }
}
