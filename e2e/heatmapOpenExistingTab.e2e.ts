// "Open vault heatmap" (command / ribbon) reveals an already-open heatmap tab instead
// of opening another one — keeping that tab's drill, filter and zoom. Folder-targeted
// heatmaps are revealed too.
import { expect, test, type Page } from '@playwright/test';
import { CMD_OPEN_VAULT_HEATMAP, PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1280, height: 800 } as const;
const FOLDER = 'Projects';
const FILTER_TERM = 'alpha';
// @visx/zoom scales ×1.1 per wheel-up event.
const ZOOM_WHEEL_DELTA_PX = -400;
const ZOOM_WHEEL_STEPS = 3;
const MARK_ATTR = 'data-e2e-heatmap-leaf';

const CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const FILTER_CHIP_TEXT = '.vault-heatmap-view .filter-chip-text';

let h: ObsidianHarness | undefined;

function page(): Page {
  if (!h) throw new Error('harness accessed outside a test');
  return h.page;
}

async function launch(): Promise<ObsidianHarness> {
  const launched = await ObsidianHarness.launch({
    idleTimeoutSeconds: HIGH_IDLE_SECONDS,
    minFocusSecondsToRecord: 0,
    seedFiles: [
      { path: `${FOLDER}/Alpha/Note.md`, content: 'alpha note' },
      { path: `${FOLDER}/Beta.md`, content: 'beta note' },
      { path: 'Root.md', content: 'root note' },
    ],
  });
  await launched.trustVaultAuthor(); // its modal would intercept clicks on the heatmap
  await launched.page.setViewportSize(VIEWPORT);
  return launched;
}

async function heatmapLeafCount(): Promise<number> {
  return page().evaluate((type) => window.app.workspace.getLeavesOfType(type).length, VIEW_TYPE_HEATMAP);
}

async function markHeatmapLeaf(): Promise<void> {
  await page().evaluate(([type, attr]) => {
    const leaf = window.app.workspace.getLeavesOfType(type)[0];
    if (!leaf) throw new Error(`no leaf of type ${type}`);
    leaf.containerEl.setAttribute(attr, '1');
  }, [VIEW_TYPE_HEATMAP, MARK_ATTR] as const);
}

/** Whether the marked heatmap leaf is the ACTIVE leaf. */
async function markedLeafIsActive(): Promise<boolean> {
  return page().evaluate((attr) => {
    let active = false;
    window.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.containerEl.hasAttribute(attr)) {
        active = leaf === window.app.workspace.activeLeaf;
      }
    });
    return active;
  }, MARK_ATTR);
}

/** Opens a root note in a NEW active tab — the heatmap tab stays open in the background. */
async function openRootNoteInNewTab(): Promise<void> {
  await page().evaluate(async () => {
    const file = window.app.vault.getAbstractFileByPath('Root.md');
    if (!file) throw new Error('Root.md not found in vault');
    await window.app.workspace.getLeaf(true).openFile(file);
  });
  await h?.waitForActiveViewType('markdown');
}

async function drillIntoFolder(): Promise<void> {
  const folder = page().locator('.vault-heatmap-view .folder-node--interactive', { hasText: FOLDER.toUpperCase() });
  await folder.first().click({ position: { x: 12, y: 8 } });
  await expect(page().locator(BREADCRUMB)).toHaveText(`/${FOLDER}`);
}

async function addPathFilter(term: string): Promise<void> {
  await page().locator('.vault-heatmap-view button[title="Filter files"]').click();
  const input = page().locator('.vault-heatmap-view input[aria-label="Filter term"]');
  await input.fill(term);
  await input.press('Enter');
  await expect(page().locator(FILTER_CHIP_TEXT)).toHaveText([term]);
}

async function zoomIn(): Promise<void> {
  const canvas = page().locator(CANVAS);
  const box = await canvas.boundingBox();
  if (!box) throw new Error('heatmap canvas has no bounding box');
  await page().mouse.move(box.x + box.width / 3, box.y + box.height / 3);
  for (let i = 0; i < ZOOM_WHEEL_STEPS; i++) await page().mouse.wheel(0, ZOOM_WHEEL_DELTA_PX);
  await expect(canvas.locator(':scope > g')).not.toHaveAttribute('transform', /matrix\(1, 0, 0, 1, 0, 0\)/);
}

test.describe('open vault heatmap reveals an existing heatmap tab', () => {
  test.beforeEach(async () => {
    h = await launch();
  });

  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should reveal the open tab and keep its drill, filter and zoom WHEN the command runs', async () => {
    // GIVEN the heatmap drilled into FOLDER, filtered and zoomed, in the background
    await h!.runCommand(CMD_OPEN_VAULT_HEATMAP);
    await h!.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    await page().locator(CANVAS).waitFor();
    await drillIntoFolder();
    await addPathFilter(FILTER_TERM);
    await zoomIn();
    const zoomTransform = await page().locator(`${CANVAS} > g`).getAttribute('transform');
    await markHeatmapLeaf();
    await openRootNoteInNewTab();

    // WHEN "Open vault heatmap" runs
    await h!.runCommand(CMD_OPEN_VAULT_HEATMAP);

    // THEN the existing heatmap tab is revealed, still drilled, filtered and zoomed
    await h!.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    expect(await markedLeafIsActive()).toBe(true);
    expect(await heatmapLeafCount()).toBe(1);
    await expect(page().locator(BREADCRUMB)).toHaveText(`/${FOLDER}`);
    await expect(page().locator(FILTER_CHIP_TEXT)).toHaveText([FILTER_TERM]);
    expect(await page().locator(`${CANVAS} > g`).getAttribute('transform')).toBe(zoomTransform);
  });

  test('should reveal a folder-targeted heatmap tab WHEN the command runs', async () => {
    // GIVEN a folder-targeted heatmap in the background
    await page().evaluate(
      async ([viewType, folderPath, pluginId]) => {
        if (!window.app.plugins.plugins[pluginId]) throw new Error('plugin not loaded');
        await window.app.workspace.getLeaf(true).setViewState({
          type: viewType,
          active: true,
          state: { folderPath },
        });
      },
      [VIEW_TYPE_HEATMAP, FOLDER, PLUGIN_ID] as const,
    );
    await h!.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    await page().locator(CANVAS).waitFor();
    await expect(page().locator(BREADCRUMB)).toHaveText(`/${FOLDER}`);
    await markHeatmapLeaf();
    await openRootNoteInNewTab();

    // WHEN "Open vault heatmap" runs
    await h!.runCommand(CMD_OPEN_VAULT_HEATMAP);

    // THEN the folder-targeted tab is revealed instead of a vault-level duplicate opening
    await h!.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    expect(await markedLeafIsActive()).toBe(true);
    expect(await heatmapLeafCount()).toBe(1);
    await expect(page().locator(BREADCRUMB)).toHaveText(`/${FOLDER}`);
  });
});
