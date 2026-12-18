import { describe, expect, it } from 'vitest';
import { AttentionMarkerSettingsSanitizer } from './AttentionMarkerSettingsSanitizer';
import { AttentionMarkerDefaults } from './AttentionMarkerSetting';
import {
  DEFAULT_DECISION_MARKER_COLOR,
  DEFAULT_FAIL_MARKER_COLOR,
  DEFAULT_WAIT_MARKER_COLOR,
} from './AttentionMarkerColor';

const VALID_CIRCLE = { shape: 'circle', tags: ['#todo'], color: '#112233', order: 4 };

describe('AttentionMarkerSettingsSanitizer', () => {
  describe('sanitize (stored list)', () => {
    it('should keep a valid marker as stored', () => {
      expect(AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [VALID_CIRCLE] }))
        .toEqual([VALID_CIRCLE]);
    });

    it('should keep the list order (it is the settings tab row order)', () => {
      const square = { ...VALID_CIRCLE, shape: 'square', order: 9 };

      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [square, VALID_CIRCLE] });

      expect(markers.map(m => m.shape)).toEqual(['square', 'circle']);
    });

    it('should keep an empty list (the user removed every marker)', () => {
      expect(AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [] })).toEqual([]);
    });

    it('should fall back to the defaults for a non-array list', () => {
      expect(AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: 'circle' }))
        .toEqual(AttentionMarkerDefaults.markers());
    });

    it('should ignore the legacy keys once a list is stored', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [], attentionTags: ['#todo'] });

      expect(markers).toEqual([]);
    });

    it.each([[null], ['circle'], [7]])('should drop a non-object entry %s', (entry) => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [entry, VALID_CIRCLE] });

      expect(markers).toEqual([VALID_CIRCLE]);
    });

    it.each([['triangle'], [undefined], ['Circle']])('should drop an entry with the unknown shape %s', (shape) => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [{ ...VALID_CIRCLE, shape }] });

      expect(markers).toEqual([]);
    });

    it('should give a circle with an invalid color the default ring color', () => {
      const [marker] = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [{ ...VALID_CIRCLE, color: 'red' }] });

      expect(marker?.color).toBe(DEFAULT_DECISION_MARKER_COLOR);
    });

    it('should give a square with an invalid color the default square color', () => {
      const [marker] = AttentionMarkerSettingsSanitizer.sanitize({
        attentionMarkers: [{ ...VALID_CIRCLE, shape: 'square', color: undefined }],
      });

      expect(marker?.color).toBe(DEFAULT_FAIL_MARKER_COLOR);
    });

    it('should lowercase a stored color', () => {
      const [marker] = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [{ ...VALID_CIRCLE, color: '#AABBCC' }] });

      expect(marker?.color).toBe('#aabbcc');
    });

    it.each([[1.5], ['2'], [Number.NaN], [undefined]])('should replace the non-whole order %s with the 1-based list position', (order) => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [VALID_CIRCLE, { ...VALID_CIRCLE, order }] });

      expect(markers[1]?.order).toBe(2);
    });

    it('should keep a zero or negative whole order (ties and any integer are allowed)', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({
        attentionMarkers: [{ ...VALID_CIRCLE, order: 0 }, { ...VALID_CIRCLE, order: -3 }],
      });

      expect(markers.map(m => m.order)).toEqual([0, -3]);
    });

    it('should normalize the tags and drop non-strings', () => {
      const [marker] = AttentionMarkerSettingsSanitizer.sanitize({
        attentionMarkers: [{ ...VALID_CIRCLE, tags: [' todo', 42, '#Todo', 'review later'] }],
      });

      expect(marker?.tags).toEqual(['#todo', '#review', '#later']);
    });

    it('should give an entry with non-array tags an empty tag list', () => {
      const [marker] = AttentionMarkerSettingsSanitizer.sanitize({ attentionMarkers: [{ ...VALID_CIRCLE, tags: '#todo' }] });

      expect(marker?.tags).toEqual([]);
    });
  });

  describe('sanitize (no stored list → legacy keys)', () => {
    it('should give a fresh install the three defaults', () => {
      expect(AttentionMarkerSettingsSanitizer.sanitize({})).toEqual([
        { shape: 'square', tags: ['#fail', '#failure'], color: DEFAULT_FAIL_MARKER_COLOR, order: 1 },
        { shape: 'circle', tags: ['#decision', '#action'], color: DEFAULT_DECISION_MARKER_COLOR, order: 2 },
        { shape: 'circle', tags: ['#wait'], color: DEFAULT_WAIT_MARKER_COLOR, order: 3 },
      ]);
    });

    it('should match the settings-tab defaults on a fresh install', () => {
      expect(AttentionMarkerSettingsSanitizer.sanitize({})).toEqual(AttentionMarkerDefaults.markers());
    });

    it('should migrate every legacy key into square 1, outer ring 2, inner ring 3', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({
        squareAttentionTags: ['#broken'],
        squareAttentionColor: '#111111',
        attentionTags: ['#todo'],
        attentionRingColor: '#222222',
        innerAttentionTags: ['#blocked'],
        innerAttentionRingColor: '#333333',
      });

      expect(markers).toEqual([
        { shape: 'square', tags: ['#broken'], color: '#111111', order: 1 },
        { shape: 'circle', tags: ['#todo'], color: '#222222', order: 2 },
        { shape: 'circle', tags: ['#blocked'], color: '#333333', order: 3 },
      ]);
    });

    it('should default a missing legacy key while migrating the others', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionTags: ['#todo'] });

      expect(markers.map(m => m.tags)).toEqual([['#fail', '#failure'], ['#todo'], ['#wait']]);
    });

    it('should keep an empty legacy tag list (the user had turned that mark off)', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ innerAttentionTags: [] });

      expect(markers[2]?.tags).toEqual([]);
    });

    it('should default a non-array legacy tag list', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ squareAttentionTags: 'fail' });

      expect(markers[0]?.tags).toEqual(['#fail', '#failure']);
    });

    it('should normalize legacy tags', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ attentionTags: [' todo', 42, '#Todo', 'decision action'] });

      expect(markers[1]?.tags).toEqual(['#todo', '#decision', '#action']);
    });

    it('should default an invalid legacy color', () => {
      const markers = AttentionMarkerSettingsSanitizer.sanitize({ innerAttentionRingColor: 'magenta' });

      expect(markers[2]?.color).toBe(DEFAULT_WAIT_MARKER_COLOR);
    });
  });
});
