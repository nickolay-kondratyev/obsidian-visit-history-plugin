/**
 * Pure rules for a note's tag list as shown in the heatmap (`#`-prefixed,
 * e.g. as returned by Obsidian's `getAllTags`).
 */
export class NoteTags {
  /**
   * Drops repeats case-insensitively — Obsidian treats `#Idea` and `#idea` as
   * one tag — keeping the FIRST spelling and the original order.
   */
  static dedupe(tags: readonly string[]): string[] {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const tag of tags) {
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(tag);
    }
    return unique;
  }

  /** Same tags in the same order (exact spelling) — used to skip no-op heatmap refreshes. */
  static sameList(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((tag, i) => tag === b[i]);
  }
}
