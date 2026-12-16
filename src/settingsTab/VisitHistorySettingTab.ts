import { App, PluginSettingTab, Setting, SettingDefinitionItem, SettingTextControl, debounce } from 'obsidian';
import type VisitHistoryPlugin from '../main';
import {
  DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES,
  DEFAULT_IDLE_TIMEOUT_SECONDS,
  DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD,
  DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON,
  IdleTimeoutSeconds,
  MIN_IDLE_TIMEOUT_SECONDS,
  MinFocusSecondsToRecord,
} from '../settings';
import type { DocIdBackfillResult, DocIdBackfillService } from '../core/service/docId/DocIdBackfillService';
import type { UserNotifier } from '../core/util/userComm/UserNotifier';
import { ConfirmModal } from './ConfirmModal';
import {
  AttentionTagRule,
  DEFAULT_ATTENTION_TAGS,
  DEFAULT_INNER_ATTENTION_TAGS,
  DEFAULT_SQUARE_ATTENTION_TAGS,
} from '../viewModel/AttentionTagRule';
import {
  AttentionMarkerColor,
  DEFAULT_INNER_ATTENTION_RING_COLOR,
  DEFAULT_OUTER_ATTENTION_RING_COLOR,
  DEFAULT_SQUARE_ATTENTION_COLOR,
} from '../viewModel/AttentionMarkerColor';

/** Settings keys of the attention-marker tag lists — stored as lists, each edited as one text field. */
const ATTENTION_TAG_LIST_KEYS = ['attentionTags', 'innerAttentionTags', 'squareAttentionTags'] as const;
type AttentionTagListKey = (typeof ATTENTION_TAG_LIST_KEYS)[number];
/** Settings keys of the attention-marker colors (`#rrggbb`). */
const ATTENTION_MARKER_COLOR_KEYS = ['attentionRingColor', 'innerAttentionRingColor', 'squareAttentionColor'] as const;
type AttentionMarkerColorKey = (typeof ATTENTION_MARKER_COLOR_KEYS)[number];
/** Coalesces per-keystroke edits of the tag fields into one heatmap re-read. */
const HEATMAP_REFRESH_DEBOUNCE_MS = 500;

/**
 * The plugin's settings tab (Settings → Visit History): persisted settings
 * (see src/settings.ts) plus one-off actions.
 *
 * Renders declaratively on Obsidian 1.13+ (via getSettingDefinitions(), so the
 * settings appear in the built-in settings search) and imperatively (display())
 * as the pre-1.13 fallback. Both representations share the copy constants and
 * the shared IdleTimeoutSeconds.isValid predicate (src/settings.ts) so they
 * can never drift.
 */
export class VisitHistorySettingTab extends PluginSettingTab {
  private static readonly IDLE_TIMEOUT_NAME = 'Idle timeout (seconds)';
  private static readonly IDLE_TIMEOUT_DESC =
    'Seconds without any interaction before the focused note is '
    + 'treated as idle: its visit-duration session is closed, ending at '
    + `the last interaction. Minimum ${MIN_IDLE_TIMEOUT_SECONDS}; `
    + `default ${DEFAULT_IDLE_TIMEOUT_SECONDS} (3 minutes). `
    + 'Applies immediately.';
  private static readonly IDLE_TIMEOUT_ERROR =
    `Enter a whole number ≥ ${MIN_IDLE_TIMEOUT_SECONDS}.`;
  private static readonly MIN_FOCUS_NAME = 'Minimum focus time (seconds)';
  private static readonly MIN_FOCUS_DESC =
    'A focus session shorter than this is not recorded anywhere — no visit '
    + 'history and no heatmap last-visit bump — so quick in-and-out jumps into '
    + `a note are not counted. Set to 0 to record everything. Default `
    + `${DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD}. Applies immediately.`;
  private static readonly MIN_FOCUS_ERROR =
    'Enter a whole number ≥ 0 (0 records everything).';
  private static readonly FOLLOW_FOLDER_NOTES_NAME = 'Heatmap follows folder notes';
  private static readonly FOLLOW_FOLDER_NOTES_DESC =
    'When you open a folder note — a note named like its folder, inside it '
    + '(Projects/Projects.md) or next to it (Projects.md beside Projects) — '
    + 'open heatmaps drill into that folder.';
  private static readonly STATUS_BAR_BUTTON_NAME = 'Show heatmap button in status bar';
  private static readonly STATUS_BAR_BUTTON_DESC =
    'A button in the status bar opens the heatmap at the folder you last '
    + 'viewed in any heatmap. Desktop only: the mobile apps have no status bar.';
  private static readonly ATTENTION_MARKERS_HEADING = 'Heatmap attention markers';
  private static readonly OUTER_RING_TAGS_NAME = 'Outer ring tags';
  private static readonly OUTER_RING_TAGS_DESC =
    'Notes with any of these tags get a ring on their heatmap tile. '
    + 'Separate tags with commas; the # is optional. Leave empty to show no outer ring.';
  private static readonly OUTER_RING_COLOR_NAME = 'Outer ring color';
  private static readonly OUTER_RING_COLOR_DESC = 'Color of the outer ring.';
  private static readonly INNER_RING_TAGS_NAME = 'Inner ring tags';
  private static readonly INNER_RING_TAGS_DESC =
    'Notes with any of these tags get a smaller ring inside the outer one '
    + '(shown with or without the outer ring). Separate tags with commas; '
    + 'the # is optional. Leave empty to show no inner ring.';
  private static readonly INNER_RING_COLOR_NAME = 'Inner ring color';
  private static readonly INNER_RING_COLOR_DESC = 'Color of the inner ring.';
  private static readonly SQUARE_TAGS_NAME = 'Square tags';
  private static readonly SQUARE_TAGS_DESC =
    'Notes with any of these tags get a filled square behind the rings '
    + '(shown with or without rings). Separate tags with commas; '
    + 'the # is optional. Leave empty to show no square.';
  private static readonly SQUARE_COLOR_NAME = 'Square color';
  private static readonly SQUARE_COLOR_DESC = 'Color of the square.';
  private static readonly BACKFILL_HEADING = 'File modifying actions';
  // "ids" not "'id' field": the sentence-case lint rule force-uppercases a
  // bare "id" to "ID", which would misrepresent the lowercase key we write.
  private static readonly BACKFILL_NAME = 'Add ids to all eligible files';
  private static readonly BACKFILL_DESC =
    'Assigns a persistent doc id to every markdown, canvas, and '
    + 'excalidraw.md file that does not already have one — the same id '
    + 'normally assigned when a file is opened.';
  private static readonly BACKFILL_BUTTON_LABEL = 'Add ids';

  private readonly refreshOpenHeatmapsSoon = debounce(
    () => this.visitHistoryPlugin.refreshOpenHeatmaps(), HEATMAP_REFRESH_DEBOUNCE_MS, true);
  /** Raw tag-list text as last typed, per field (see tagListDisplayText). */
  private readonly lastTypedTagListText = new Map<AttentionTagListKey, string>();

  constructor(
    app: App,
    private readonly visitHistoryPlugin: VisitHistoryPlugin,
    private readonly docIdBackfillService: DocIdBackfillService,
    private readonly userNotifier: UserNotifier,
  ) {
    super(app, visitHistoryPlugin);
  }

  /**
   * Declarative settings (Obsidian 1.13+): rendered from this AND indexed for
   * settings search. When non-empty, Obsidian does NOT call display().
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        name: VisitHistorySettingTab.IDLE_TIMEOUT_NAME,
        desc: VisitHistorySettingTab.IDLE_TIMEOUT_DESC,
        control: {
          type: 'number',
          key: 'idleTimeoutSeconds',
          defaultValue: DEFAULT_IDLE_TIMEOUT_SECONDS,
          min: MIN_IDLE_TIMEOUT_SECONDS,
          step: 1,
          placeholder: String(DEFAULT_IDLE_TIMEOUT_SECONDS),
          // Mirrors display()'s silent reject, but surfaces an inline error
          // (invalid input is not persisted either way).
          validate: (value) => IdleTimeoutSeconds.isValid(value)
            ? undefined
            : VisitHistorySettingTab.IDLE_TIMEOUT_ERROR,
        },
      },
      {
        name: VisitHistorySettingTab.MIN_FOCUS_NAME,
        desc: VisitHistorySettingTab.MIN_FOCUS_DESC,
        control: {
          type: 'number',
          key: 'minFocusSecondsToRecord',
          defaultValue: DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD,
          min: 0,
          step: 1,
          placeholder: String(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD),
          // Mirrors display()'s silent reject, but surfaces an inline error
          // (invalid input is not persisted either way).
          validate: (value) => MinFocusSecondsToRecord.isValid(value)
            ? undefined
            : VisitHistorySettingTab.MIN_FOCUS_ERROR,
        },
      },
      {
        name: VisitHistorySettingTab.FOLLOW_FOLDER_NOTES_NAME,
        desc: VisitHistorySettingTab.FOLLOW_FOLDER_NOTES_DESC,
        control: {
          type: 'toggle',
          key: 'heatmapFollowsFolderNotes',
          defaultValue: DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES,
        },
      },
      {
        name: VisitHistorySettingTab.STATUS_BAR_BUTTON_NAME,
        desc: VisitHistorySettingTab.STATUS_BAR_BUTTON_DESC,
        control: {
          type: 'toggle',
          key: 'showHeatmapStatusBarButton',
          defaultValue: DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON,
        },
      },
      {
        type: 'group',
        heading: VisitHistorySettingTab.ATTENTION_MARKERS_HEADING,
        items: [
          {
            name: VisitHistorySettingTab.OUTER_RING_TAGS_NAME,
            desc: VisitHistorySettingTab.OUTER_RING_TAGS_DESC,
            control: VisitHistorySettingTab.tagListControl('attentionTags', DEFAULT_ATTENTION_TAGS),
          },
          {
            name: VisitHistorySettingTab.OUTER_RING_COLOR_NAME,
            desc: VisitHistorySettingTab.OUTER_RING_COLOR_DESC,
            control: { type: 'color', key: 'attentionRingColor', defaultValue: DEFAULT_OUTER_ATTENTION_RING_COLOR },
          },
          {
            name: VisitHistorySettingTab.INNER_RING_TAGS_NAME,
            desc: VisitHistorySettingTab.INNER_RING_TAGS_DESC,
            control: VisitHistorySettingTab.tagListControl('innerAttentionTags', DEFAULT_INNER_ATTENTION_TAGS),
          },
          {
            name: VisitHistorySettingTab.INNER_RING_COLOR_NAME,
            desc: VisitHistorySettingTab.INNER_RING_COLOR_DESC,
            control: { type: 'color', key: 'innerAttentionRingColor', defaultValue: DEFAULT_INNER_ATTENTION_RING_COLOR },
          },
          {
            name: VisitHistorySettingTab.SQUARE_TAGS_NAME,
            desc: VisitHistorySettingTab.SQUARE_TAGS_DESC,
            control: VisitHistorySettingTab.tagListControl('squareAttentionTags', DEFAULT_SQUARE_ATTENTION_TAGS),
          },
          {
            name: VisitHistorySettingTab.SQUARE_COLOR_NAME,
            desc: VisitHistorySettingTab.SQUARE_COLOR_DESC,
            control: { type: 'color', key: 'squareAttentionColor', defaultValue: DEFAULT_SQUARE_ATTENTION_COLOR },
          },
        ],
      },
      {
        type: 'group',
        heading: VisitHistorySettingTab.BACKFILL_HEADING,
        items: [
          {
            name: VisitHistorySettingTab.BACKFILL_NAME,
            desc: VisitHistorySettingTab.BACKFILL_DESC,
            // No declarative button control exists — use the imperative render
            // escape hatch to reuse the exact ConfirmModal + backfill flow.
            render: (setting) => {
              setting.addButton(btn => btn
                .setButtonText(VisitHistorySettingTab.BACKFILL_BUTTON_LABEL)
                .onClick(() => this.confirmAndRunDocIdBackfill()));
            },
          },
        ],
      },
    ];
  }

  /** A tag-list text field: read/written as text via get/setControlValue (stored as a list). */
  private static tagListControl(key: AttentionTagListKey, defaults: readonly string[]): SettingTextControl {
    return {
      type: 'text',
      key,
      defaultValue: AttentionTagRule.format(defaults),
      placeholder: AttentionTagRule.format(defaults),
    };
  }

  /**
   * Read a declarative control value from the plugin settings (the documented
   * default), except the attention tag lists: stored as lists, shown as text.
   */
  getControlValue(key: string): unknown {
    if (VisitHistorySettingTab.isAttentionTagListKey(key)) {
      return this.tagListDisplayText(key);
    }
    // Boundary: Obsidian's declarative contract is generic (string key) over our typed settings.
    return (this.visitHistoryPlugin.settings as unknown as Record<string, unknown>)[key];
  }

  /**
   * Persist a declarative control value through the plugin's own save path
   * (single, explicit save; live-applied because the config seam reads the
   * settings live; saveSettings applies the status bar button). Key-generic for
   * `idleTimeoutSeconds`, `minFocusSecondsToRecord`, `heatmapFollowsFolderNotes`,
   * `showHeatmapStatusBarButton`; the attention tag
   * lists are parsed from text, and they and the marker colors re-render open heatmaps.
   */
  async setControlValue(key: string, value: unknown): Promise<void> {
    if (VisitHistorySettingTab.isAttentionTagListKey(key)) {
      await this.saveTagListText(key, typeof value === 'string' ? value : '');
      return;
    }
    if (VisitHistorySettingTab.isAttentionMarkerColorKey(key)) {
      await this.saveMarkerColor(key, value);
      return;
    }
    // Boundary: Obsidian's declarative persistence contract is generic
    // (string key / unknown value) over our typed settings object.
    (this.visitHistoryPlugin.settings as unknown as Record<string, unknown>)[key] = value;
    await this.visitHistoryPlugin.saveSettings();
  }

  private static isAttentionTagListKey(key: string): key is AttentionTagListKey {
    return (ATTENTION_TAG_LIST_KEYS as readonly string[]).includes(key);
  }

  private static isAttentionMarkerColorKey(key: string): key is AttentionMarkerColorKey {
    return (ATTENTION_MARKER_COLOR_KEYS as readonly string[]).includes(key);
  }

  /** Text field → canonical tag list → persisted; open heatmaps re-render (debounced). */
  private async saveTagListText(key: AttentionTagListKey, text: string): Promise<void> {
    this.lastTypedTagListText.set(key, text);
    this.visitHistoryPlugin.settings[key] = AttentionTagRule.parse(text);
    await this.visitHistoryPlugin.saveSettings();
    this.refreshOpenHeatmapsSoon();
  }

  /** A `#rrggbb` color → persisted; open heatmaps re-render. Anything else is not persisted. */
  private async saveMarkerColor(key: AttentionMarkerColorKey, value: unknown): Promise<void> {
    if (!AttentionMarkerColor.isValid(value)) return;
    this.visitHistoryPlugin.settings[key] = value.toLowerCase();
    await this.visitHistoryPlugin.saveSettings();
    this.refreshOpenHeatmapsSoon();
  }

  /**
   * The text the user last typed when it still means the stored list, else
   * the canonical form. WHY: if Obsidian re-reads the control after each
   * keystroke save, returning the canonical form would eat a trailing ","
   * mid-typing and block entering a second tag.
   */
  private tagListDisplayText(key: AttentionTagListKey): string {
    const stored = this.visitHistoryPlugin.settings[key];
    const typed = this.lastTypedTagListText.get(key);
    if (typed !== undefined && AttentionTagRule.format(AttentionTagRule.parse(typed)) === AttentionTagRule.format(stored)) {
      return typed;
    }
    return AttentionTagRule.format(stored);
  }

  /** Imperative fallback for Obsidian < 1.13 (not called on 1.13+). */
  display(): void {
    this.containerEl.empty();

    this.displayIdleTimeoutSetting();
    this.displayMinFocusSetting();
    this.displayFollowFolderNotesSetting();
    this.displayStatusBarButtonSetting();

    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.ATTENTION_MARKERS_HEADING)
      .setHeading();
    this.displayTagListSetting(
      'attentionTags', VisitHistorySettingTab.OUTER_RING_TAGS_NAME,
      VisitHistorySettingTab.OUTER_RING_TAGS_DESC, DEFAULT_ATTENTION_TAGS);
    this.displayMarkerColorSetting(
      'attentionRingColor', VisitHistorySettingTab.OUTER_RING_COLOR_NAME, VisitHistorySettingTab.OUTER_RING_COLOR_DESC);
    this.displayTagListSetting(
      'innerAttentionTags', VisitHistorySettingTab.INNER_RING_TAGS_NAME,
      VisitHistorySettingTab.INNER_RING_TAGS_DESC, DEFAULT_INNER_ATTENTION_TAGS);
    this.displayMarkerColorSetting(
      'innerAttentionRingColor', VisitHistorySettingTab.INNER_RING_COLOR_NAME, VisitHistorySettingTab.INNER_RING_COLOR_DESC);
    this.displayTagListSetting(
      'squareAttentionTags', VisitHistorySettingTab.SQUARE_TAGS_NAME,
      VisitHistorySettingTab.SQUARE_TAGS_DESC, DEFAULT_SQUARE_ATTENTION_TAGS);
    this.displayMarkerColorSetting(
      'squareAttentionColor', VisitHistorySettingTab.SQUARE_COLOR_NAME, VisitHistorySettingTab.SQUARE_COLOR_DESC);

    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.BACKFILL_HEADING)
      .setHeading();

    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.BACKFILL_NAME)
      .setDesc(VisitHistorySettingTab.BACKFILL_DESC)
      .addButton(btn => btn
        .setButtonText(VisitHistorySettingTab.BACKFILL_BUTTON_LABEL)
        .onClick(() => this.confirmAndRunDocIdBackfill()));
  }

  private displayIdleTimeoutSetting(): void {
    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.IDLE_TIMEOUT_NAME)
      .setDesc(VisitHistorySettingTab.IDLE_TIMEOUT_DESC)
      .addText(text => text
        .setPlaceholder(String(DEFAULT_IDLE_TIMEOUT_SECONDS))
        .setValue(String(this.visitHistoryPlugin.settings.idleTimeoutSeconds))
        .onChange(async (value) => {
          const seconds = Number(value);
          // Invalid/too-small input is simply not persisted — the previous
          // valid value stays in effect (and reappears when the tab reopens).
          if (!IdleTimeoutSeconds.isValid(seconds)) {
            return;
          }
          this.visitHistoryPlugin.settings.idleTimeoutSeconds = seconds;
          await this.visitHistoryPlugin.saveSettings();
        }));
  }

  private displayMinFocusSetting(): void {
    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.MIN_FOCUS_NAME)
      .setDesc(VisitHistorySettingTab.MIN_FOCUS_DESC)
      .addText(text => text
        .setPlaceholder(String(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD))
        .setValue(String(this.visitHistoryPlugin.settings.minFocusSecondsToRecord))
        .onChange(async (value) => {
          const seconds = Number(value);
          // Invalid input is simply not persisted — the previous valid value
          // stays in effect (and reappears when the tab reopens).
          if (!MinFocusSecondsToRecord.isValid(seconds)) {
            return;
          }
          this.visitHistoryPlugin.settings.minFocusSecondsToRecord = seconds;
          await this.visitHistoryPlugin.saveSettings();
        }));
  }

  private displayFollowFolderNotesSetting(): void {
    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.FOLLOW_FOLDER_NOTES_NAME)
      .setDesc(VisitHistorySettingTab.FOLLOW_FOLDER_NOTES_DESC)
      .addToggle(toggle => toggle
        .setValue(this.visitHistoryPlugin.settings.heatmapFollowsFolderNotes)
        .onChange(async (value) => {
          this.visitHistoryPlugin.settings.heatmapFollowsFolderNotes = value;
          await this.visitHistoryPlugin.saveSettings();
        }));
  }

  private displayStatusBarButtonSetting(): void {
    new Setting(this.containerEl)
      .setName(VisitHistorySettingTab.STATUS_BAR_BUTTON_NAME)
      .setDesc(VisitHistorySettingTab.STATUS_BAR_BUTTON_DESC)
      .addToggle(toggle => toggle
        .setValue(this.visitHistoryPlugin.settings.showHeatmapStatusBarButton)
        .onChange(async (value) => {
          this.visitHistoryPlugin.settings.showHeatmapStatusBarButton = value;
          await this.visitHistoryPlugin.saveSettings();
        }));
  }

  private displayTagListSetting(key: AttentionTagListKey, name: string, desc: string, defaults: readonly string[]): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addText(text => text
        .setPlaceholder(AttentionTagRule.format(defaults))
        .setValue(AttentionTagRule.format(this.visitHistoryPlugin.settings[key]))
        .onChange(value => this.saveTagListText(key, value)));
  }

  private displayMarkerColorSetting(key: AttentionMarkerColorKey, name: string, desc: string): void {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(desc)
      .addColorPicker(picker => picker
        .setValue(this.visitHistoryPlugin.settings[key])
        .onChange(value => this.saveMarkerColor(key, value)));
  }

  private confirmAndRunDocIdBackfill(): void {
    new ConfirmModal(this.app, {
      title: "Add 'id' field to all eligible files",
      body: "This will add an 'id' field to all eligible files (markdown, "
        + 'canvas, excalidraw.md) in your vault that do not already have one. '
        + 'Files are modified in place and this cannot be undone. Continue?',
      ctaLabel: 'Add ids',
      onConfirm: () => {
        void this.runDocIdBackfill();
      },
    }).open();
  }

  private async runDocIdBackfill(): Promise<void> {
    this.userNotifier.showInfo('Adding ids to eligible files…');
    const result = await this.docIdBackfillService.backfillAll();
    this.notifyBackfillOutcome(result);
  }

  private notifyBackfillOutcome(result: DocIdBackfillResult): void {
    const failedCount = result.failedPaths.length;
    if (failedCount > 0) {
      this.userNotifier.showError(
        `Added ids: ${result.eligibleFileCount - failedCount} files OK, `
        + `${failedCount} failed (see developer console).`);
      return;
    }
    this.userNotifier.showInfo(`Done — ${result.eligibleFileCount} eligible files now have an id.`);
  }
}
