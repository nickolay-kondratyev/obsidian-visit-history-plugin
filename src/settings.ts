import { HeatmapConfig, HeatmapConfigSanitizer } from './viewModel/heatmapConfig';
import {
  AttentionTagRule,
  DEFAULT_ATTENTION_TAGS,
  DEFAULT_INNER_ATTENTION_TAGS,
  DEFAULT_SQUARE_ATTENTION_TAGS,
} from './viewModel/AttentionTagRule';
import {
  AttentionMarkerColor,
  DEFAULT_INNER_ATTENTION_RING_COLOR,
  DEFAULT_OUTER_ATTENTION_RING_COLOR,
  DEFAULT_SQUARE_ATTENTION_COLOR,
} from './viewModel/AttentionMarkerColor';

/**
 * Seconds without any user interaction before the focused document's V3
 * duration session is auto-closed (the recorded duration then ends at the
 * last interaction). 3 minutes by default.
 */
export const DEFAULT_IDLE_TIMEOUT_SECONDS = 180;

/**
 * Floor for the idle timeout. Guards the duration state machine: a timeout
 * of ~0 would close every session instantly at its last interaction.
 */
export const MIN_IDLE_TIMEOUT_SECONDS = 5;

/**
 * Single source of truth for the idle-timeout validity rule. Consumed by BOTH
 * the load boundary (SettingsSanitizer) and the settings tab (declarative
 * validate + the pre-1.13 text-field reject) so the rule can never drift.
 */
export class IdleTimeoutSeconds {
  /** Whether a candidate idle-timeout is a whole number at or above the minimum. */
  static isValid(seconds: number): boolean {
    return Number.isInteger(seconds) && seconds >= MIN_IDLE_TIMEOUT_SECONDS;
  }
}

/**
 * A focus session shorter than this many seconds records NO trace at all —
 * no `.vh_v3` line AND no heatmap last-visit bump — so quick in-and-out jumps
 * into a note are not counted as visits. 2 seconds by default; 0 disables the
 * filter (record everything, including zero-duration pass-through navigation).
 */
export const DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD = 2;

/**
 * Single source of truth for the min-focus validity rule. Consumed by BOTH the
 * load boundary (SettingsSanitizer) and the settings tab (declarative validate
 * + the pre-1.13 text-field reject) so the rule can never drift. 0 is valid and
 * means "disabled" — unlike the idle timeout there is no state-machine floor.
 */
export class MinFocusSecondsToRecord {
  /** Whether a candidate minimum is a whole number of seconds at or above zero. */
  static isValid(seconds: number): boolean {
    return Number.isInteger(seconds) && seconds >= 0;
  }
}

/**
 * Whether open heatmaps drill into a folder when its FOLDER NOTE is opened
 * (see FolderNoteRule). On by default.
 */
export const DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES = true;

/**
 * Whether the status bar shows the button that opens the heatmap at the folder
 * last viewed in any heatmap (desktop only: the mobile apps have no status bar). On by default.
 */
export const DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON = true;

// Persisted via loadData()/saveData() in main.ts; edited in
// src/settingsTab/VisitHistorySettingTab.ts (idle timeout, min focus time,
// heatmap follows folder notes, heatmap status bar button, attention marker
// tags + colors) and
// the heatmap view's config panel (heatmap — persisted through
// HeatmapConfigStore).
export interface VisitHistoryPluginSettings {
  idleTimeoutSeconds: number;
  minFocusSecondsToRecord: number;
  heatmapFollowsFolderNotes: boolean;
  showHeatmapStatusBarButton: boolean;
  /**
   * Heatmap file tiles whose note carries any of these tags get the OUTER
   * attention ring (AttentionTagRule). Canonical: `#`-prefixed, ci-deduped.
   * Key predates the inner ring — kept for stored data.json compat.
   */
  attentionTags: string[];
  /** Same as `attentionTags`, for the INNER ring (drawn inside the outer ring's hole). */
  innerAttentionTags: string[];
  /** Outer attention ring stroke color, `#rrggbb` (AttentionMarkerColor). */
  attentionRingColor: string;
  /** Inner attention ring stroke color, `#rrggbb` (AttentionMarkerColor). */
  innerAttentionRingColor: string;
  /** Same as `attentionTags`, for the SQUARE mark (filled, drawn behind the rings). */
  squareAttentionTags: string[];
  /** Square attention mark fill color, `#rrggbb` (AttentionMarkerColor). */
  squareAttentionColor: string;
  heatmap: HeatmapConfig;
}

/**
 * Boundary validation for loadData(): data.json is user-editable, and the
 * settings tab is not the only writer of it. A corrupt idleTimeoutSeconds
 * would degrade the V3 idle timer (NaN arms setTimeout(NaN) → an
 * immediate-fire loop; 0/negative instantly closes every session as D:0).
 * Invalid values fall back to the default.
 */
export class SettingsSanitizer {
  static sanitize(loadedData: unknown): VisitHistoryPluginSettings {
    const raw = (loadedData ?? {}) as Partial<Record<keyof VisitHistoryPluginSettings, unknown>>;
    return {
      idleTimeoutSeconds: SettingsSanitizer.sanitizeIdleTimeoutSeconds(raw.idleTimeoutSeconds),
      minFocusSecondsToRecord: SettingsSanitizer.sanitizeMinFocusSecondsToRecord(raw.minFocusSecondsToRecord),
      heatmapFollowsFolderNotes: typeof raw.heatmapFollowsFolderNotes === 'boolean'
        ? raw.heatmapFollowsFolderNotes
        : DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES,
      showHeatmapStatusBarButton: typeof raw.showHeatmapStatusBarButton === 'boolean'
        ? raw.showHeatmapStatusBarButton
        : DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON,
      attentionTags: SettingsSanitizer.sanitizeAttentionTags(raw.attentionTags, DEFAULT_ATTENTION_TAGS),
      innerAttentionTags: SettingsSanitizer.sanitizeAttentionTags(raw.innerAttentionTags, DEFAULT_INNER_ATTENTION_TAGS),
      attentionRingColor: AttentionMarkerColor.orDefault(raw.attentionRingColor, DEFAULT_OUTER_ATTENTION_RING_COLOR),
      innerAttentionRingColor: AttentionMarkerColor.orDefault(raw.innerAttentionRingColor, DEFAULT_INNER_ATTENTION_RING_COLOR),
      squareAttentionTags: SettingsSanitizer.sanitizeAttentionTags(raw.squareAttentionTags, DEFAULT_SQUARE_ATTENTION_TAGS),
      squareAttentionColor: AttentionMarkerColor.orDefault(raw.squareAttentionColor, DEFAULT_SQUARE_ATTENTION_COLOR),
      heatmap: HeatmapConfigSanitizer.sanitize(raw.heatmap),
    };
  }

  private static sanitizeIdleTimeoutSeconds(value: unknown): number {
    return typeof value === 'number' && IdleTimeoutSeconds.isValid(value)
      ? value
      : DEFAULT_IDLE_TIMEOUT_SECONDS;
  }

  /**
   * A non-array falls back to the defaults; non-string entries are dropped; an
   * empty list is kept (marker off). Entries are split like the settings text
   * field (a hand-edited "decision action" is two tags — a tag never holds a
   * space), so a stored list always round-trips through that field unchanged.
   */
  private static sanitizeAttentionTags(value: unknown, defaults: readonly string[]): string[] {
    if (!Array.isArray(value)) return [...defaults];
    const entries = value.filter((tag): tag is string => typeof tag === 'string');
    return AttentionTagRule.parse(AttentionTagRule.format(entries));
  }

  private static sanitizeMinFocusSecondsToRecord(value: unknown): number {
    return typeof value === 'number' && MinFocusSecondsToRecord.isValid(value)
      ? value
      : DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD;
  }
}
