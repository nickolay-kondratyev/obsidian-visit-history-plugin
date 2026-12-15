import { describe, expect, it } from 'vitest';
import { DEFAULT_HEATMAP_CONFIG, HeatmapConfigSanitizer, type HeatmapConfig } from './heatmapConfig';
import { FILTER_TERM_KEY_SEP } from './FilterTermOps';

const DEFAULT_DAYS = DEFAULT_HEATMAP_CONFIG.ageThresholds.days;

describe('HeatmapConfigSanitizer', () => {
  describe('sanitize', () => {
    it('should return the full defaults when nothing was persisted yet', () => {
      // GIVEN a fresh install (no heatmap key in data.json)
      // WHEN sanitizing
      const config = HeatmapConfigSanitizer.sanitize(undefined);
      // THEN the defaults apply
      expect(config).toEqual(DEFAULT_HEATMAP_CONFIG);
    });

    it('should keep a fully valid persisted config as-is', () => {
      // GIVEN a valid persisted config
      const persisted = {
        colorMode: 'type',
        gradKey: 'ember',
        field: 'lastVisitedAt',
        ageUnit: 'minutes',
        ageThresholds: {
          minutes: { hot: { value: 10, min: 5, max: 120 }, cold: { value: 300, min: 60, max: 2000 } },
          hours: { hot: { value: 14, min: 1, max: 100 }, cold: { value: 90, min: 2, max: 400 } },
          days: { hot: { value: 2, min: 1, max: 10 }, cold: { value: 40, min: 7, max: 90 } },
        },
        sizeBy: 'visitTime',
        sizing: {
          contentSize: {
            curve: 'linear',
            scales: {
              md: { value: 0.8, min: 0.1, max: 3 },
              canvas: { value: 0.5, min: 0.05, max: 2 },
              excalidraw: { value: 0.2, min: 0.05, max: 2 },
            },
          },
          visitTime: {
            curve: 'log',
            scales: {
              md: { value: 1.5, min: 0.05, max: 2 },
              canvas: { value: 1, min: 0.05, max: 2 },
              excalidraw: { value: 0.7, min: 0.1, max: 2 },
            },
          },
        },
        filterTerms: [
          { kind: 'path', text: 'projects' },
          { kind: 'content', text: 'TODO' },
        ],
        hideEmptyFiles: true,
      };
      // WHEN sanitizing
      const config = HeatmapConfigSanitizer.sanitize(persisted);
      // THEN it is kept unchanged
      expect(config).toEqual(persisted);
    });

    it('should fall back to the default color mode for an unknown value', () => {
      // GIVEN a hand-edited unknown color mode
      const config = HeatmapConfigSanitizer.sanitize({ colorMode: 'rainbow' });
      // THEN the default applies
      expect(config.colorMode).toBe(DEFAULT_HEATMAP_CONFIG.colorMode);
    });

    it('should fall back to the default gradient for an unknown key', () => {
      const config = HeatmapConfigSanitizer.sanitize({ gradKey: 'neon' });
      expect(config.gradKey).toBe(DEFAULT_HEATMAP_CONFIG.gradKey);
    });

    it('should fall back to the default field for an unknown field', () => {
      const config = HeatmapConfigSanitizer.sanitize({ field: 'deletedAt' });
      expect(config.field).toBe(DEFAULT_HEATMAP_CONFIG.field);
    });

    it('should fall back to default bounds when max <= min', () => {
      // GIVEN inverted slider bounds (value equals the default so the assertion
      // isolates the BOUNDS fallback, not a value change)
      const config = HeatmapConfigSanitizer.sanitize({
        ageThresholds: { days: { hot: { value: DEFAULT_DAYS.hot.value, min: 100, max: 10 } } },
      });
      // THEN the default bounds apply
      expect(config.ageThresholds.days.hot).toEqual(DEFAULT_DAYS.hot);
    });

    it('should fall back to the default min when below the hard floor', () => {
      // GIVEN a scale min of 0 — cell areas would collapse to zero
      const config = HeatmapConfigSanitizer.sanitize({
        sizing: { contentSize: { scales: { md: { value: 1, min: 0, max: 2 } } } },
      });
      // THEN the default min applies
      expect(config.sizing.contentSize.scales['md']?.min)
        .toBe(DEFAULT_HEATMAP_CONFIG.sizing.contentSize.scales['md']?.min);
    });

    it('should clamp a value that is outside its own bounds', () => {
      // GIVEN a value above max (max kept below the cold default so the
      // hot < cold cross-invariant does not reset both thresholds)
      const config = HeatmapConfigSanitizer.sanitize({
        ageThresholds: { days: { hot: { value: 500, min: 1, max: 15 } } },
      });
      // THEN it is clamped to max instead of discarded
      expect(config.ageThresholds.days.hot.value).toBe(15);
    });

    it('should fall back to the default value for a non-numeric slider value', () => {
      const config = HeatmapConfigSanitizer.sanitize({
        ageThresholds: { days: { cold: { value: 'abc', min: 2, max: 730 } } },
      });
      expect(config.ageThresholds.days.cold.value).toBe(DEFAULT_DAYS.cold.value);
    });

    describe('age thresholds', () => {
      it('should default the age unit to days WHEN none is persisted', () => {
        const config = HeatmapConfigSanitizer.sanitize({});
        expect(config.ageUnit).toBe('days');
      });

      it('should fall back to days for an unknown age unit', () => {
        // GIVEN a hand-edited unknown unit
        const config = HeatmapConfigSanitizer.sanitize({ ageUnit: 'weeks' });
        // THEN days applies
        expect(config.ageUnit).toBe('days');
      });

      it('should keep a persisted age unit', () => {
        const config = HeatmapConfigSanitizer.sanitize({ ageUnit: 'minutes' });
        expect(config.ageUnit).toBe('minutes');
      });

      it('should keep each unit\'s edited sliders across a save + reload round-trip', () => {
        // GIVEN minute hot bounds edited to 5..120, then the unit switched to days
        const edited: HeatmapConfig = {
          ...DEFAULT_HEATMAP_CONFIG,
          ageUnit: 'days',
          ageThresholds: {
            ...DEFAULT_HEATMAP_CONFIG.ageThresholds,
            minutes: { ...DEFAULT_HEATMAP_CONFIG.ageThresholds.minutes, hot: { value: 30, min: 5, max: 120 } },
          },
        };
        // WHEN it is written to data.json and sanitized on the next load
        const reloaded = HeatmapConfigSanitizer.sanitize(JSON.parse(JSON.stringify(edited)));
        // THEN the minute sliders are still the edited ones
        expect(reloaded.ageThresholds.minutes.hot).toEqual({ value: 30, min: 5, max: 120 });
      });

      it('should fill a missing unit with its own defaults', () => {
        // GIVEN only the minute sliders persisted
        const config = HeatmapConfigSanitizer.sanitize({
          ageThresholds: { minutes: { hot: { value: 10, min: 1, max: 60 }, cold: { value: 50, min: 20, max: 100 } } },
        });
        // THEN the hour sliders are their defaults
        expect(config.ageThresholds.hours).toEqual(DEFAULT_HEATMAP_CONFIG.ageThresholds.hours);
      });

      it('should reset only the violating unit\'s pair WHEN hot >= cold', () => {
        // GIVEN hours hot 200 >= cold 100, valid days
        const validDays = { hot: { value: 2, min: 1, max: 10 }, cold: { value: 40, min: 7, max: 90 } };
        const config = HeatmapConfigSanitizer.sanitize({
          ageThresholds: {
            hours: { hot: { value: 200, min: 1, max: 365 }, cold: { value: 100, min: 2, max: 730 } },
            days: validDays,
          },
        });
        // THEN the hour pair is reset to defaults, the day pair kept
        expect({ hours: config.ageThresholds.hours, days: config.ageThresholds.days }).toEqual({
          hours: DEFAULT_HEATMAP_CONFIG.ageThresholds.hours,
          days: validDays,
        });
      });

      it('should migrate legacy hotDays/coldDays into the days slot as-is', () => {
        // GIVEN a pre-1.0.29 day-based config
        const config = HeatmapConfigSanitizer.sanitize({
          hotDays: { value: 2, min: 1, max: 10 },
          coldDays: { value: 30, min: 7, max: 90 },
        });
        // THEN the day sliders keep the values unconverted
        expect(config.ageThresholds.days).toEqual({
          hot: { value: 2, min: 1, max: 10 },
          cold: { value: 30, min: 7, max: 90 },
        });
      });

      it('should migrate legacy hotHours/coldHours into the hours slot', () => {
        // GIVEN a 1.0.29 hour-based config
        const config = HeatmapConfigSanitizer.sanitize({
          hotHours: { value: 12, min: 1, max: 48 },
          coldHours: { value: 300, min: 100, max: 1000 },
        });
        // THEN the hour sliders carry them
        expect(config.ageThresholds.hours).toEqual({
          hot: { value: 12, min: 1, max: 48 },
          cold: { value: 300, min: 100, max: 1000 },
        });
      });

      it('should default the unit to days WHEN migrating a legacy hour-based config', () => {
        const config = HeatmapConfigSanitizer.sanitize({ hotHours: { value: 12, min: 1, max: 48 } });
        expect(config.ageUnit).toBe('days');
      });

      it('should prefer the per-unit entry over legacy keys', () => {
        // GIVEN both a legacy hotDays and a new days entry
        const newDays = { hot: { value: 4, min: 1, max: 10 }, cold: { value: 30, min: 7, max: 90 } };
        const config = HeatmapConfigSanitizer.sanitize({
          hotDays: { value: 2, min: 1, max: 10 },
          ageThresholds: { days: newDays },
        });
        // THEN the new entry wins
        expect(config.ageThresholds.days).toEqual(newDays);
      });
    });

    it('should fill in a missing scale entry with its default', () => {
      // GIVEN persisted scales missing the excalidraw key
      const config = HeatmapConfigSanitizer.sanitize({
        sizing: { contentSize: { scales: { md: { value: 0.5, min: 0.05, max: 2 } } } },
      });
      // THEN the missing entry gets its default
      expect(config.sizing.contentSize.scales['excalidraw'])
        .toEqual(DEFAULT_HEATMAP_CONFIG.sizing.contentSize.scales['excalidraw']);
    });

    it('should default hideEmptyFiles to false WHEN missing', () => {
      // GIVEN a persisted config from a plugin version without the option
      const config = HeatmapConfigSanitizer.sanitize({});
      // THEN empty files are shown
      expect(config.hideEmptyFiles).toBe(false);
    });

    it('should fall back to the default hideEmptyFiles for a non-boolean value', () => {
      // GIVEN a hand-edited string where a boolean should be
      const config = HeatmapConfigSanitizer.sanitize({ hideEmptyFiles: 'true' });
      // THEN the corrupt value is discarded
      expect(config.hideEmptyFiles).toBe(false);
    });

    it('should default filterTerms to an empty list when missing', () => {
      // GIVEN a persisted config from a plugin version without filters
      const config = HeatmapConfigSanitizer.sanitize({});
      // THEN no filter terms exist
      expect(config.filterTerms).toEqual([]);
    });

    it('should coerce a non-array filterTerms to an empty list', () => {
      // GIVEN a hand-edited scalar where the term list should be
      const config = HeatmapConfigSanitizer.sanitize({ filterTerms: 'projects' });
      // THEN the corrupt value is discarded
      expect(config.filterTerms).toEqual([]);
    });

    it('should keep valid terms of both kinds unchanged', () => {
      // GIVEN one path and one content term
      const terms = [
        { kind: 'path', text: 'alpha' },
        { kind: 'content', text: 'TODO' },
      ];
      // WHEN sanitizing
      const config = HeatmapConfigSanitizer.sanitize({ filterTerms: terms });
      // THEN both pass through as-is
      expect(config.filterTerms).toEqual(terms);
    });

    it('should drop malformed term entries', () => {
      // GIVEN terms with an unknown kind, non-string/empty/whitespace text,
      // and non-object shapes
      const config = HeatmapConfigSanitizer.sanitize({
        filterTerms: [
          { kind: 'regex', text: 'a.*' },
          { kind: 'path', text: 42 },
          { kind: 'path', text: '' },
          { kind: 'content', text: '   ' },
          'just-a-string',
          null,
          { kind: 'path', text: 'keep-me' },
        ],
      });
      // THEN only the well-formed term survives
      expect(config.filterTerms).toEqual([{ kind: 'path', text: 'keep-me' }]);
    });

    it('should drop a term whose text contains the reserved key separator', () => {
      // GIVEN a hand-edited data.json term containing the NUL separator that
      // App.tsx uses to encode content-term lists into one effect key
      const config = HeatmapConfigSanitizer.sanitize({
        filterTerms: [
          { kind: 'content', text: `foo${FILTER_TERM_KEY_SEP}bar` },
          { kind: 'content', text: 'keep-me' },
        ],
      });
      // THEN the unsplittable term is dropped
      expect(config.filterTerms).toEqual([{ kind: 'content', text: 'keep-me' }]);
    });

    it('should trim term text', () => {
      // GIVEN a term with surrounding whitespace
      const config = HeatmapConfigSanitizer.sanitize({
        filterTerms: [{ kind: 'path', text: '  alpha  ' }],
      });
      // THEN the stored text is trimmed
      expect(config.filterTerms).toEqual([{ kind: 'path', text: 'alpha' }]);
    });

    it('should collapse case-insensitive same-kind duplicates to the first', () => {
      // GIVEN the same path term in two casings
      const config = HeatmapConfigSanitizer.sanitize({
        filterTerms: [
          { kind: 'path', text: 'Alpha' },
          { kind: 'path', text: 'alpha' },
        ],
      });
      // THEN only the first occurrence survives
      expect(config.filterTerms).toEqual([{ kind: 'path', text: 'Alpha' }]);
    });

    it('should keep identical text on DIFFERENT kinds (dedupe is per kind)', () => {
      // GIVEN a path term and a content term with the same text
      const terms = [
        { kind: 'path', text: 'alpha' },
        { kind: 'content', text: 'alpha' },
      ];
      // WHEN sanitizing
      const config = HeatmapConfigSanitizer.sanitize({ filterTerms: terms });
      // THEN both survive
      expect(config.filterTerms).toEqual(terms);
    });

    it('should drop unknown extra scale keys', () => {
      // GIVEN a hand-added scale for an unsupported type
      const config = HeatmapConfigSanitizer.sanitize({
        sizing: { contentSize: { scales: { pdf: { value: 1, min: 0.05, max: 2 } } } },
      });
      // THEN only the known types survive
      expect(Object.keys(config.sizing.contentSize.scales).sort()).toEqual(
        Object.keys(DEFAULT_HEATMAP_CONFIG.sizing.contentSize.scales).sort(),
      );
    });

    describe('sizing', () => {
      const LEGACY_MD_SCALE = { value: 0.6, min: 0.1, max: 3 };
      const NEW_MD_SCALE = { value: 1.7, min: 0.05, max: 2 };

      it('should keep legacy top-level content scales when no per-mode sizing is persisted', () => {
        // GIVEN a data.json from before per-mode sizing (top-level `scales`)
        const config = HeatmapConfigSanitizer.sanitize({ scales: { md: LEGACY_MD_SCALE } });
        // THEN the user's saved content scale survives the upgrade
        expect(config.sizing.contentSize.scales['md']).toEqual(LEGACY_MD_SCALE);
      });

      it('should prefer the per-mode content scales over the legacy key', () => {
        // GIVEN both the legacy key and the new per-mode entry
        const config = HeatmapConfigSanitizer.sanitize({
          scales: { md: LEGACY_MD_SCALE },
          sizing: { contentSize: { curve: 'linear', scales: { md: NEW_MD_SCALE } } },
        });
        // THEN the new shape wins
        expect(config.sizing.contentSize.scales['md']).toEqual(NEW_MD_SCALE);
      });

      it('should not apply legacy content scales to the visit-time mode', () => {
        // GIVEN legacy content scales only
        const config = HeatmapConfigSanitizer.sanitize({ scales: { md: LEGACY_MD_SCALE } });
        // THEN visit-time scales stay at their own defaults
        expect(config.sizing.visitTime.scales).toEqual(DEFAULT_HEATMAP_CONFIG.sizing.visitTime.scales);
      });

      it('should keep visit-time scales independent of content scales', () => {
        // GIVEN only a visit-time scale persisted
        const config = HeatmapConfigSanitizer.sanitize({
          sizing: { visitTime: { curve: 'sqrt', scales: { md: NEW_MD_SCALE } } },
        });
        // THEN the content scales are untouched defaults
        expect(config.sizing.contentSize.scales)
          .toEqual(DEFAULT_HEATMAP_CONFIG.sizing.contentSize.scales);
      });

      it('should default the content curve to sqrt when upgrading from legacy scales', () => {
        // GIVEN a pre-curve data.json (documented behavior change: linear → sqrt)
        const config = HeatmapConfigSanitizer.sanitize({ scales: { md: LEGACY_MD_SCALE } });
        // THEN the curve is the default sqrt
        expect(config.sizing.contentSize.curve).toBe('sqrt');
      });

      it('should fall back to the default curve for an unknown value', () => {
        // GIVEN a hand-edited unknown curve
        const config = HeatmapConfigSanitizer.sanitize({
          sizing: { visitTime: { curve: 'cubic' } },
        });
        // THEN the default applies
        expect(config.sizing.visitTime.curve).toBe(DEFAULT_HEATMAP_CONFIG.sizing.visitTime.curve);
      });

      it('should fall back to the default sizeBy for an unknown value', () => {
        // GIVEN a hand-edited unknown sizing mode
        const config = HeatmapConfigSanitizer.sanitize({ sizeBy: 'wordCount' });
        // THEN the default applies
        expect(config.sizeBy).toBe(DEFAULT_HEATMAP_CONFIG.sizeBy);
      });

      it('should fall back to defaults when sizing is not an object', () => {
        // GIVEN a corrupt scalar where the sizing map should be
        const config = HeatmapConfigSanitizer.sanitize({ sizing: 'big' });
        // THEN both modes get their defaults
        expect(config.sizing).toEqual(DEFAULT_HEATMAP_CONFIG.sizing);
      });
    });
  });
});
