import { Setting, debounce, type SettingDefinitionGroup } from 'obsidian';
import { AttentionTagRule } from '../viewModel/AttentionTagRule';
import { AttentionMarkerColor } from '../viewModel/AttentionMarkerColor';
import {
  AttentionMarkerDefaults,
  AttentionMarkerShapes,
  type AttentionMarkerSetting,
  type AttentionMarkerShape,
} from '../viewModel/AttentionMarkerSetting';

/** The narrow slice of the plugin the section edits — `VisitHistoryPlugin` satisfies it. */
export interface AttentionMarkersSettingsHost {
  readonly settings: { attentionMarkers: AttentionMarkerSetting[] };
  saveSettings(): Promise<void>;
  /** Called (debounced) after edited markers were saved. */
  onAttentionMarkersChanged(): void;
}

/** Re-renders the settings tab after the marker list changed shape (row added/removed). */
export type SettingsRerender = () => void;

/** Coalesces per-keystroke edits of the tag/order fields into one change notification (heatmap re-read + public API subscribers). */
const CHANGE_NOTIFY_DEBOUNCE_MS = 500;
/** CSS hook for a marker row (styles.css) and for e2e. */
const MARKER_ROW_CLASS = 'vh-attention-marker-row';
const REMOVE_ICON = 'trash-2';

/**
 * Settings → Visit History → "Heatmap attention markers": a description row,
 * one row per configured marker (shape dropdown, tags, color, order, remove)
 * in the stored list order, and an "Add marker" row. The SAME rows render on
 * both the declarative (1.13+) and the imperative (< 1.13) path; only the
 * re-render after an add/remove differs (`SettingsRerender`). Every edit saves
 * and notifies the host (open heatmaps re-render); rows never re-sort while editing.
 */
export class AttentionMarkersSettingSection {
  static readonly HEADING = 'Heatmap attention markers';
  static readonly ABOUT_NAME = 'How markers stack';
  static readonly ABOUT_DESC =
    "Notes with any of a marker's tags get its mark on their heatmap tile. "
    + 'When a note matches several markers, the marks nest inside each other: '
    + 'a lower order is further out; equal orders sort alphabetically by tags. '
    + 'A square with a mark inside it is drawn as a frame. Circles are always rings. '
    + 'Separate tags with commas; the # is optional.';
  static readonly ADD_NAME = 'New marker';
  static readonly ADD_DESC = 'Adds a ring with no tags yet, innermost (highest order).';
  static readonly ADD_BUTTON_LABEL = 'Add marker';
  static readonly SHAPE_LABELS: Readonly<Record<AttentionMarkerShape, string>> = {
    circle: 'Circle (ring)',
    square: 'Square',
  };
  static readonly SHAPE_LABEL = 'Shape';
  static readonly TAGS_LABEL = 'Tags';
  static readonly TAGS_PLACEHOLDER = '#tag, #other';
  static readonly ORDER_LABEL = 'Order';
  static readonly ORDER_TOOLTIP = 'Lower order = further out on the tile. Whole number.';
  static readonly REMOVE_TOOLTIP = 'Remove marker';
  static readonly UNDO_REMOVE_BUTTON_LABEL = 'Undo remove';

  private readonly notifyChangedSoon = debounce(
    () => this.host.onAttentionMarkersChanged(), CHANGE_NOTIFY_DEBOUNCE_MS, true);

  /** The last removed marker + its list position, until undone or another remove; in memory only. */
  private lastRemoved: { readonly marker: AttentionMarkerSetting; readonly index: number } | undefined;

  constructor(private readonly host: AttentionMarkersSettingsHost) {}

  /** Declarative group (Obsidian 1.13+). Marker rows use `render` — not indexed by settings search (accepted). */
  definition(rerender: SettingsRerender): SettingDefinitionGroup {
    return {
      type: 'group',
      heading: AttentionMarkersSettingSection.HEADING,
      items: [
        { name: AttentionMarkersSettingSection.ABOUT_NAME, desc: AttentionMarkersSettingSection.ABOUT_DESC },
        ...this.host.settings.attentionMarkers.map((_marker, index) => ({
          name: '',
          render: (setting: Setting) => this.renderMarkerRow(setting, index, rerender),
        })),
        {
          name: AttentionMarkersSettingSection.ADD_NAME,
          desc: AttentionMarkersSettingSection.ADD_DESC,
          render: (setting: Setting) => this.renderAddRow(setting, rerender),
        },
      ],
    };
  }

  /** Imperative fallback (Obsidian < 1.13): the same rows under a heading. */
  display(containerEl: HTMLElement, rerender: SettingsRerender): void {
    new Setting(containerEl).setName(AttentionMarkersSettingSection.HEADING).setHeading();
    new Setting(containerEl)
      .setName(AttentionMarkersSettingSection.ABOUT_NAME)
      .setDesc(AttentionMarkersSettingSection.ABOUT_DESC);
    this.host.settings.attentionMarkers.forEach((_marker, index) => {
      this.renderMarkerRow(new Setting(containerEl), index, rerender);
    });
    const addRow = new Setting(containerEl)
      .setName(AttentionMarkersSettingSection.ADD_NAME)
      .setDesc(AttentionMarkersSettingSection.ADD_DESC);
    this.renderAddRow(addRow, rerender);
  }

  /** Appends a new marker (AttentionMarkerDefaults.newMarker) and saves. */
  async addMarker(): Promise<void> {
    const markers = this.host.settings.attentionMarkers;
    markers.push(AttentionMarkerDefaults.newMarker(markers));
    await this.saveAndNotify();
  }

  /** Removes the marker at `index` (undoable via `undoRemove`) and saves; an out-of-range index is ignored. */
  async removeMarker(index: number): Promise<void> {
    const markers = this.host.settings.attentionMarkers;
    const [removed] = index < 0 ? [] : markers.splice(index, 1);
    if (!removed) return;
    this.lastRemoved = { marker: removed, index };
    await this.saveAndNotify();
  }

  /** Whether a removed marker can be restored. */
  canUndoRemove(): boolean {
    return this.lastRemoved !== undefined;
  }

  /** Puts the last removed marker back at its old position (clamped to the list end) and saves. */
  async undoRemove(): Promise<void> {
    const removed = this.lastRemoved;
    if (!removed) return;
    this.lastRemoved = undefined;
    const markers = this.host.settings.attentionMarkers;
    markers.splice(Math.min(removed.index, markers.length), 0, removed.marker);
    await this.saveAndNotify();
  }

  async setShape(index: number, shape: string): Promise<void> {
    if (!AttentionMarkerShapes.isShape(shape)) return;
    await this.editMarker(index, marker => { marker.shape = shape; });
  }

  /** Tags text field → canonical list (AttentionTagRule.parse). */
  async setTagsText(index: number, text: string): Promise<void> {
    await this.editMarker(index, marker => { marker.tags = AttentionTagRule.parse(text); });
  }

  /** A `#rrggbb` color → stored lowercased; anything else is not persisted. */
  async setColor(index: number, color: string): Promise<void> {
    if (!AttentionMarkerColor.isValid(color)) return;
    await this.editMarker(index, marker => { marker.color = color.toLowerCase(); });
  }

  /** Order text field → whole number; anything else (incl. empty) is not persisted. */
  async setOrderText(index: number, text: string): Promise<void> {
    const order = Number(text);
    if (text.trim() === '' || !Number.isInteger(order)) return;
    await this.editMarker(index, marker => { marker.order = order; });
  }

  private async editMarker(index: number, edit: (marker: AttentionMarkerSetting) => void): Promise<void> {
    const marker = this.host.settings.attentionMarkers[index];
    if (!marker) return;
    edit(marker);
    await this.saveAndNotify();
  }

  private async saveAndNotify(): Promise<void> {
    await this.host.saveSettings();
    this.notifyChangedSoon();
  }

  /** One marker row: shape, tags, color, order, remove. */
  private renderMarkerRow(setting: Setting, index: number, rerender: SettingsRerender): void {
    const marker = this.host.settings.attentionMarkers[index];
    if (!marker) return;
    // WHY resolve per event, not the render-time index: a remove shifts the list
    // before the re-render lands, so a stale index would hit (or remove) the
    // NEXT marker — e.g. a double-clicked trash icon. A removed marker → -1 → ignored.
    const currentIndex = (): number => this.host.settings.attentionMarkers.indexOf(marker);
    const texts = AttentionMarkersSettingSection;
    setting.settingEl.addClass(MARKER_ROW_CLASS);
    setting
      .addDropdown(dropdown => {
        for (const shape of AttentionMarkerShapes.ALL) dropdown.addOption(shape, texts.SHAPE_LABELS[shape]);
        dropdown.setValue(marker.shape).onChange(value => this.setShape(currentIndex(), value));
        dropdown.selectEl.setAttribute('aria-label', texts.SHAPE_LABEL);
      })
      .addText(text => {
        text
          .setPlaceholder(texts.TAGS_PLACEHOLDER)
          .setValue(AttentionTagRule.format(marker.tags))
          .onChange(value => this.setTagsText(currentIndex(), value));
        text.inputEl.setAttribute('aria-label', texts.TAGS_LABEL);
        text.inputEl.addClass('vh-attention-marker-row__tags');
      })
      .addColorPicker(picker => picker
        .setValue(marker.color)
        .onChange(value => this.setColor(currentIndex(), value)));
    setting.controlEl.createSpan({ text: texts.ORDER_LABEL, cls: 'vh-attention-marker-row__order-label' });
    setting
      .addText(text => {
        text.inputEl.type = 'number';
        text.inputEl.step = '1';
        text
          .setValue(String(marker.order))
          .onChange(value => this.setOrderText(currentIndex(), value));
        text.inputEl.setAttribute('aria-label', texts.ORDER_LABEL);
        text.inputEl.title = texts.ORDER_TOOLTIP;
        text.inputEl.addClass('vh-attention-marker-row__order');
      })
      .addExtraButton(button => button
        .setIcon(REMOVE_ICON)
        .setTooltip(texts.REMOVE_TOOLTIP)
        .onClick(async () => {
          await this.removeMarker(currentIndex());
          rerender();
        }));
  }

  private renderAddRow(setting: Setting, rerender: SettingsRerender): void {
    setting.addButton(button => button
      .setButtonText(AttentionMarkersSettingSection.ADD_BUTTON_LABEL)
      .onClick(async () => {
        await this.addMarker();
        rerender();
      }));
    if (!this.canUndoRemove()) return;
    setting.addButton(button => button
      .setButtonText(AttentionMarkersSettingSection.UNDO_REMOVE_BUTTON_LABEL)
      .onClick(async () => {
        await this.undoRemove();
        rerender();
      }));
  }
}
