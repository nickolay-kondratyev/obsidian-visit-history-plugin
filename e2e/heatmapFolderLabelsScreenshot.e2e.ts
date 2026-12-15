// Heatmap folder names: nested folders (top-level headers, deeper headers and a
// collapsed dense folder). The journey assertion is only "folder headers render";
// the real output is a dark + light screenshot pair in the git-ignored .out/ for
// HUMAN review of folder-name readability — pixel/CSS details are deliberately
// not asserted (fitting is unit-tested in TileLabelLayout).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness, type SeedFile } from './obsidianHarness';

const ROOT_FOLDER = 'folder-readability';
// run-e2e.sh cd's to the repo root before invoking Playwright, so cwd IS the repo root.
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_DARK = join(SCREENSHOT_DIR, 'heatmap-folder-labels-dark.png');
const SCREENSHOT_LIGHT = join(SCREENSHOT_DIR, 'heatmap-folder-labels-light.png');
const VIEWPORT = { width: 1280, height: 800 } as const;

/** Top-level folder → its sub-folders (each gets a handful of notes). */
const FOLDERS: Readonly<Record<string, readonly string[]>> = {
  Projects: ['Website redesign', 'Mobile app', 'Data platform migration'],
  Areas: ['Health', 'Finance', 'Home'],
  Resources: ['Books', 'Articles and papers'],
  Journal: ['2026'],
};
const ANCHOR_HEADER = 'PROJECTS';
/** Enough tiny notes in one sub-folder that it collapses into a single dense-folder tile. */
const DENSE_FOLDER = `${ROOT_FOLDER}/Resources/Clippings inbox`;
const DENSE_NOTE_COUNT = 200;
const NOTES_PER_FOLDER = 5;
const BYTES_STEP = 900;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function seedFiles(): SeedFile[] {
  const files: SeedFile[] = [];
  let seed = 0;
  for (const [top, subs] of Object.entries(FOLDERS)) {
    for (const sub of subs) {
      for (let i = 0; i < NOTES_PER_FOLDER; i++) {
        seed += 1;
        files.push({
          path: `${ROOT_FOLDER}/${top}/${sub}/Note ${i}.md`,
          content: 'x'.repeat(BYTES_STEP * ((seed % 7) + 1)),
          mtimeMs: Date.now() - (seed % 40) * 2 * MS_PER_DAY,
        });
      }
    }
  }
  for (let i = 0; i < DENSE_NOTE_COUNT; i++) {
    files.push({ path: `${DENSE_FOLDER}/Clip ${i}.md`, content: 'x' });
  }
  return files;
}

/** Swaps Obsidian's body theme class (the harness boots in light) — enough for theme-var-driven CSS. */
async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate((t) => {
    document.body.classList.remove('theme-dark', 'theme-light');
    document.body.classList.add(`theme-${t}`);
  }, theme);
}

test.describe('heatmap folder labels', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap opened on a folder tree with nested + dense folders.
  test.beforeEach(async () => {
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: seedFiles(),
    });
    await h.trustVaultAuthor(); // its modal would cover the screenshot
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

  test('should render folder headers (dark + light screenshots in .out/)', async () => {
    const header = page().locator('.vault-heatmap-view .folder-node__label', { hasText: ANCHOR_HEADER });

    await expect(header.first()).toBeVisible();

    await setTheme(page(), 'dark');
    await page().screenshot({ path: SCREENSHOT_DARK });
    await setTheme(page(), 'light');
    await page().screenshot({ path: SCREENSHOT_LIGHT });
  });
});
