import type { CharWidthMeasurer } from './CharWidthMeasurer';
import { LABEL_ELLIPSIS, LabelLineFitter } from './LabelLineFitter';

const TAG_SEPARATOR = ' ';
/** Marks tags left out after the whole tags that fit. */
const MORE_TAGS_SUFFIX = `${TAG_SEPARATOR}${LABEL_ELLIPSIS}`;
/**
 * A cut first tag must keep at least this many chars after its `#` — "#p…"
 * says nothing, so the tag line hides instead.
 */
const MIN_CUT_TAG_NAME_CHARS = 2;
const TAG_PREFIX_CHARS = 1;
/** Absorbs float noise when summed char widths land exactly on the limit. */
const WIDTH_EPSILON_PX = 1e-6;

/**
 * Fits a note's tags onto ONE line by MEASURED char widths (pure — the
 * measurer is injected): all tags when they fit; else the whole tags that fit
 * followed by " …"; else the first tag cut with "…" when enough of it stays
 * readable; else nothing.
 */
export class TagLineFitter {
  private readonly cutFitter: LabelLineFitter;

  constructor(private readonly measurer: CharWidthMeasurer) {
    this.cutFitter = new LabelLineFitter(measurer);
  }

  /** The tag line text, or `undefined` when no tag (or no readable part of one) fits. */
  fit(tags: readonly string[], maxWidthPx: number): string | undefined {
    if (tags.length === 0) return undefined;
    const limit = maxWidthPx + WIDTH_EPSILON_PX;
    const all = tags.join(TAG_SEPARATOR);
    if (this.width(all) <= limit) return all;

    const moreWidth = this.width(MORE_TAGS_SUFFIX);
    let kept = '';
    for (const tag of tags) {
      const next = kept === '' ? tag : `${kept}${TAG_SEPARATOR}${tag}`;
      if (this.width(next) + moreWidth > limit) break;
      kept = next;
    }
    if (kept !== '') return `${kept}${MORE_TAGS_SUFFIX}`;
    return this.cutFirstTag(tags[0] ?? '', maxWidthPx);
  }

  private cutFirstTag(tag: string, maxWidthPx: number): string | undefined {
    const [cut] = this.cutFitter.fitLines(tag, maxWidthPx, 1);
    if (cut === undefined) return undefined;
    const keptChars = Array.from(cut).length - LABEL_ELLIPSIS.length - TAG_PREFIX_CHARS;
    return keptChars >= MIN_CUT_TAG_NAME_CHARS ? cut : undefined;
  }

  private width(text: string): number {
    let sum = 0;
    for (const ch of text) sum += this.measurer.charWidth(ch);
    return sum;
  }
}
