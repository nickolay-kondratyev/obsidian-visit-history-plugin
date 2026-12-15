// Heatmap "Hide empty files" option: a frontmatter-only note disappears from the treemap
// when the option is on, and reappears once the note gets body text (metadataCache
// 'changed' refresh). Also writes a screenshot of the open config panel to the
// git-ignored .out/ for HUMAN layout review.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const FULL_NOTE_PATH = 'hide-empty/Full.md';
const EMPTY_NOTE_PATH = 'hide-empty/FrontmatterOnly.md';
const EMPTY_CANVAS_PATH = 'hide-empty/Blank.canvas';
const CANVAS_WITH_CARD = JSON.stringify({ nodes: [{ id: 'n1', type: 'text', text: 'hi', x: 0, y: 0, width: 100, height: 60 }], edges: [] });
const CONFIG_BUTTON_TITLE = 'Configure heatmap';
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_PANEL = join(SCREENSHOT_DIR, 'heatmap-config-hide-empty-files.png');
const SCREENSHOT_NOTICE = join(SCREENSHOT_DIR, 'heatmap-header-empty-files-hidden.png');
const VIEWPORT = { width: 1280, height: 800 } as const;

test.describe('heatmap hide empty files', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap over a full note and a frontmatter-only note, config panel open.
  test.beforeEach(async () => {
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: [
        { path: FULL_NOTE_PATH, content: 'some body text\n' },
        { path: EMPTY_NOTE_PATH, content: '---\nstatus: draft\n---\n\n' },
        { path: EMPTY_CANVAS_PATH, content: '' },
      ],
    });
    await h.trustVaultAuthor(); // its modal would intercept clicks on the heatmap
    await h.page.setViewportSize(VIEWPORT);
    await h.page.evaluate(
      async ([viewType, pluginId]) => {
        if (!window.app.plugins.plugins[pluginId]) throw new Error('plugin not loaded');
        await window.app.workspace.getLeaf(true).setViewState({ type: viewType, active: true });
      },
      [VIEW_TYPE_HEATMAP, PLUGIN_ID] as const,
    );
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    await h.page.locator(`.vault-heatmap-view #header button[title="${CONFIG_BUTTON_TITLE}"]`).click();
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  function page(): Page {
    if (!h) throw new Error('harness accessed outside a test (beforeEach did not run)');
    return h.page;
  }

  function tile(path: string) {
    return page().locator(`.vault-heatmap-view [data-path="${path}"]`);
  }

  function emptyHiddenNotice() {
    return page().locator('.vault-heatmap-view #header .hdr-empty-hidden-banner');
  }

  function hideEmptyCheckbox() {
    return page().locator('.vault-heatmap-view #config.open label', { hasText: 'Hide empty files' }).locator('input');
  }

  test('should hide a frontmatter-only note WHEN the option is turned on', async () => {
    await expect(tile(EMPTY_NOTE_PATH)).toHaveCount(1);
    await hideEmptyCheckbox().check();
    await expect(tile(EMPTY_NOTE_PATH)).toHaveCount(0);
    await page().screenshot({ path: SCREENSHOT_PANEL });
  });

  test('should show a hidden empty note again WHEN it gets body text', async () => {
    await hideEmptyCheckbox().check();
    await expect(tile(EMPTY_NOTE_PATH)).toHaveCount(0);

    await page().evaluate(async (path) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.process(file, data => `${data}now with text\n`);
    }, EMPTY_NOTE_PATH);

    await expect(tile(EMPTY_NOTE_PATH)).toHaveCount(1);
  });

  test('should show a hidden 0-byte canvas again WHEN it gets content', async () => {
    await hideEmptyCheckbox().check();
    await expect(tile(EMPTY_CANVAS_PATH)).toHaveCount(0);

    // Canvases get no metadataCache 'changed' — only the vault 'modify' refresh can reveal it.
    await page().evaluate(async ([path, content]) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.process(file, () => content);
    }, [EMPTY_CANVAS_PATH, CANVAS_WITH_CARD] as const);

    await expect(tile(EMPTY_CANVAS_PATH)).toHaveCount(1);
  });

  // Seed: 1 frontmatter-only note + 1 0-byte canvas → 2 hidden.
  test('should show the hidden empty file count in the header WHEN the option is on', async () => {
    await hideEmptyCheckbox().check();
    await page().locator(`.vault-heatmap-view #header button[title="${CONFIG_BUTTON_TITLE}"]`).click(); // close panel
    await expect(emptyHiddenNotice()).toHaveText('2 empty files hidden');
    await page().screenshot({ path: SCREENSHOT_NOTICE });
  });

  test('should reveal the empty note and drop the notice WHEN Show is clicked', async () => {
    await hideEmptyCheckbox().check();
    await page().locator('.vault-heatmap-view #header button.hdr-show-empty-btn').click();
    await expect(tile(EMPTY_NOTE_PATH)).toHaveCount(1);
    await expect(emptyHiddenNotice()).toHaveCount(0);
  });
});
