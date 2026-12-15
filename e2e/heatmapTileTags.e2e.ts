// Heatmap tile tag line: notes tagged in frontmatter + inline show a smaller
// "#a #b" line under their name when the tile has room. Journey assertions:
// a big tagged tile shows its deduplicated tags, and a tag EDIT shows up
// without reopening the view (metadataCache 'changed' refresh). Screenshots
// go to the git-ignored .out/ for human review of layout (overlap with the
// name / corner label); fitting rules are unit-tested in TagLineFitter /
// TileLabelLayout.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness, type SeedFile } from './obsidianHarness';

const ROOT_FOLDER = 'tagged';
// run-e2e.sh cd's to the repo root before invoking Playwright, so cwd IS the repo root.
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_FITTED = join(SCREENSHOT_DIR, 'heatmap-tile-tags.png');
const SCREENSHOT_ZOOMED = join(SCREENSHOT_DIR, 'heatmap-tile-tags-zoomed.png');
const VIEWPORT = { width: 1280, height: 800 } as const;

const BIG_NOTE_PATH = `${ROOT_FOLDER}/Big project overview.md`;
const BIG_NOTE_BYTES = 40_000;
/** Frontmatter + inline, with a case-different repeat (#Idea / #idea) that must be shown once. */
const BIG_NOTE_BODY = 'This is the overview #idea #research/ml and #todo\n';
const EXPECTED_BIG_TAGS = '#project #Idea #research/ml #todo';
const EDITED_TAG = '#freshly-added';
const BYTES_STEP = 600;
const SIZE_STEPS = 12;
const ZOOM_WHEEL_DELTA_PX = -400;
const ZOOM_WHEEL_STEPS = 12;

const TAG_SETS = [
  ['project', 'idea'],
  ['meeting', 'backend', 'caching', 'performance'],
  ['reading', 'distributed-systems'],
  ['journal'],
  ['finance', 'long-term', 'portfolio', 'rebalancing', 'review'],
  [],
] as const;

function noteWithTags(tags: readonly string[], inline: string, bytes: number): string {
  const frontmatter = tags.length > 0 ? `---\ntags:\n${tags.map((t) => `  - ${t}`).join('\n')}\n---\n` : '';
  return `${frontmatter}${inline}\n${'x'.repeat(bytes)}\n`;
}

function bigNoteContent(): string {
  return `---\ntags: [project, Idea]\n---\n${BIG_NOTE_BODY}${'x'.repeat(BIG_NOTE_BYTES)}\n`;
}

function seedFiles(): SeedFile[] {
  const files: SeedFile[] = [{ path: BIG_NOTE_PATH, content: bigNoteContent() }];
  for (let i = 0; i < 36; i++) {
    const tags = TAG_SETS[i % TAG_SETS.length] ?? [];
    const inline = i % 3 === 0 ? 'Inline #status/active tag' : '';
    files.push({
      path: `${ROOT_FOLDER}/Note number ${i} about things.md`,
      content: noteWithTags(tags, inline, BYTES_STEP * ((i % SIZE_STEPS) + 1)),
    });
  }
  files.push({ path: `${ROOT_FOLDER}/Untagged drawing board.canvas`, content: '{}' });
  return files;
}

async function zoomIn(page: Page): Promise<void> {
  const canvas = page.locator('.vault-heatmap-view #viz > svg');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('heatmap canvas has no bounding box');
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.75);
  for (let i = 0; i < ZOOM_WHEEL_STEPS; i++) await page.mouse.wheel(0, ZOOM_WHEEL_DELTA_PX);
  await expect(canvas.locator(':scope > g')).not.toHaveAttribute('transform', /matrix\(1, 0, 0, 1, 0, 0\)/);
}

test.describe('heatmap tile tags', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap opened on a folder of tagged notes (big + small tiles).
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

  function bigTileTags() {
    return page().locator(`.vault-heatmap-view [data-path="${BIG_NOTE_PATH}"] .leaf-node__tags`);
  }

  test('should show a big tile\'s deduplicated tags under its name (screenshots in .out/)', async () => {
    // THEN the big note's frontmatter + inline tags show once each, in order
    await expect(bigTileTags()).toHaveText(EXPECTED_BIG_TAGS);

    await page().screenshot({ path: SCREENSHOT_FITTED });
    await zoomIn(page());
    await page().screenshot({ path: SCREENSHOT_ZOOMED });
  });

  test('should show a tag edit without reopening the heatmap', async () => {
    await expect(bigTileTags()).toHaveText(EXPECTED_BIG_TAGS);

    // WHEN an inline tag is added to the note
    await page().evaluate(
      async ([path, tag]) => {
        const file = window.app.vault.getFileByPath(path);
        if (!file) throw new Error(`missing ${path}`);
        await window.app.vault.process(file, (text) => text.replace('#todo', `#todo ${tag}`));
      },
      [BIG_NOTE_PATH, EDITED_TAG] as const,
    );

    // THEN the tile's tag line picks it up
    await expect(bigTileTags()).toContainText(EDITED_TAG);
  });
});
