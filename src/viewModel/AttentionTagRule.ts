/** Tags whose notes get the heatmap's OUTER attention ring until the user configures others. */
export const DEFAULT_ATTENTION_TAGS: readonly string[] = ['#decision', '#action'];
/** Tags whose notes get the heatmap's INNER attention ring until the user configures others. */
export const DEFAULT_INNER_ATTENTION_TAGS: readonly string[] = ['#wait'];
/** Tags whose notes get the heatmap's SQUARE attention mark (behind the rings) until the user configures others. */
export const DEFAULT_SQUARE_ATTENTION_TAGS: readonly string[] = ['#fail', '#failure'];

const TAG_PREFIX = '#';
/** The settings text field accepts tags separated by commas and/or whitespace (tags never contain either). */
const TAG_SEPARATORS = /[\s,]+/;
const FORMAT_SEPARATOR = ', ';

/**
 * Decides whether a heatmap file tile gets ONE attention mark (one instance per
 * mark — outer ring, inner ring, square — see AttentionMarkerRule): its note carries ANY of
 * that mark's configured tags, case-insensitively
 * (Obsidian treats `#Decision` and `#decision` as one tag). Exact tag match —
 * `#decision` does not match the nested `#decision/done`.
 *
 * Also owns the attention-tag list format (normalize / parse / format) so the
 * settings boundary, the settings tab and the matcher share one definition.
 * Pure (obsidian-free).
 */
export class AttentionTagRule {
  private readonly lowerCaseTags: ReadonlySet<string>;

  constructor(attentionTags: readonly string[]) {
    this.lowerCaseTags = new Set(AttentionTagRule.normalize(attentionTags).map(tag => tag.toLowerCase()));
  }

  /** Whether any of a note's `#`-prefixed tags is an attention tag. */
  matches(noteTags: readonly string[] | undefined): boolean {
    if (noteTags === undefined || this.lowerCaseTags.size === 0) return false;
    return noteTags.some(tag => this.lowerCaseTags.has(tag.toLowerCase()));
  }

  /**
   * Canonical list: trimmed, `#`-prefixed, empties dropped, case-insensitive
   * repeats dropped (FIRST spelling and original order kept).
   */
  static normalize(tags: readonly string[]): string[] {
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of tags) {
      const tag = AttentionTagRule.normalizeOne(raw);
      if (tag === undefined) continue;
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      normalized.push(tag);
    }
    return normalized;
  }

  /** Settings text field → canonical list (`decision, #action` → `['#decision', '#action']`). */
  static parse(text: string): string[] {
    return AttentionTagRule.normalize(text.split(TAG_SEPARATORS));
  }

  /** Canonical list → settings text field value. */
  static format(tags: readonly string[]): string {
    return tags.join(FORMAT_SEPARATOR);
  }

  private static normalizeOne(raw: string): string | undefined {
    const body = raw.trim().replace(/^#+/, '');
    return body.length === 0 ? undefined : TAG_PREFIX + body;
  }
}
