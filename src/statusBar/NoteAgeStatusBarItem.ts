import { MarkdownView, Plugin, TAbstractFile, TFile, setTooltip } from 'obsidian';
import type { VisitHistoryApi } from '../api/VisitHistoryApi';
import { NoteAgeLabel } from '../viewModel/NoteAgeLabel';
import { ReadableTextColor } from '../viewModel/ReadableTextColor';

/** CSS hook for the status-bar note-age item (also used by e2e). */
export const CSS_CLASS_NOTE_AGE_STATUS_BAR_ITEM = 'vh-note-age-status-bar-item';
/** Set while the item carries the note's heatmap color (styles.css reads the vars below). */
const CSS_CLASS_COLORED = 'mod-heat-colored';
const CSS_VAR_BACKGROUND = '--vh-note-age-bg';
const CSS_VAR_TEXT = '--vh-note-age-fg';

/** Ages ("3m ago") drift while a note stays open; one minute is their resolution. */
const AGE_REFRESH_INTERVAL_MS = 60 * 1000;

/**
 * Obsidian boundary: status-bar text with the ACTIVE markdown note's last
 * modified + created ages (exact times on hover). Hidden when the active
 * view is not a markdown note. Texts live in {@link NoteAgeLabel}.
 *
 * Background = the note's heatmap tile color under the LIVE heatmap settings,
 * via the public API's `getFileColorV1` (the one color owner) — re-read when
 * those inputs change (`onChangeV1`). No data for the active field (e.g. never
 * visited) → no background, like the heatmap's dimmed tile.
 *
 * Times are the file-system stamps (`TFile.stat`) — a sync tool that rewrites
 * files resets them (accepted ceiling; the heatmap's clustered-times banner +
 * "Restore modified times from git" are the repair path). Desktop only: the
 * mobile apps have no status bar.
 */
export class NoteAgeStatusBarItem {
  private readonly itemEl: HTMLElement;
  /** Latest-wins guard: a slower, older color read must not overwrite a newer one. */
  private colorRequestSeq = 0;

  constructor(
    private readonly plugin: Plugin,
    private readonly colorSource: Pick<VisitHistoryApi, 'getFileColorV1' | 'onChangeV1'>,
  ) {
    this.itemEl = plugin.addStatusBarItem();
    this.itemEl.addClass(CSS_CLASS_NOTE_AGE_STATUS_BAR_ITEM);
    const workspace = plugin.app.workspace;
    plugin.registerEvent(workspace.on('active-leaf-change', () => this.update()));
    plugin.registerEvent(workspace.on('file-open', () => this.update()));
    plugin.registerEvent(plugin.app.vault.on('modify', file => this.updateIfActive(file)));
    plugin.registerEvent(plugin.app.vault.on('rename', file => this.updateIfActive(file)));
    plugin.register(colorSource.onChangeV1(() => this.update()));
    plugin.registerInterval(window.setInterval(() => this.update(), AGE_REFRESH_INTERVAL_MS));
    this.update();
  }

  private updateIfActive(file: TAbstractFile): void {
    if (file === this.activeNote()) this.update();
  }

  private update(): void {
    const note = this.activeNote();
    if (note === undefined) {
      this.itemEl.hide();
      return;
    }
    this.itemEl.setText(NoteAgeLabel.text(note.stat, Date.now()));
    setTooltip(this.itemEl, NoteAgeLabel.tooltip(note.stat), { placement: 'top' });
    this.itemEl.show();
    void this.updateColor(note.path);
  }

  private async updateColor(path: string): Promise<void> {
    const seq = ++this.colorRequestSeq;
    const color = await this.colorSource.getFileColorV1(path);
    if (seq !== this.colorRequestSeq) return;
    const fill = color?.hasData === true ? color.fill : undefined;
    this.itemEl.toggleClass(CSS_CLASS_COLORED, fill !== undefined);
    if (fill !== undefined) {
      this.itemEl.setCssProps({ [CSS_VAR_BACKGROUND]: fill, [CSS_VAR_TEXT]: ReadableTextColor.on(fill) });
    }
  }

  private activeNote(): TFile | undefined {
    return this.plugin.app.workspace.getActiveViewOfType(MarkdownView)?.file ?? undefined;
  }
}
