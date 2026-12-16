import { Plugin, setIcon, setTooltip } from 'obsidian';
import { LastHeatmapFolderStore } from '../viewModel/LastHeatmapFolderStore';
import { HeatmapStatusBarLabel } from '../viewModel/HeatmapStatusBarLabel';

/** CSS hook for the status-bar heatmap button (also used by e2e). */
export const CSS_CLASS_HEATMAP_STATUS_BAR_BUTTON = 'vault-heatmap-status-bar-button';

/**
 * Obsidian boundary: the status-bar button that opens the heatmap at the
 * folder last viewed in any heatmap. Thin by design (no DOM in unit tests):
 * the label rule is {@link HeatmapStatusBarLabel}, the open/reveal decision
 * lives in main.ts.
 *
 * The item is created ONCE and only shown/hidden afterwards — re-adding a
 * status bar item per toggle would pile up unload callbacks on the plugin.
 * Obsidian removes the item on plugin unload. Desktop only: the mobile
 * apps have no status bar.
 */
export class HeatmapStatusBarButton {
  private readonly itemEl: HTMLElement;

  constructor(
    plugin: Plugin,
    private readonly lastFolderStore: LastHeatmapFolderStore,
    private readonly isShown: () => boolean,
    onClick: () => void,
  ) {
    this.itemEl = plugin.addStatusBarItem();
    this.itemEl.addClass('mod-clickable', CSS_CLASS_HEATMAP_STATUS_BAR_BUTTON);
    setIcon(this.itemEl, 'layout-grid');
    plugin.registerDomEvent(this.itemEl, 'click', onClick);
    plugin.register(this.lastFolderStore.onChange(() => this.updateLabel()));
    this.updateLabel();
    this.syncVisibility();
  }

  /** Shows or hides the button per the live setting (called after each settings save). */
  syncVisibility(): void {
    this.itemEl.toggle(this.isShown());
  }

  private updateLabel(): void {
    setTooltip(this.itemEl, HeatmapStatusBarLabel.forFolder(this.lastFolderStore.get()), { placement: 'top' });
  }
}
