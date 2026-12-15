// Obsidian's Back returns from a note opened in the heatmap to the heatmap, still drilled
// into the same folder: a plain click opens the note IN the heatmap's own tab (the heatmap
// is a navigable view, so it enters that tab's history). A Mod-click / middle-click opens a
// new tab and leaves the heatmap in place (Obsidian's link convention).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1200, height: 800 } as const;
const OPEN_TARGET_FOLDER = 'Projects';
const DRILL_FOLDER_NAME = 'Alpha';
const DRILL_FOLDER = `${OPEN_TARGET_FOLDER}/${DRILL_FOLDER_NAME}`;
/** Large content → a big tile, an easy click target. */
const TARGET_NOTE = `${DRILL_FOLDER}/Target.md`;
const TARGET_BYTES = 40_000;
const HEATMAP_CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const TARGET_TILE = `.vault-heatmap-view svg[data-path="${TARGET_NOTE}"]`;
/** Marks the heatmap's tab (a leaf keeps its container across views) — no private leaf id. */
const LEAF_MARK_ATTR = 'data-e2e-heatmap-leaf';
const WORKSPACE_JSON = join('.obsidian', 'workspace.json');
const LAYOUT_SAVE_TIMEOUT_MS = 15_000;
// Sync pointer: CSS_CLASS_HEATMAP_ACTIVE in src/view/VaultTreemapView.tsx.
const HEATMAP_ACTIVE_BODY_CLASS_RE = /(^|\s)vault-heatmap-active(\s|$)/;
const ELEMENT_WAIT_MS = 15_000;
const CMD_GO_BACK = 'app:go-back';
const CMD_GO_FORWARD = 'app:go-forward';

let h: ObsidianHarness | undefined;

function harness(): ObsidianHarness {
  if (!h) throw new Error('harness accessed outside a test');
  return h;
}

/** GIVEN the heatmap opened on OPEN_TARGET_FOLDER, drilled (by a click) into DRILL_FOLDER. */
async function launchWithDrilledHeatmap(): Promise<ObsidianHarness> {
  const launched = await ObsidianHarness.launch({
    idleTimeoutSeconds: HIGH_IDLE_SECONDS,
    minFocusSecondsToRecord: 0,
    seedFiles: [
      { path: TARGET_NOTE, content: 'x'.repeat(TARGET_BYTES) },
      { path: `${DRILL_FOLDER}/Other.md`, content: 'x'.repeat(4_000) },
      { path: `${OPEN_TARGET_FOLDER}/Beta.md`, content: 'x'.repeat(4_000) },
    ],
  });
  await launched.trustVaultAuthor(); // its modal would intercept the clicks
  await launched.page.setViewportSize(VIEWPORT); // the headless window boots too small to lay out
  await launched.page.evaluate(
    async ([viewType, folderPath, pluginId]) => {
      if (!window.app.plugins.plugins[pluginId]) throw new Error('plugin not loaded');
      await window.app.workspace.getLeaf(true).setViewState({ type: viewType, active: true, state: { folderPath } });
    },
    [VIEW_TYPE_HEATMAP, OPEN_TARGET_FOLDER, PLUGIN_ID] as const,
  );
  await launched.waitForActiveViewType(VIEW_TYPE_HEATMAP);
  await launched.page.locator(HEATMAP_CANVAS).waitFor();
  // Folder headers are drawn upper-case; the header sits outside the file tiles.
  await clickCenter(
    launched.page.locator('.vault-heatmap-view .folder-node__label', { hasText: new RegExp(`^${DRILL_FOLDER_NAME}$`, 'i') }),
  );
  await expect(launched.page.locator(BREADCRUMB)).toHaveText(`/${DRILL_FOLDER}`);
  await markHeatmapLeaf(launched.page);
  return launched;
}

/** Real mouse click at the element's centre (labels are pointer-events: none — the click lands on the tile). */
async function clickCenter(target: Locator, opts: { button?: 'left' | 'middle' } = {}): Promise<void> {
  await target.first().waitFor({ timeout: ELEMENT_WAIT_MS });
  const box = await target.first().boundingBox();
  if (!box) throw new Error('click target has no bounding box');
  await target.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2, opts);
}

async function markHeatmapLeaf(page: Page): Promise<void> {
  await page.evaluate(([type, attr]) => {
    const leaf = window.app.workspace.getLeavesOfType(type)[0];
    if (!leaf) throw new Error(`no leaf of type ${type}`);
    leaf.containerEl.setAttribute(attr, '1');
  }, [VIEW_TYPE_HEATMAP, LEAF_MARK_ATTR] as const);
}

/** What the marked (heatmap's) tab shows now: its view type + file path (if any). */
async function markedLeafShows(page: Page): Promise<{ viewType: string; filePath: string | undefined }> {
  return page.evaluate((attr) => {
    let found: { viewType: string; filePath: string | undefined } | undefined;
    window.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.containerEl.hasAttribute(attr)) {
        found = { viewType: leaf.view.getViewType(), filePath: leaf.view.file?.path };
      }
    });
    if (!found) throw new Error('marked heatmap leaf is gone');
    return found;
  }, LEAF_MARK_ATTR);
}

async function heatmapLeafCount(page: Page): Promise<number> {
  return page.evaluate((type) => window.app.workspace.getLeavesOfType(type).length, VIEW_TYPE_HEATMAP);
}

async function activeFilePath(page: Page): Promise<string | undefined> {
  return page.evaluate(() => window.app.workspace.activeLeaf?.view.file?.path);
}

/** Whether workspace.json on disk holds a heatmap leaf drilled into `folderPath`. */
function savedLayoutHasDrill(launched: ObsidianHarness, folderPath: string): boolean {
  try {
    const layout = JSON.stringify(JSON.parse(readFileSync(join(launched.vaultDir, WORKSPACE_JSON), 'utf8')));
    return layout.includes(`"currentFolderPath":${JSON.stringify(folderPath)}`);
  } catch {
    return false; // not written yet (or caught mid-write)
  }
}

test.describe('heatmap back navigation', () => {
  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should open the note in the heatmap tab, and Back should return to the drilled-in heatmap', async () => {
    h = await launchWithDrilledHeatmap();
    const page = harness().page;

    // WHEN a file tile is clicked
    await clickCenter(page.locator(TARGET_TILE));

    // THEN the note replaced the heatmap in the SAME tab
    await expect.poll(() => markedLeafShows(page)).toEqual({ viewType: 'markdown', filePath: TARGET_NOTE });

    // WHEN Back
    await harness().runCommand(CMD_GO_BACK);

    // THEN that tab shows the heatmap again, still drilled into the folder
    await expect.poll(async () => (await markedLeafShows(page)).viewType).toBe(VIEW_TYPE_HEATMAP);
    await expect(page.locator(BREADCRUMB)).toHaveText(`/${DRILL_FOLDER}`);

    // WHEN Forward
    await harness().runCommand(CMD_GO_FORWARD);

    // THEN the note is back in that tab
    await expect.poll(() => markedLeafShows(page)).toEqual({ viewType: 'markdown', filePath: TARGET_NOTE });
  });

  test('should show the status bar on the opened note and hide it again on Back', async () => {
    h = await launchWithDrilledHeatmap();
    const page = harness().page;
    const body = page.locator('body');
    // Switch to another tab and back: headless Obsidian fires no active-leaf-change for the
    // heatmap's initial open (observed on 1.12.7), so the class is not set until a switch.
    await page.evaluate((type) => {
      const ws = window.app.workspace;
      const heatmapLeaf = ws.getLeavesOfType(type)[0];
      if (!heatmapLeaf) throw new Error(`no leaf of type ${type}`);
      ws.setActiveLeaf(ws.getLeaf(true), { focus: true });
      ws.setActiveLeaf(heatmapLeaf, { focus: true });
    }, VIEW_TYPE_HEATMAP);
    await expect(body).toHaveClass(HEATMAP_ACTIVE_BODY_CLASS_RE);

    // WHEN a file tile is clicked (the note replaces the heatmap in its tab)
    await clickCenter(page.locator(TARGET_TILE));

    // THEN the heatmap-active body class (hides the status bar) is gone
    await expect(body).not.toHaveClass(HEATMAP_ACTIVE_BODY_CLASS_RE);

    // WHEN Back
    await harness().runCommand(CMD_GO_BACK);

    // THEN it is back
    await expect(body).toHaveClass(HEATMAP_ACTIVE_BODY_CLASS_RE);
  });

  test('should open the note in a new tab and keep the heatmap WHEN Mod-clicked', async () => {
    h = await launchWithDrilledHeatmap();
    const page = harness().page;

    // WHEN a file tile is Ctrl-clicked (Mod on Linux)
    await page.keyboard.down('Control');
    await clickCenter(page.locator(TARGET_TILE));
    await page.keyboard.up('Control');

    // THEN the note opened elsewhere, and the heatmap tab still shows the heatmap
    await expect.poll(() => activeFilePath(page)).toBe(TARGET_NOTE);
    expect(await markedLeafShows(page)).toEqual({ viewType: VIEW_TYPE_HEATMAP, filePath: undefined });
  });

  test('should open the note in a new tab and keep the heatmap WHEN middle-clicked', async () => {
    h = await launchWithDrilledHeatmap();
    const page = harness().page;

    // WHEN a file tile is middle-clicked
    await clickCenter(page.locator(TARGET_TILE), { button: 'middle' });

    // THEN a markdown tab shows the note, and the heatmap tab still shows the heatmap
    await expect
      .poll(() => page.evaluate((p) => window.app.workspace.getLeavesOfType('markdown').some((l) => l.view.file?.path === p), TARGET_NOTE))
      .toBe(true);
    expect(await heatmapLeafCount(page)).toBe(1);
  });

  test('should return to the drilled-in heatmap on Back WHEN the heatmap was restored by a reload', async () => {
    h = await launchWithDrilledHeatmap();
    // Obsidian saves the layout debounced — wait for the drill to land on disk.
    await expect
      .poll(() => savedLayoutHasDrill(harness(), DRILL_FOLDER), { timeout: LAYOUT_SAVE_TIMEOUT_MS })
      .toBe(true);
    await harness().reloadApp();
    const page = harness().page;
    // Background tabs load lazily after a reload — reveal the heatmap tab.
    await page.evaluate(async (type) => {
      const leaf = window.app.workspace.getLeavesOfType(type)[0];
      if (!leaf) throw new Error(`no leaf of type ${type} after reload`);
      await window.app.workspace.revealLeaf(leaf);
      window.app.workspace.setActiveLeaf(leaf, { focus: true });
    }, VIEW_TYPE_HEATMAP);
    await expect(page.locator(BREADCRUMB)).toHaveText(`/${DRILL_FOLDER}`);
    await markHeatmapLeaf(page);

    // WHEN a file tile is clicked, then Back
    await clickCenter(page.locator(TARGET_TILE));
    await expect.poll(() => markedLeafShows(page)).toEqual({ viewType: 'markdown', filePath: TARGET_NOTE });
    await harness().runCommand(CMD_GO_BACK);

    // THEN the heatmap is back, still drilled into the folder
    await expect(page.locator(BREADCRUMB)).toHaveText(`/${DRILL_FOLDER}`);
  });
});
