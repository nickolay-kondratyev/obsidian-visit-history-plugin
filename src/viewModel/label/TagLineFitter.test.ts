import { describe, expect, it } from 'vitest';
import { TagLineFitter } from './TagLineFitter';
import { FakeCharWidthMeasurer } from '../../testSupport/FakeCharWidthMeasurer';

// GIVEN fake widths: every Latin char (incl. "…" and space) is 6 px.
const fitter = new TagLineFitter(new FakeCharWidthMeasurer());
const TAGS = ['#project', '#idea', '#todo'];
const charsPx = (n: number): number => n * 6;

describe('TagLineFitter', () => {
  describe('fit', () => {
    it('should show all tags when they fit', () => {
      // WHEN the width holds "#project #idea #todo" (20 chars)
      const line = fitter.fit(TAGS, charsPx(20));
      // THEN every tag is shown
      expect(line).toBe('#project #idea #todo');
    });

    it('should keep the whole tags that fit and mark the rest with an ellipsis', () => {
      // WHEN the width holds "#project #idea …" (16 chars) but not all tags
      const line = fitter.fit(TAGS, charsPx(17));
      // THEN the third tag is replaced by " …"
      expect(line).toBe('#project #idea …');
    });

    it('should cut the first tag with an ellipsis when no whole tag fits', () => {
      // WHEN the width holds only 6 chars
      const line = fitter.fit(TAGS, charsPx(6));
      // THEN the first tag is cut
      expect(line).toBe('#proj…');
    });

    it('should hide the line when the cut first tag keeps too few chars to read', () => {
      // WHEN the width holds only "#p…"
      const line = fitter.fit(TAGS, charsPx(3));
      // THEN nothing is shown
      expect(line).toBeUndefined();
    });

    it('should hide the line when there is no width at all', () => {
      // WHEN the width is zero
      const line = fitter.fit(TAGS, 0);
      // THEN nothing is shown
      expect(line).toBeUndefined();
    });

    it('should hide the line when the note has no tags', () => {
      // WHEN there are no tags
      const line = fitter.fit([], charsPx(50));
      // THEN nothing is shown
      expect(line).toBeUndefined();
    });
  });
});
