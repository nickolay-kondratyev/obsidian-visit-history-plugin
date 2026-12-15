// An open heatmap remembers the folder it is drilled into across an app reload: the drill
// position is saved in the leaf's view state (workspace.json) and restored on reload.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CMD_OPEN_VAULT_HEATMAP, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1200, height: 800 } as const;
const PARENT_FOLDER = 'Projects';
const DRILLED_FOLDER = `${PARENT_FOLDER}/Alpha`;
// A folder note: opening it drills the heatmap into DRILLED_FOLDER (heatmap follows folder notes).
const DRILLED_FOLDER_NOTE = `${DRILLED_FOLDER}/Alpha.md`;
const HEATMAP_CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const BACK_BUTTON = '.vault-heatmap-view .breadcrumb-back';
const WORKSPACE_JSON = join('.obsidian', 'workspace.json');
const LAYOUT_SAVE_TIMEOUT_MS = 15_000;

let h: ObsidianHarness | undefined;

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

/**
 * GIVEN the vault-level heatmap drilled into DRILLED_FOLDER, with that drill saved to
 * workspace.json; WHEN the app reloads and the heatmap tab is shown again.
 */
async function drillSaveReloadAndRevealHeatmap(): Promise<ObsidianHarness> {
  const harness = await ObsidianHarness.launch({
    idleTimeoutSeconds: HIGH_IDLE_SECONDS,
    minFocusSecondsToRecord: 0,
    seedFiles: [
      { path: DRILLED_FOLDER_NOTE, content: 'folder note' },
      { path: `${DRILLED_FOLDER}/Note.md`, content: 'note' },
      { path: `${PARENT_FOLDER}/Other.md`, content: 'other note' },
    ],
  });
  await harness.trustVaultAuthor(); // its modal would cover the heatmap
  await harness.page.setViewportSize(VIEWPORT); // the headless window boots too small to lay out
  await harness.runCommand(CMD_OPEN_VAULT_HEATMAP);
  await harness.waitForActiveViewType(VIEW_TYPE_HEATMAP);
  // The view type is set before the heatmap's async first render; until it renders, it
  // does not follow folder notes yet.
  await harness.page.locator(HEATMAP_CANVAS).waitFor();
  // Drill in: open the folder note in a NEW tab, so the heatmap leaf stays open.
  await harness.page.evaluate(async (p) => {
    const file = window.app.vault.getAbstractFileByPath(p);
    if (!file) throw new Error(`file not found in vault: ${p}`);
    await window.app.workspace.getLeaf(true).openFile(file);
  }, DRILLED_FOLDER_NOTE);
  await expect(harness.page.locator(BREADCRUMB)).toHaveText(`/${DRILLED_FOLDER}`);
  // Obsidian saves the layout debounced — wait for the drill to land on disk.
  await expect.poll(() => savedLayoutHasDrill(harness, DRILLED_FOLDER), { timeout: LAYOUT_SAVE_TIMEOUT_MS }).toBe(true);

  await harness.reloadApp();
  // Background tabs load lazily after a reload — reveal the heatmap tab.
  await harness.page.evaluate(async (type) => {
    const leaf = window.app.workspace.getLeavesOfType(type)[0];
    if (!leaf) throw new Error(`no leaf of type ${type} after reload`);
    await window.app.workspace.revealLeaf(leaf);
  }, VIEW_TYPE_HEATMAP);
  return harness;
}

test.describe('heatmap remembers the drilled-in folder across reload', () => {
  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should still show the drilled-in folder WHEN the app reloads', async () => {
    h = await drillSaveReloadAndRevealHeatmap();

    // THEN the heatmap is still drilled into that folder
    await expect(h.page.locator(BREADCRUMB)).toHaveText(`/${DRILLED_FOLDER}`);
  });

  test('should go up to the parent folder WHEN back is clicked after the reload', async () => {
    h = await drillSaveReloadAndRevealHeatmap();
    await expect(h.page.locator(BREADCRUMB)).toHaveText(`/${DRILLED_FOLDER}`);

    // WHEN back is clicked
    await h.page.locator(BACK_BUTTON).click();

    // THEN the heatmap shows the parent folder
    await expect(h.page.locator(BREADCRUMB)).toHaveText(`/${PARENT_FOLDER}`);
  });
});
