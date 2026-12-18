// Heatmap attention marks on a grouped (collapsed dense-folder) tile: a busy
// folder renders as ONE tile; when any file inside carries an attention tag
// the tile shows that mark (union over its files), so the note is visible
// without drilling in. A grouped folder with no tagged file shows none.
// Union + placement rules are unit-tested (AttentionMarkerRule,
// TileLabelLayout); a dark-theme screenshot goes to the git-ignored .out/.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness, type SeedFile } from './obsidianHarness';

const ROOT_FOLDER = 'grouped-marks';
// run-e2e.sh cd's to the repo root before invoking Playwright, so cwd IS the repo root.
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_DARK = join(SCREENSHOT_DIR, 'heatmap-collapsed-folder-marker-dark.png');
const VIEWPORT = { width: 1280, height: 800 } as const;

const TAGGED_FOLDER = 'Tagged inbox';
const PLAIN_FOLDER = 'Plain inbox';
/** Enough 1-byte notes per folder that, next to the big notes, each folder collapses into one tile. */
const DENSE_NOTE_COUNT = 200;
const BIG_NOTE_COUNT = 6;
const BIG_BYTES = 40_000;

function seedFiles(): SeedFile[] {
  const files: SeedFile[] = [];
  for (let i = 0; i < BIG_NOTE_COUNT; i++) {
    files.push({ path: `${ROOT_FOLDER}/Big note ${i}.md`, content: 'x'.repeat(BIG_BYTES) });
  }
  for (let i = 0; i < DENSE_NOTE_COUNT; i++) {
    files.push({ path: `${ROOT_FOLDER}/${PLAIN_FOLDER}/Clip ${i}.md`, content: 'x' });
    // Exactly one #decision note inside the tagged folder.
    const content = i === 0 ? '---\ntags:\n  - decision\n---\nx' : 'x';
    files.push({ path: `${ROOT_FOLDER}/${TAGGED_FOLDER}/Clip ${i}.md`, content });
  }
  return files;
}

test.describe('heatmap attention marks on grouped folder tiles', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap opened on a folder with two dense sub-folders, one holding a #decision note.
  test.beforeEach(async () => {
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: seedFiles(),
    });
    await h.trustVaultAuthor();
    await h.waitForMarkdownIndexed();
    await h.page.evaluate(() => {
      window.app.workspace.leftSplit.collapse();
      window.app.workspace.rightSplit.collapse();
    });
    await h.page.setViewportSize(VIEWPORT);
    await h.page.evaluate(
      async ([viewType, folderPath, pluginId]) => {
        if (!window.app.plugins.plugins[pluginId]) throw new Error('plugin not loaded');
        await window.app.workspace.getLeaf(true).setViewState({ type: viewType, active: true, state: { folderPath } });
      },
      [VIEW_TYPE_HEATMAP, ROOT_FOLDER, PLUGIN_ID] as const,
    );
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);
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

  function groupedTile(folderName: string): Locator {
    return page().locator(`.vault-heatmap-view .collapsed-folder-node[data-folder-name="${folderName}"]`);
  }

  test('should show the #decision ring on the grouped tile holding a #decision note (screenshot in .out/)', async () => {
    // Precondition: the folder IS grouped, else the ring could come from a file tile.
    await expect(groupedTile(TAGGED_FOLDER)).toHaveCount(1);

    // THEN the grouped tile carries the (default #decision) ring
    await expect(groupedTile(TAGGED_FOLDER).locator('[data-attention-shape="circle"]')).toHaveCount(1);

    await page().evaluate(() => {
      document.body.classList.remove('theme-light');
      document.body.classList.add('theme-dark');
    });
    await page().screenshot({ path: SCREENSHOT_DARK });
  });

  test('should show no mark on a grouped tile without tagged notes', async () => {
    // GIVEN the marks have rendered (the tagged tile has its ring)
    await expect(groupedTile(TAGGED_FOLDER).locator('[data-attention-marker]')).toHaveCount(1);
    await expect(groupedTile(PLAIN_FOLDER)).toHaveCount(1);

    // THEN the plain grouped tile has none
    await expect(groupedTile(PLAIN_FOLDER).locator('[data-attention-marker]')).toHaveCount(0);
  });
});
