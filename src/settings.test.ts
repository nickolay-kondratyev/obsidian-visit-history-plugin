import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES,
  DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON,
  DEFAULT_IDLE_TIMEOUT_SECONDS,
  DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD,
  IdleTimeoutSeconds,
  MIN_IDLE_TIMEOUT_SECONDS,
  MinFocusSecondsToRecord,
  SettingsSanitizer,
} from './settings';
import { DEFAULT_HEATMAP_CONFIG } from './viewModel/heatmapConfig';
import { DEFAULT_ATTENTION_TAGS, DEFAULT_INNER_ATTENTION_TAGS, DEFAULT_SQUARE_ATTENTION_TAGS } from './viewModel/AttentionTagRule';
import {
  DEFAULT_INNER_ATTENTION_RING_COLOR,
  DEFAULT_OUTER_ATTENTION_RING_COLOR,
  DEFAULT_SQUARE_ATTENTION_COLOR,
} from './viewModel/AttentionMarkerColor';

describe('IdleTimeoutSeconds', () => {
  describe('isValid', () => {
    it('should reject a value below the minimum', () => {
      // GIVEN a value one below the minimum
      // WHEN validating
      // THEN it is rejected
      expect(IdleTimeoutSeconds.isValid(MIN_IDLE_TIMEOUT_SECONDS - 1)).toBe(false);
    });

    it('should reject a non-integer value', () => {
      // GIVEN a fractional value above the minimum
      // WHEN validating
      // THEN it is rejected (only whole seconds are accepted)
      expect(IdleTimeoutSeconds.isValid(MIN_IDLE_TIMEOUT_SECONDS + 0.5)).toBe(false);
    });

    it('should accept the minimum integer', () => {
      // GIVEN exactly the minimum
      // WHEN validating
      // THEN it is accepted
      expect(IdleTimeoutSeconds.isValid(MIN_IDLE_TIMEOUT_SECONDS)).toBe(true);
    });
  });
});

describe('MinFocusSecondsToRecord', () => {
  describe('isValid', () => {
    it('should accept zero (the filter is disabled)', () => {
      // GIVEN zero — the documented "record everything" value
      // WHEN validating
      // THEN it is accepted (0 is a legitimate minimum here)
      expect(MinFocusSecondsToRecord.isValid(0)).toBe(true);
    });

    it('should reject a negative value', () => {
      // GIVEN a negative number
      // WHEN validating
      // THEN it is rejected
      expect(MinFocusSecondsToRecord.isValid(-1)).toBe(false);
    });

    it('should reject a non-integer value', () => {
      // GIVEN a fractional value
      // WHEN validating
      // THEN it is rejected (only whole seconds are accepted)
      expect(MinFocusSecondsToRecord.isValid(2.5)).toBe(false);
    });

    it('should accept a positive whole number', () => {
      // GIVEN a whole positive number
      // WHEN validating
      // THEN it is accepted
      expect(MinFocusSecondsToRecord.isValid(3)).toBe(true);
    });
  });
});

describe('SettingsSanitizer', () => {
  describe('sanitize', () => {
    it('should return defaults when nothing was persisted yet (loadData returns null)', () => {
      // GIVEN a fresh install
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize(null);
      // THEN the default idle timeout applies
      expect(settings.idleTimeoutSeconds).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should keep a valid persisted idle timeout', () => {
      // GIVEN a valid persisted value
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN it is kept as-is
      expect(settings.idleTimeoutSeconds).toBe(600);
    });

    it('should keep the minimum idle timeout (boundary)', () => {
      // GIVEN the exact minimum
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: MIN_IDLE_TIMEOUT_SECONDS });
      // THEN it is kept
      expect(settings.idleTimeoutSeconds).toBe(MIN_IDLE_TIMEOUT_SECONDS);
    });

    it('should fall back to the default for a NON-NUMERIC idle timeout (hand-edited data.json)', () => {
      // GIVEN a corrupt string value — NaN here would arm the idle timer with
      // NaN and spin it in an immediate-fire loop
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 'abc' });
      // THEN the default applies
      expect(settings.idleTimeoutSeconds).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should fall back to the default for an idle timeout below the minimum', () => {
      // GIVEN a zero timeout — every session would instantly close as D:0
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 0 });
      // THEN the default applies
      expect(settings.idleTimeoutSeconds).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should fall back to the default for a non-integer idle timeout', () => {
      // GIVEN a fractional value
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 7.5 });
      // THEN the default applies
      expect(settings.idleTimeoutSeconds).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should fall back to the default when the key is missing (older data.json)', () => {
      // GIVEN persisted data without the key
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({});
      // THEN the default applies
      expect(settings.idleTimeoutSeconds).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should default the min focus time when nothing was persisted yet (loadData returns null)', () => {
      // GIVEN a fresh install
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize(null);
      // THEN the default min focus time applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should keep a valid persisted min focus time', () => {
      // GIVEN a valid persisted value
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: 5 });
      // THEN it is kept as-is
      expect(settings.minFocusSecondsToRecord).toBe(5);
    });

    it('should keep a persisted min focus time of zero (filter disabled)', () => {
      // GIVEN zero — a legitimate "record everything" value, must NOT fall back
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: 0 });
      // THEN it is kept as zero
      expect(settings.minFocusSecondsToRecord).toBe(0);
    });

    it('should fall back to the default min focus time for a NON-NUMERIC value', () => {
      // GIVEN a corrupt string value (hand-edited data.json)
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: 'abc' });
      // THEN the default applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should fall back to the default min focus time for NaN', () => {
      // GIVEN NaN
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: Number.NaN });
      // THEN the default applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should fall back to the default min focus time for a negative value', () => {
      // GIVEN a negative number
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: -1 });
      // THEN the default applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should fall back to the default min focus time for a non-integer value', () => {
      // GIVEN a fractional value
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ minFocusSecondsToRecord: 1.5 });
      // THEN the default applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should fall back to the default min focus time when the key is missing (older data.json)', () => {
      // GIVEN persisted data without the key
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN the default applies
      expect(settings.minFocusSecondsToRecord).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should turn heatmap folder-note following ON by default (older data.json)', () => {
      // GIVEN persisted data without the key
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN following is on
      expect(settings.heatmapFollowsFolderNotes).toBe(true);
    });

    it('should keep a persisted OFF heatmap folder-note following', () => {
      // GIVEN the user turned it off
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ heatmapFollowsFolderNotes: false });
      // THEN it stays off
      expect(settings.heatmapFollowsFolderNotes).toBe(false);
    });

    it('should fall back to the default heatmap folder-note following for a non-boolean value', () => {
      // GIVEN a corrupt value (hand-edited data.json)
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ heatmapFollowsFolderNotes: 'no' });
      // THEN the default applies
      expect(settings.heatmapFollowsFolderNotes).toBe(DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES);
    });

    it('should show the heatmap status bar button by default (older data.json)', () => {
      // GIVEN persisted data without the key
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN the button is shown
      expect(settings.showHeatmapStatusBarButton).toBe(true);
    });

    it('should keep a persisted OFF heatmap status bar button', () => {
      // GIVEN the user turned it off
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ showHeatmapStatusBarButton: false });
      // THEN it stays off
      expect(settings.showHeatmapStatusBarButton).toBe(false);
    });

    it('should fall back to the default heatmap status bar button for a non-boolean value', () => {
      // GIVEN a corrupt value (hand-edited data.json)
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ showHeatmapStatusBarButton: 'no' });
      // THEN the default applies
      expect(settings.showHeatmapStatusBarButton).toBe(DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON);
    });

    it('should default the attention tags when the key is missing (older data.json)', () => {
      // GIVEN persisted data without the key
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN the defaults apply
      expect(settings.attentionTags).toEqual(DEFAULT_ATTENTION_TAGS);
    });

    it('should fall back to the default attention tags for a non-array value', () => {
      // GIVEN a corrupt value (hand-edited data.json)
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ attentionTags: '#decision' });
      // THEN the defaults apply
      expect(settings.attentionTags).toEqual(DEFAULT_ATTENTION_TAGS);
    });

    it('should keep an empty attention-tag list (user turned the marker off)', () => {
      // GIVEN the user cleared the field
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ attentionTags: [] });
      // THEN it stays empty
      expect(settings.attentionTags).toEqual([]);
    });

    it('should split a persisted entry holding several tags, like the settings text field', () => {
      // GIVEN a hand-edited entry with two space-separated tags
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ attentionTags: ['decision action'] });
      // THEN each tag stands alone
      expect(settings.attentionTags).toEqual(['#decision', '#action']);
    });

    it('should normalize persisted attention tags and drop non-strings', () => {
      // GIVEN hand-edited tags: missing '#', padding, ci-duplicate, a number
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ attentionTags: [' todo', 42, '#Todo', '#review'] });
      // THEN the canonical list remains
      expect(settings.attentionTags).toEqual(['#todo', '#review']);
    });

    it('should default the inner attention tags to #wait when the key is missing (older data.json)', () => {
      const settings = SettingsSanitizer.sanitize({ attentionTags: ['#todo'] });

      expect(settings.innerAttentionTags).toEqual(DEFAULT_INNER_ATTENTION_TAGS);
    });

    it('should fall back to the default inner attention tags for a non-array value', () => {
      const settings = SettingsSanitizer.sanitize({ innerAttentionTags: 'wait' });

      expect(settings.innerAttentionTags).toEqual(DEFAULT_INNER_ATTENTION_TAGS);
    });

    it('should keep an empty inner attention-tag list (user turned the inner ring off)', () => {
      const settings = SettingsSanitizer.sanitize({ innerAttentionTags: [] });

      expect(settings.innerAttentionTags).toEqual([]);
    });

    it('should normalize persisted inner attention tags like the outer ones', () => {
      const settings = SettingsSanitizer.sanitize({ innerAttentionTags: [' blocked', 7, '#Blocked', 'wait later'] });

      expect(settings.innerAttentionTags).toEqual(['#blocked', '#wait', '#later']);
    });

    it('should default the outer ring color when the key is missing', () => {
      const settings = SettingsSanitizer.sanitize({});

      expect(settings.attentionRingColor).toBe(DEFAULT_OUTER_ATTENTION_RING_COLOR);
    });

    it('should default the inner ring color when the key is missing', () => {
      const settings = SettingsSanitizer.sanitize({});

      expect(settings.innerAttentionRingColor).toBe(DEFAULT_INNER_ATTENTION_RING_COLOR);
    });

    it('should keep a valid outer ring color, lowercased', () => {
      const settings = SettingsSanitizer.sanitize({ attentionRingColor: '#A1B2C3' });

      expect(settings.attentionRingColor).toBe('#a1b2c3');
    });

    it('should keep a valid inner ring color', () => {
      const settings = SettingsSanitizer.sanitize({ innerAttentionRingColor: '#00ff00' });

      expect(settings.innerAttentionRingColor).toBe('#00ff00');
    });

    it.each([['red'], ['#fff'], ['#12345g'], [42], [null]])(
      'should fall back to the default outer ring color for invalid %s',
      (value) => {
        const settings = SettingsSanitizer.sanitize({ attentionRingColor: value });

        expect(settings.attentionRingColor).toBe(DEFAULT_OUTER_ATTENTION_RING_COLOR);
      },
    );

    it('should fall back to the default inner ring color for an invalid value', () => {
      const settings = SettingsSanitizer.sanitize({ innerAttentionRingColor: 'magenta' });

      expect(settings.innerAttentionRingColor).toBe(DEFAULT_INNER_ATTENTION_RING_COLOR);
    });

    it('should default the square attention tags to #fail, #failure when the key is missing (older data.json)', () => {
      const settings = SettingsSanitizer.sanitize({});

      expect(settings.squareAttentionTags).toEqual(['#fail', '#failure']);
    });

    it('should fall back to the default square attention tags for a non-array value', () => {
      const settings = SettingsSanitizer.sanitize({ squareAttentionTags: 'fail' });

      expect(settings.squareAttentionTags).toEqual(DEFAULT_SQUARE_ATTENTION_TAGS);
    });

    it('should keep an empty square attention-tag list (user turned the square off)', () => {
      const settings = SettingsSanitizer.sanitize({ squareAttentionTags: [] });

      expect(settings.squareAttentionTags).toEqual([]);
    });

    it('should normalize persisted square attention tags like the ring ones', () => {
      const settings = SettingsSanitizer.sanitize({ squareAttentionTags: [' broken', 3, '#Broken'] });

      expect(settings.squareAttentionTags).toEqual(['#broken']);
    });

    it('should default the square color to red when the key is missing', () => {
      const settings = SettingsSanitizer.sanitize({});

      expect(settings.squareAttentionColor).toBe('#e53935');
    });

    it('should keep a valid square color, lowercased', () => {
      const settings = SettingsSanitizer.sanitize({ squareAttentionColor: '#FF0000' });

      expect(settings.squareAttentionColor).toBe('#ff0000');
    });

    it('should fall back to the default square color for an invalid value', () => {
      const settings = SettingsSanitizer.sanitize({ squareAttentionColor: 'red' });

      expect(settings.squareAttentionColor).toBe(DEFAULT_SQUARE_ATTENTION_COLOR);
    });

    it('should apply the default heatmap config when missing (pre-heatmap data.json)', () => {
      // GIVEN persisted data from before heatmap settings existed
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ idleTimeoutSeconds: 600 });
      // THEN the heatmap defaults apply
      expect(settings.heatmap).toEqual(DEFAULT_HEATMAP_CONFIG);
    });

    it('should keep a valid persisted heatmap gradient (heatmap delegation wired)', () => {
      // GIVEN a persisted heatmap section — deep validation is covered by
      // HeatmapConfigSanitizer's own tests; this asserts the delegation only
      // WHEN sanitizing
      const settings = SettingsSanitizer.sanitize({ heatmap: { gradKey: 'ember' } });
      // THEN the value survives
      expect(settings.heatmap.gradKey).toBe('ember');
    });
  });
});
