// Heatmap attention marker: a note tagged with an OUTER-ring tag (default
// #decision / #action) gets an orange donut on its tile, one tagged with an
// INNER-ring tag (default #wait) gets a smaller magenta ring in the donut's
// hole — both when it has both; a SQUARE-tag note (default #fail / #failure)
// gets a red square drawn behind any rings; an untagged note gets none. Editing the tags
// or ring colors in Settings → Visit History re-renders the open heatmap
// without reopening it. Screenshots (dark + light theme, plus the
// settings row) go to the git-ignored .out/ for human review; placement and
// sizing rules are unit-tested in TileLabelLayout / AttentionTagRule.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness, type SeedFile } from './obsidianHarness';

const ROOT_FOLDER = 'attention';
// run-e2e.sh cd's to the repo root before invoking Playwright, so cwd IS the repo root.
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_DARK = join(SCREENSHOT_DIR, 'heatmap-attention-marker-dark.png');
const SCREENSHOT_LIGHT = join(SCREENSHOT_DIR, 'heatmap-attention-marker-light.png');
const SCREENSHOT_SETTING = join(SCREENSHOT_DIR, 'settings-attention-tags.png');
const SCREENSHOT_SETTING_COLORS = join(SCREENSHOT_DIR, 'settings-attention-ring-colors.png');
const VIEWPORT = { width: 1280, height: 800 } as const;
/** Must match VisitHistorySettingTab.OUTER_RING_TAGS_NAME. */
const SETTING_NAME = 'Outer ring tags';
/** Must match VisitHistorySettingTab.INNER_RING_COLOR_NAME. */
const INNER_COLOR_SETTING_NAME = 'Inner ring color';
/** Must match DEFAULT_INNER_ATTENTION_RING_COLOR. */
const DEFAULT_INNER_COLOR = '#e040fb';
const PICKED_INNER_COLOR = '#22cc44';

const DECISION_NOTE_PATH = `${ROOT_FOLDER}/Decision log.md`;
const PLAIN_NOTE_PATH = `${ROOT_FOLDER}/Plain note.md`;
const WAIT_NOTE_PATH = `${ROOT_FOLDER}/Waiting on vendor.md`;
const BOTH_NOTE_PATH = `${ROOT_FOLDER}/Decision pending.md`;
const FAIL_NOTE_PATH = `${ROOT_FOLDER}/Failed rollout.md`;
const FAILED_DECISION_NOTE_PATH = `${ROOT_FOLDER}/Failed decision.md`;
/** Must match DEFAULT_SQUARE_ATTENTION_COLOR. */
const DEFAULT_SQUARE_COLOR = '#e53935';
const BIG_BYTES = 20_000;
const SMALL_BYTES_STEP = 700;
/** Spreads modified times so the screenshots show the marker over the whole heat gradient. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const AGE_STEP_DAYS = 3;

function note(frontmatterTags: readonly string[], inline: string, bytes: number): string {
  const frontmatter = frontmatterTags.length > 0
    ? `---\ntags:\n${frontmatterTags.map((t) => `  - ${t}`).join('\n')}\n---\n`
    : '';
  return `${frontmatter}${inline}\n${'x'.repeat(bytes)}\n`;
}

function seedFiles(): SeedFile[] {
  const files: SeedFile[] = [
    { path: DECISION_NOTE_PATH, content: note(['decision'], '', BIG_BYTES) },
    // #idea is NOT an attention tag by default — the live-settings test adds it.
    { path: PLAIN_NOTE_PATH, content: note(['idea'], '', BIG_BYTES) },
    { path: WAIT_NOTE_PATH, content: note(['wait'], '', BIG_BYTES) },
    { path: BOTH_NOTE_PATH, content: note(['decision', 'wait'], '', BIG_BYTES) },
    { path: FAIL_NOTE_PATH, content: note(['fail'], '', BIG_BYTES) },
    { path: FAILED_DECISION_NOTE_PATH, content: note(['decision', 'failure'], '', BIG_BYTES) },
  ];
  // Mixed small tiles for the screenshots: inline + case-different attention tags.
  for (let i = 0; i < 24; i++) {
    const inline = i % 4 === 0 ? 'Next step #Action' : i % 5 === 0 ? 'Chose B #decision #wait' : i % 7 === 0 ? 'Blocked #Wait' : i % 6 === 0 ? 'Broke #Fail' : '';
    files.push({
      path: `${ROOT_FOLDER}/Note ${i}.md`,
      content: note([], inline, SMALL_BYTES_STEP * ((i % 8) + 1)),
      mtimeMs: Date.now() - i * AGE_STEP_DAYS * MS_PER_DAY,
    });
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

test.describe('heatmap attention marker', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap opened on a folder with a #decision note and an untagged-for-attention note.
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

  function markerOn(path: string): Locator {
    return page().locator(`.vault-heatmap-view [data-path="${path}"] [data-attention-marker]`);
  }

  function ringOn(path: string, ring: 'outer' | 'inner'): Locator {
    return page().locator(`.vault-heatmap-view [data-path="${path}"] [data-attention-ring="${ring}"]`);
  }

  function squareOn(path: string): Locator {
    return page().locator(`.vault-heatmap-view [data-path="${path}"] [data-attention-square]`);
  }

  async function openPluginSettings(): Promise<void> {
    await page().evaluate((pluginId) => {
      window.app.setting.open();
      window.app.setting.openTabById(pluginId);
    }, PLUGIN_ID);
  }

  test('should show the donut on a #decision tile (screenshots dark + light in .out/)', async () => {
    // THEN the #decision note's tile carries the marker
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);

    await setTheme(page(), 'dark');
    await page().screenshot({ path: SCREENSHOT_DARK });
    await setTheme(page(), 'light');
    await page().screenshot({ path: SCREENSHOT_LIGHT });
  });

  test('should not show the donut on a tile without an attention tag', async () => {
    // GIVEN the heatmap has rendered its markers
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);
    // THEN the plain note's tile has none
    await expect(markerOn(PLAIN_NOTE_PATH)).toHaveCount(0);
  });

  test('should re-render the open heatmap when the attention tags are edited in Settings', async () => {
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);

    // WHEN the user replaces the tags with "idea" in Settings → Visit History
    await openPluginSettings();
    const input = page().locator('.setting-item', { hasText: SETTING_NAME }).locator('input');
    await input.fill('idea');
    await page().screenshot({ path: SCREENSHOT_SETTING });
    await page().evaluate(() => window.app.setting.close());

    // THEN the marker moves to the #idea note
    await expect(markerOn(PLAIN_NOTE_PATH)).toHaveCount(1);
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(0);
  });

  test('should show only the inner ring on a #wait tile', async () => {
    await expect(ringOn(WAIT_NOTE_PATH, 'inner')).toHaveCount(1);
    await expect(ringOn(WAIT_NOTE_PATH, 'outer')).toHaveCount(0);
  });

  test('should show both rings on a #decision #wait tile', async () => {
    await expect(ringOn(BOTH_NOTE_PATH, 'outer')).toHaveCount(1);
    await expect(ringOn(BOTH_NOTE_PATH, 'inner')).toHaveCount(1);
  });

  test('should re-color the open heatmap when the inner ring color is picked in Settings', async () => {
    const innerStroke = ringOn(WAIT_NOTE_PATH, 'inner').locator('.leaf-node__attention-marker-ring');
    await expect(innerStroke).toHaveAttribute('stroke', DEFAULT_INNER_COLOR);

    // WHEN the user picks another inner ring color
    await openPluginSettings();
    const picker = page().locator('.setting-item', { hasText: INNER_COLOR_SETTING_NAME }).locator('input[type="color"]');
    await picker.fill(PICKED_INNER_COLOR);
    await page().screenshot({ path: SCREENSHOT_SETTING_COLORS });
    await page().evaluate(() => window.app.setting.close());

    // THEN the inner ring takes it
    await expect(innerStroke).toHaveAttribute('stroke', PICKED_INNER_COLOR);
  });

  test('should show a red square on a #fail tile', async () => {
    await expect(squareOn(FAIL_NOTE_PATH)).toHaveAttribute('fill', DEFAULT_SQUARE_COLOR);
  });

  test('should draw the square behind the ring on a #decision #failure tile', async () => {
    // GIVEN both the square and the outer ring are rendered
    await expect(squareOn(FAILED_DECISION_NOTE_PATH)).toHaveCount(1);
    await expect(ringOn(FAILED_DECISION_NOTE_PATH, 'outer')).toHaveCount(1);

    // WHEN reading the marker's paint (DOM) order
    const order = await page()
      .locator(`.vault-heatmap-view [data-path="${FAILED_DECISION_NOTE_PATH}"] [data-attention-marker] > *`)
      .evaluateAll((els) => els.map((el) => (el.hasAttribute('data-attention-square') ? 'square' : el.getAttribute('data-attention-ring'))));

    // THEN the square comes first, so the ring paints over it
    expect(order).toEqual(['square', 'outer']);
  });
});
