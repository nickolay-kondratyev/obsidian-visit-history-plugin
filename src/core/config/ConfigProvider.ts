import { DevConfigOverrides } from './DevConfigOverridesReader';
import type { AttentionMarkerColors } from '../../viewModel/AttentionMarkerRule';

/**
 * Single seam for EFFECTIVE runtime config values. The rest of the plugin
 * depends only on this interface — it never learns that dev overrides exist,
 * nor whether a value came from settings or an override.
 */
export interface ConfigProvider {
  /**
   * The idle timeout in milliseconds to use RIGHT NOW. Read live at each idle
   * decision so a settings-tab change applies without a plugin reload.
   */
  getIdleTimeoutMs(): number;

  /**
   * The minimum session length in milliseconds to record RIGHT NOW. Read live at
   * each record decision so a settings-tab change applies without a plugin
   * reload. 0 means "record everything" (filter disabled).
   */
  getMinFocusMsToRecord(): number;

  /**
   * Whether open heatmaps should drill into a folder when its folder note is
   * opened. Read live per open-file event (settings-tab toggle applies at once).
   */
  isHeatmapFollowingFolderNotes(): boolean;

  /**
   * Whether the status bar shows the "open heatmap at last folder" button.
   * Read live on each settings save (settings-tab toggle applies at once).
   */
  isHeatmapStatusBarButtonShown(): boolean;

  /**
   * Note tags that put the OUTER attention ring on a heatmap file tile (canonical,
   * `#`-prefixed). Read per heatmap refresh; a settings change refreshes open heatmaps.
   */
  getAttentionTags(): readonly string[];

  /** Like getAttentionTags, for the INNER attention ring. */
  getInnerAttentionTags(): readonly string[];

  /** Like getAttentionTags, for the SQUARE attention mark (behind the rings). */
  getSquareAttentionTags(): readonly string[];

  /** Outer + inner ring and square colors (`#rrggbb`). Read per heatmap refresh. */
  getAttentionMarkerColors(): AttentionMarkerColors;
}

/**
 * The narrow slice of the plugin the provider needs — kept structural so tests
 * don't fake the whole Plugin. `VisitHistoryPlugin` satisfies it.
 */
export interface ConfigSettingsHost {
  readonly settings: {
    readonly idleTimeoutSeconds: number;
    readonly minFocusSecondsToRecord: number;
    readonly heatmapFollowsFolderNotes: boolean;
    readonly showHeatmapStatusBarButton: boolean;
    readonly attentionTags: readonly string[];
    readonly innerAttentionTags: readonly string[];
    readonly attentionRingColor: string;
    readonly innerAttentionRingColor: string;
    readonly squareAttentionTags: readonly string[];
    readonly squareAttentionColor: string;
  };
}

/**
 * Resolves effective config, letting a DEV override win over the persisted
 * setting. Crucially the override is NOT re-clamped to the settings floor
 * (min 5 s) — bypassing that hard limit for e2e is the whole point. With no
 * override present (the normal case) behavior is identical to reading the
 * sanitized setting directly.
 */
export class ConfigProviderDefault implements ConfigProvider {
  constructor(
    private readonly host: ConfigSettingsHost,
    private readonly overrides: DevConfigOverrides,
  ) {}

  getIdleTimeoutMs(): number {
    const override = this.overrides.idleTimeoutSeconds;
    // A present, sane override wins; a zero/negative/NaN override is ignored so
    // a malformed dev file can never arm an instant-fire idle timer.
    if (override !== undefined && Number.isFinite(override) && override > 0) {
      return override * 1000;
    }
    return this.host.settings.idleTimeoutSeconds * 1000;
  }

  // No dev override: this setting has no hard floor to bypass (0..n is reachable
  // straight from data.json), so — per the dev-overrides "add a key only when a
  // consumer needs it" rule — none is wired. The sanitizer is the sole boundary;
  // this method does not re-clamp.
  getMinFocusMsToRecord(): number {
    return this.host.settings.minFocusSecondsToRecord * 1000;
  }

  isHeatmapFollowingFolderNotes(): boolean {
    return this.host.settings.heatmapFollowsFolderNotes;
  }

  isHeatmapStatusBarButtonShown(): boolean {
    return this.host.settings.showHeatmapStatusBarButton;
  }

  getAttentionTags(): readonly string[] {
    return this.host.settings.attentionTags;
  }

  getInnerAttentionTags(): readonly string[] {
    return this.host.settings.innerAttentionTags;
  }

  getSquareAttentionTags(): readonly string[] {
    return this.host.settings.squareAttentionTags;
  }

  getAttentionMarkerColors(): AttentionMarkerColors {
    const { attentionRingColor, innerAttentionRingColor, squareAttentionColor } = this.host.settings;
    return { outer: attentionRingColor, inner: innerAttentionRingColor, square: squareAttentionColor };
  }
}
