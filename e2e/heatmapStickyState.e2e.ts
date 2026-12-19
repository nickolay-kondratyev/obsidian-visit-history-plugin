// Closing the heatmap tab and reopening it keeps the previous view state: the
// folder choice (vault-scoped last-folder store), the filter terms and the
// config panel settings (sticky in settings.heatmap).
import { expect, test, type Page } from '@playwright/test';
import { CMD_OPEN_VAULT_HEATMAP, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1280, height: 800 } as const;
const FOLDER = 'Projects';
const FILTER_TERM = 'alpha';
const CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const BACK_BUTTON = '.vault-heatmap-view .breadcrumb-back';
const FILTER_CHIP_TEXT = '.vault-heatmap-view .filter-chip-text';
const CONFIG_BUTTON = '.vault-heatmap-view button[title="Configure heatmap"]';
const HIDE_EMPTY_CHECKBOX = '.vault-heatmap-view #config .cfg-check input[type="checkbox"]';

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
      { path: `${FOLDER}/Alpha.md`, content: 'alpha note' },
      { path: `${FOLDER}/Beta.md`, content: 'beta note' },
      { path: 'Root.md', content: 'root note' },
    ],
  });
  await launched.trustVaultAuthor(); // its modal would intercept clicks on the heatmap
  await launched.page.setViewportSize(VIEWPORT);
  return launched;
}

async function openHeatmap(): Promise<void> {
  await h!.runCommand(CMD_OPEN_VAULT_HEATMAP);
  await h!.waitForActiveViewType(VIEW_TYPE_HEATMAP);
  await page().locator(CANVAS).waitFor();
}

async function closeAllHeatmaps(): Promise<void> {
  await page().evaluate((type) => {
    for (const leaf of window.app.workspace.getLeavesOfType(type)) leaf.detach();
  }, VIEW_TYPE_HEATMAP);
  await expect
    .poll(() => page().evaluate((type) => window.app.workspace.getLeavesOfType(type).length, VIEW_TYPE_HEATMAP))
    .toBe(0);
}

async function drillIntoFolder(): Promise<void> {
  const folder = page().locator('.vault-heatmap-view .folder-node--interactive', {
    hasText: FOLDER.toUpperCase(),
  });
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

async function toggleHideEmptyFiles(): Promise<void> {
  await page().locator(CONFIG_BUTTON).click();
  const checkbox = page().locator(HIDE_EMPTY_CHECKBOX);
  await checkbox.check();
  await expect(checkbox).toBeChecked();
  await page().locator(CONFIG_BUTTON).click(); // close the panel
}

test.describe('heatmap keeps its view state across close and reopen', () => {
  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should restore the drilled folder, filter and config WHEN reopened after close', async () => {
    // GIVEN a heatmap drilled into FOLDER, filtered, with a config change
    h = await launch();
    await openHeatmap();
    await drillIntoFolder();
    await addPathFilter(FILTER_TERM);
    await toggleHideEmptyFiles();

    // WHEN the heatmap tab is closed and reopened from the vault-level command
    await closeAllHeatmaps();
    await openHeatmap();

    // THEN the previous folder, filter and config are still in place
    await expect(page().locator(BREADCRUMB)).toHaveText(`/${FOLDER}`);
    await expect(page().locator(FILTER_CHIP_TEXT)).toHaveText([FILTER_TERM]);
    await page().locator(CONFIG_BUTTON).click();
    await expect(page().locator(HIDE_EMPTY_CHECKBOX)).toBeChecked();
  });

  test('should reopen at the vault root WHEN the view was at the root at close', async () => {
    // GIVEN a heatmap drilled into FOLDER, then backed out to the vault root
    h = await launch();
    await openHeatmap();
    await drillIntoFolder();
    await page().locator(BACK_BUTTON).click();
    await expect(page().locator(BREADCRUMB)).toHaveCount(0);

    // WHEN the heatmap tab is closed and reopened
    await closeAllHeatmaps();
    await openHeatmap();

    // THEN it reopens at the vault root (the old folder is not restored)
    await expect(page().locator(BREADCRUMB)).toHaveCount(0);
  });
});
