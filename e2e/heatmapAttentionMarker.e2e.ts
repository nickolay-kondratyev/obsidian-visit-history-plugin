// Heatmap attention markers with the DEFAULT marker list: #fail square (order 1)
// ⊃ #decision ring (2) ⊃ #wait ring (3). A tagged note's tile shows its matched
// marks nested outermost-first; an untagged note shows none. Every frontmatter
// tag form Obsidian reads (via getAllTags) triggers a marker, as does an inline
// body tag; the forms it does not read (comma string, singular `tag:`) do not.
// Adding a marker / changing a marker's order / color in
// Settings → Visit History re-renders the open heatmap without reopening it.
// Screenshots (dark + light theme, plus the settings section) go to the
// git-ignored .out/ for human review; sorting + geometry rules are unit-tested
// (AttentionMarkerRule, AttentionMarkerLayout). Custom stacks:
// heatmapAttentionMarkerStacking.e2e.ts.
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
const SCREENSHOT_SETTINGS = join(SCREENSHOT_DIR, 'settings-attention-markers.png');
const SCREENSHOT_SETTINGS_DARK = join(SCREENSHOT_DIR, 'settings-attention-markers-dark.png');
const VIEWPORT = { width: 1280, height: 800 } as const;
/** Must match AttentionMarkersSettingSection.ADD_BUTTON_LABEL. */
const ADD_MARKER_BUTTON = 'Add marker';
/** Must match DEFAULT_WAIT_MARKER_COLOR. */
const DEFAULT_WAIT_COLOR = '#e040fb';
/** Must match DEFAULT_FAIL_MARKER_COLOR. */
const DEFAULT_FAIL_COLOR = '#e53935';
const PICKED_WAIT_COLOR = '#22cc44';
/** Settings list position of the default #decision / #wait markers. */
const DECISION_ROW = 1;
const WAIT_ROW = 2;

const DECISION_NOTE_PATH = `${ROOT_FOLDER}/Decision log.md`;
const PLAIN_NOTE_PATH = `${ROOT_FOLDER}/Plain note.md`;
const WAIT_NOTE_PATH = `${ROOT_FOLDER}/Waiting on vendor.md`;
const FAIL_NOTE_PATH = `${ROOT_FOLDER}/Failed rollout.md`;
const FAILED_DECISION_NOTE_PATH = `${ROOT_FOLDER}/Failed decision.md`;
const ALL_THREE_NOTE_PATH = `${ROOT_FOLDER}/Failed decision pending.md`;
const BIG_BYTES = 20_000;
const SMALL_BYTES_STEP = 700;
/** Spreads modified times so the screenshots show the marker over the whole heat gradient. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const AGE_STEP_DAYS = 3;

/**
 * Tag forms Obsidian's getAllTags reads (verified on 1.12.7), each the note's ONLY #decision source.
 * `#` + a single-tag string works: `tags: "#decision"`.
 */
const TAG_FORMS: readonly { readonly form: string; readonly path: string; readonly head: string }[] = [
  { form: 'YAML list', path: `${ROOT_FOLDER}/Form yaml list.md`, head: '---\ntags:\n  - idea\n  - decision\n---\n' },
  { form: 'inline array', path: `${ROOT_FOLDER}/Form inline array.md`, head: '---\ntags: [idea, decision]\n---\n' },
  { form: 'quoted #tag string', path: `${ROOT_FOLDER}/Form quoted hash.md`, head: '---\ntags: "#decision"\n---\n' },
  { form: 'inline body tag', path: `${ROOT_FOLDER}/Form inline body.md`, head: 'Chose option B #decision\n' },
];

/**
 * Tag forms Obsidian 1.12.7's getAllTags does NOT read (no tags at all — the
 * heatmap tile's tag line is empty too), so no marker. Pinned so a change in
 * Obsidian's behavior shows up here. We deliberately follow Obsidian (no own
 * frontmatter parsing): its tag pane and search ignore these forms as well.
 */
const UNREAD_TAG_FORMS: readonly { readonly form: string; readonly path: string; readonly head: string }[] = [
  { form: 'comma string', path: `${ROOT_FOLDER}/Form comma string.md`, head: '---\ntags: idea, decision\n---\n' },
  { form: 'singular tag key', path: `${ROOT_FOLDER}/Form singular tag.md`, head: '---\ntag: decision\n---\n' },
];

function note(frontmatterTags: readonly string[], inline: string, bytes: number): string {
  const frontmatter = frontmatterTags.length > 0
    ? `---\ntags:\n${frontmatterTags.map((t) => `  - ${t}`).join('\n')}\n---\n`
    : '';
  return `${frontmatter}${inline}\n${'x'.repeat(bytes)}\n`;
}

function seedFiles(): SeedFile[] {
  const files: SeedFile[] = [
    { path: DECISION_NOTE_PATH, content: note(['decision'], '', BIG_BYTES) },
    // #idea is NOT an attention tag by default — the add-marker test adds it.
    { path: PLAIN_NOTE_PATH, content: note(['idea'], '', BIG_BYTES) },
    { path: WAIT_NOTE_PATH, content: note(['wait'], '', BIG_BYTES) },
    { path: FAIL_NOTE_PATH, content: note(['fail'], '', BIG_BYTES) },
    { path: FAILED_DECISION_NOTE_PATH, content: note(['decision', 'failure'], '', BIG_BYTES) },
    { path: ALL_THREE_NOTE_PATH, content: note(['decision', 'failure', 'wait'], '', BIG_BYTES * 3) },
    ...[...TAG_FORMS, ...UNREAD_TAG_FORMS].map(({ path, head }) => ({ path, content: `${head}${'x'.repeat(BIG_BYTES)}\n` })),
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

/** A tile's marks by depth: `circle` | `square` (+ `+hole` for a frame), outermost first. */
async function stackOn(page: Page, path: string): Promise<string[]> {
  return page
    .locator(`.vault-heatmap-view [data-path="${path}"] [data-attention-depth]`)
    .evaluateAll((els) => els
      .map((el) => ({
        depth: Number(el.getAttribute('data-attention-depth')),
        label: `${el.getAttribute('data-attention-shape')}${el.hasAttribute('data-attention-square-hole') ? '+hole' : ''}`,
      }))
      .sort((a, b) => a.depth - b.depth)
      .map((mark) => mark.label));
}

test.describe('heatmap attention markers (default list)', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap opened on a folder with tagged notes, default markers.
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

  function markerRow(index: number): Locator {
    return page().locator('.vh-attention-marker-row').nth(index);
  }

  async function openPluginSettings(): Promise<void> {
    await page().evaluate((pluginId) => {
      window.app.setting.open();
      window.app.setting.openTabById(pluginId);
    }, PLUGIN_ID);
  }

  async function closeSettings(): Promise<void> {
    await page().evaluate(() => window.app.setting.close());
  }

  test('should nest square ⊃ ring ⊃ ring on a #fail #decision #wait tile (screenshots dark + light in .out/)', async () => {
    await expect(markerOn(ALL_THREE_NOTE_PATH)).toHaveCount(1);

    expect(await stackOn(page(), ALL_THREE_NOTE_PATH)).toEqual(['square+hole', 'circle', 'circle']);

    await setTheme(page(), 'dark');
    await page().screenshot({ path: SCREENSHOT_DARK });
    await setTheme(page(), 'light');
    await page().screenshot({ path: SCREENSHOT_LIGHT });
  });

  test('should show one ring on a #decision tile', async () => {
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);

    expect(await stackOn(page(), DECISION_NOTE_PATH)).toEqual(['circle']);
  });

  test('should not show a marker on a tile without an attention tag', async () => {
    // GIVEN the heatmap has rendered its markers
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);
    // THEN the plain note's tile has none
    await expect(markerOn(PLAIN_NOTE_PATH)).toHaveCount(0);
  });

  test('should show a filled red square on a #fail tile', async () => {
    const square = page().locator(`.vault-heatmap-view [data-path="${FAIL_NOTE_PATH}"] [data-attention-shape="square"] rect`);

    await expect(square).toHaveAttribute('fill', DEFAULT_FAIL_COLOR);
  });

  test('should frame the square around the ring on a #decision #failure tile', async () => {
    await expect(markerOn(FAILED_DECISION_NOTE_PATH)).toHaveCount(1);

    expect(await stackOn(page(), FAILED_DECISION_NOTE_PATH)).toEqual(['square+hole', 'circle']);
  });

  for (const { form, path } of TAG_FORMS) {
    test(`should show the #decision marker for the ${form} form`, async () => {
      // GIVEN the heatmap has rendered its markers (a known-good tile has one)
      await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);
      // THEN the tile tagged in this form carries the #decision ring
      expect(await stackOn(page(), path)).toEqual(['circle']);
    });
  }

  for (const { form, path } of UNREAD_TAG_FORMS) {
    test(`should show no marker for the ${form} form (Obsidian's getAllTags reads no tags from it)`, async () => {
      // GIVEN the heatmap has rendered its markers (a known-good tile has one)
      await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);
      // THEN the tile tagged in this form has none
      await expect(markerOn(path)).toHaveCount(0);
    });
  }

  test('should show a marker added in Settings on the open heatmap (settings screenshots in .out/)', async () => {
    await expect(markerOn(DECISION_NOTE_PATH)).toHaveCount(1);

    // WHEN the user adds a marker and types the #idea tag into its row
    await openPluginSettings();
    await page().getByRole('button', { name: ADD_MARKER_BUTTON }).click();
    const newRow = markerRow(3);
    await newRow.locator('.vh-attention-marker-row__tags').fill('idea');
    await newRow.scrollIntoViewIfNeeded();
    await page().screenshot({ path: SCREENSHOT_SETTINGS });
    await setTheme(page(), 'dark');
    await page().screenshot({ path: SCREENSHOT_SETTINGS_DARK });
    await closeSettings();

    // THEN the #idea note gets a marker
    await expect(markerOn(PLAIN_NOTE_PATH)).toHaveCount(1);
  });

  test('should drop a marker removed in Settings from the open heatmap', async () => {
    await expect(markerOn(WAIT_NOTE_PATH)).toHaveCount(1);

    // WHEN the user removes the #wait marker
    await openPluginSettings();
    await markerRow(WAIT_ROW).locator('.extra-setting-button').click();
    await closeSettings();

    // THEN the #wait note loses its marker
    await expect(markerOn(WAIT_NOTE_PATH)).toHaveCount(0);
  });

  test('should restore a removed marker on Undo remove in Settings', async () => {
    await expect(markerOn(WAIT_NOTE_PATH)).toHaveCount(1);

    // WHEN the user removes the #wait marker, then clicks Undo remove
    await openPluginSettings();
    await markerRow(WAIT_ROW).locator('.extra-setting-button').click();
    await page().getByRole('button', { name: 'Undo remove' }).click();
    await closeSettings();

    // THEN the #wait note keeps its marker
    await expect(markerOn(WAIT_NOTE_PATH)).toHaveCount(1);
  });

  test('should re-stack the open heatmap when a marker order changes in Settings', async () => {
    await expect.poll(() => stackOn(page(), FAILED_DECISION_NOTE_PATH)).toEqual(['square+hole', 'circle']);

    // WHEN the user moves the #decision ring outside the #fail square (order 2 → 0)
    await openPluginSettings();
    await markerRow(DECISION_ROW).locator('.vh-attention-marker-row__order').fill('0');
    await closeSettings();

    // THEN the ring is outermost and the now-innermost square is filled
    await expect.poll(() => stackOn(page(), FAILED_DECISION_NOTE_PATH)).toEqual(['circle', 'square']);
  });

  test('should re-color the open heatmap when a marker color is picked in Settings', async () => {
    const waitStroke = page().locator(`.vault-heatmap-view [data-path="${WAIT_NOTE_PATH}"] .leaf-node__attention-marker-ring`);
    await expect(waitStroke).toHaveAttribute('stroke', DEFAULT_WAIT_COLOR);

    // WHEN the user picks another color for the #wait marker
    await openPluginSettings();
    await markerRow(WAIT_ROW).locator('input[type="color"]').fill(PICKED_WAIT_COLOR);
    await closeSettings();

    // THEN the ring takes it
    await expect(waitStroke).toHaveAttribute('stroke', PICKED_WAIT_COLOR);
  });
});
