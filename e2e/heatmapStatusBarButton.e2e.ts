// The status-bar heatmap button reopens the heatmap at the folder last viewed in any
// heatmap: it reveals a heatmap already showing that folder, else opens a new one there.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CMD_OPEN_VAULT_HEATMAP, PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1200, height: 800 } as const;
const DRILLED_FOLDER = 'Projects/Alpha';
// A folder note: opening it drills the heatmap into DRILLED_FOLDER (heatmap follows folder notes).
const DRILLED_FOLDER_NOTE = `${DRILLED_FOLDER}/Alpha.md`;
const HEATMAP_CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const STATUS_BAR_BUTTON = '.status-bar .vault-heatmap-status-bar-button';
const WORKSPACE_JSON = join('.obsidian', 'workspace.json');
const LAYOUT_SAVE_TIMEOUT_MS = 15_000;

let h: ObsidianHarness | undefined;

/**
 * GIVEN the vault-level heatmap drilled into DRILLED_FOLDER, with the folder note open
 * in a new ACTIVE tab (the status bar is hidden only while a heatmap is active).
 */
async function drillIntoFolderThenOpenNote(): Promise<ObsidianHarness> {
  const harness = await ObsidianHarness.launch({
    idleTimeoutSeconds: HIGH_IDLE_SECONDS,
    minFocusSecondsToRecord: 0,
    showHeatmapStatusBarButton: true,
    seedFiles: [
      { path: DRILLED_FOLDER_NOTE, content: 'folder note' },
      { path: `${DRILLED_FOLDER}/Note.md`, content: 'note' },
      { path: 'Projects/Other.md', content: 'other note' },
    ],
  });
  await harness.trustVaultAuthor(); // its modal would cover the status bar
  await harness.page.setViewportSize(VIEWPORT); // the headless window boots too small to lay out
  await harness.runCommand(CMD_OPEN_VAULT_HEATMAP);
  await harness.waitForActiveViewType(VIEW_TYPE_HEATMAP);
  // Until its first render the heatmap does not follow folder notes yet.
  await harness.page.locator(HEATMAP_CANVAS).waitFor();
  await harness.page.evaluate(async (p) => {
    const file = window.app.vault.getAbstractFileByPath(p);
    if (!file) throw new Error(`file not found in vault: ${p}`);
    await window.app.workspace.getLeaf(true).openFile(file);
  }, DRILLED_FOLDER_NOTE);
  await harness.waitForActiveViewType('markdown');
  // The button's tooltip names the remembered folder once the drill is reported.
  await expect(harness.page.locator(STATUS_BAR_BUTTON)).toHaveAttribute('aria-label', `Open heatmap: ${DRILLED_FOLDER}`);
  return harness;
}

/** Whether workspace.json on disk holds a heatmap leaf drilled into `folderPath`. */
function savedLayoutHasDrill(harness: ObsidianHarness, folderPath: string): boolean {
  try {
    // Re-serialized compactly so the match does not depend on Obsidian's indentation.
    const layout = JSON.stringify(JSON.parse(readFileSync(join(harness.vaultDir, WORKSPACE_JSON), 'utf8')));
    return layout.includes(`"currentFolderPath":${JSON.stringify(folderPath)}`);
  } catch {
    return false; // not written yet (or caught mid-write)
  }
}

function heatmapLeafCount(harness: ObsidianHarness): Promise<number> {
  return harness.page.evaluate((type) => window.app.workspace.getLeavesOfType(type).length, VIEW_TYPE_HEATMAP);
}

test.describe('status bar heatmap button', () => {
  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should open a new heatmap at the last viewed folder WHEN no heatmap is open', async () => {
    h = await drillIntoFolderThenOpenNote();
    await h.page.evaluate((type) => {
      for (const leaf of window.app.workspace.getLeavesOfType(type)) leaf.detach();
    }, VIEW_TYPE_HEATMAP);

    // WHEN the status bar button is clicked
    await h.page.locator(STATUS_BAR_BUTTON).click();

    // THEN a heatmap opens at that folder
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    await expect(h.page.locator(BREADCRUMB)).toHaveText(`/${DRILLED_FOLDER}`);
  });

  test('should reveal the open heatmap (no duplicate) WHEN it already shows the last viewed folder', async () => {
    h = await drillIntoFolderThenOpenNote();

    // WHEN the status bar button is clicked
    await h.page.locator(STATUS_BAR_BUTTON).click();
    // (the reveal also activates it)
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);

    // THEN the existing heatmap is revealed instead of a second one opening
    expect(await heatmapLeafCount(h)).toBe(1);
  });

  test('should reveal the restored heatmap (no duplicate) WHEN it is a deferred background tab after reload', async () => {
    h = await drillIntoFolderThenOpenNote();
    await expect.poll(() => savedLayoutHasDrill(h!, DRILLED_FOLDER), { timeout: LAYOUT_SAVE_TIMEOUT_MS }).toBe(true);
    // GIVEN a reload: the heatmap tab is restored in the background as a deferred leaf
    await h.reloadApp();

    // WHEN the status bar button is clicked
    await h.page.locator(STATUS_BAR_BUTTON).click();
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);

    // THEN the restored heatmap is revealed instead of a second one opening
    expect(await heatmapLeafCount(h)).toBe(1);
  });

  test('should sit left of every other status bar item', async () => {
    h = await drillIntoFolderThenOpenNote();

    // WHEN the visible status bar items are measured
    const isLeftmost = await h.page.evaluate((selector) => {
      const button = document.querySelector(selector);
      if (!button) throw new Error('status bar button not found');
      const buttonLeft = button.getBoundingClientRect().left;
      return Array.from(document.querySelectorAll('.status-bar > *'))
        .filter((el) => el !== button && el.getBoundingClientRect().width > 0)
        .every((el) => el.getBoundingClientRect().left > buttonLeft);
    }, STATUS_BAR_BUTTON);

    // THEN the heatmap button is the leftmost one
    expect(isLeftmost).toBe(true);
  });

  test('should hide the button WHEN the setting is turned off', async () => {
    h = await drillIntoFolderThenOpenNote();

    // WHEN the setting is turned off (the settings tab persists through saveSettings)
    await h.page.evaluate(async (pluginId) => {
      const plugin = window.app.plugins.getPlugin(pluginId) as unknown as {
        settings: { showHeatmapStatusBarButton: boolean };
        saveSettings(): Promise<void>;
      };
      plugin.settings.showHeatmapStatusBarButton = false;
      await plugin.saveSettings();
    }, PLUGIN_ID);

    // THEN the button is hidden without a reload
    await expect(h.page.locator(STATUS_BAR_BUTTON)).toBeHidden();
  });
});
