// An open heatmap updates by itself when files in the folder it shows change — created
// (via Obsidian or by an external write, as sync does), edited (size + modified color),
// deleted, moved in/out, or added in a new subfolder — while KEEPING its view state: the
// drilled-in folder, the zoom/pan transform, the filter term and the open filter popover.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CMD_OPEN_VAULT_HEATMAP, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1280, height: 800 } as const;
const VIEWED_FOLDER = 'Live';
const OTHER_FOLDER = 'Other';
const BIG_NOTE = `${VIEWED_FOLDER}/Big.md`;
const EDITED_NOTE = `${VIEWED_FOLDER}/Edited.md`;
const OUTSIDE_NOTE = `${OTHER_FOLDER}/Mover.md`;
const FILTER_TERM = 'live';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Old enough to be colored "cold" by the default hot/cold thresholds. */
const COLD_AGE_MS = 365 * DAY_MS;
const BIG_NOTE_BYTES = 4000;
const SMALL_NOTE_BYTES = 500;
const GROWN_NOTE_BYTES = 8000;
// @visx/zoom scales ×1.1 per wheel-up event.
const ZOOM_WHEEL_DELTA_PX = -400;
const ZOOM_WHEEL_STEPS = 3;
/**
 * Long enough for the content-refresh debounce (HeatmapRefreshScheduler.CONTENT_DEBOUNCE_MS,
 * 2 s) to fall due while the heatmap is hidden. WHY a fixed wait: a skipped refresh has no
 * observable sign — the hidden view simply does not change.
 */
const HIDDEN_DWELL_MS = 3000;

const CANVAS = '.vault-heatmap-view #viz > svg';
const BREADCRUMB = '.vault-heatmap-view .breadcrumb-path';
const FILTER_CHIP_TEXT = '.vault-heatmap-view .filter-chip-text';
const OPEN_POPOVER = '.vault-heatmap-view .hdr-pop.open';

/** The view state a refresh must keep. */
interface ViewState {
  readonly breadcrumb: string | null;
  readonly zoomTransform: string | null;
  readonly filterChips: string[];
  readonly openPopovers: number;
}

let h: ObsidianHarness | undefined;

function page(): Page {
  if (!h) throw new Error('harness accessed outside a test (beforeEach did not run)');
  return h.page;
}

function tile(path: string) {
  return page().locator(`.vault-heatmap-view [data-path="${path}"]`);
}

async function readViewState(): Promise<ViewState> {
  const p = page();
  return {
    breadcrumb: await p.locator(BREADCRUMB).textContent(),
    zoomTransform: await p.locator(`${CANVAS} > g`).getAttribute('transform'),
    filterChips: await p.locator(FILTER_CHIP_TEXT).allTextContents(),
    openPopovers: await p.locator(OPEN_POPOVER).count(),
  };
}

/** Tile area in layout units (the zoom transform does not change it). */
async function tileArea(path: string): Promise<number> {
  const t = tile(path);
  const w = Number(await t.getAttribute('width'));
  const hgt = Number(await t.getAttribute('height'));
  return w * hgt;
}

async function tileFill(path: string): Promise<string | null> {
  return tile(path).locator('rect').first().getAttribute('fill');
}

/** Drills into VIEWED_FOLDER by clicking its folder header (the user's way). */
async function drillIntoViewedFolder(): Promise<void> {
  const folder = page().locator('.vault-heatmap-view .folder-node--interactive', { hasText: VIEWED_FOLDER.toUpperCase() });
  await folder.first().click({ position: { x: 12, y: 8 } });
  await expect(page().locator(BREADCRUMB)).toHaveText(`/${VIEWED_FOLDER}`);
}

async function zoomIn(): Promise<void> {
  const canvas = page().locator(CANVAS);
  const box = await canvas.boundingBox();
  if (!box) throw new Error('heatmap canvas has no bounding box');
  await page().mouse.move(box.x + box.width / 3, box.y + box.height / 3);
  for (let i = 0; i < ZOOM_WHEEL_STEPS; i++) await page().mouse.wheel(0, ZOOM_WHEEL_DELTA_PX);
  await expect(canvas.locator(':scope > g')).not.toHaveAttribute('transform', /matrix\(1, 0, 0, 1, 0, 0\)/);
}

/** Adds a path filter term via the header's filter popover; the popover stays open. */
async function addPathFilter(term: string): Promise<void> {
  await page().locator('.vault-heatmap-view button[title="Filter files"]').click();
  const input = page().locator('.vault-heatmap-view input[aria-label="Filter term"]');
  await input.fill(term);
  await input.press('Enter');
  await expect(page().locator(FILTER_CHIP_TEXT)).toHaveText([term]);
}

/** Writes a file straight to disk, bypassing Obsidian — as a sync client does. */
function writeExternally(vaultPath: string, content: string): void {
  if (!h) throw new Error('no harness');
  const abs = join(h.vaultDir, vaultPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

test.describe('heatmap live update keeps the view state', () => {
  let stateBefore: ViewState;

  // GIVEN the vault heatmap drilled into VIEWED_FOLDER, zoomed in, with a path filter
  // term added and the filter popover still open.
  test.beforeEach(async () => {
    const now = Date.now();
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: [
        { path: BIG_NOTE, content: 'x'.repeat(BIG_NOTE_BYTES) },
        { path: EDITED_NOTE, content: 'x'.repeat(SMALL_NOTE_BYTES), mtimeMs: now - COLD_AGE_MS },
        { path: OUTSIDE_NOTE, content: 'x'.repeat(SMALL_NOTE_BYTES) },
      ],
    });
    await h.trustVaultAuthor(); // its modal would intercept clicks on the heatmap
    await h.page.setViewportSize(VIEWPORT);
    await h.runCommand(CMD_OPEN_VAULT_HEATMAP);
    await h.waitForActiveViewType(VIEW_TYPE_HEATMAP);
    await h.page.locator(CANVAS).waitFor();
    await drillIntoViewedFolder();
    await addPathFilter(FILTER_TERM);
    await zoomIn();
    stateBefore = await readViewState();
  });

  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should show a note created in the viewed folder WHEN created through Obsidian', async () => {
    await page().evaluate(async (path) => { await window.app.vault.create(path, 'new note'); }, `${VIEWED_FOLDER}/New.md`);

    await expect(tile(`${VIEWED_FOLDER}/New.md`)).toHaveCount(1);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should show a note created in the viewed folder WHEN written to disk externally', async () => {
    writeExternally(`${VIEWED_FOLDER}/External.md`, 'synced note');

    await expect(tile(`${VIEWED_FOLDER}/External.md`)).toHaveCount(1);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should grow a tile WHEN its note gets more content', async () => {
    const areaBefore = await tileArea(EDITED_NOTE);
    await page().evaluate(async ([path, content]) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.modify(file, content);
    }, [EDITED_NOTE, 'x'.repeat(GROWN_NOTE_BYTES)] as const);

    await expect.poll(() => tileArea(EDITED_NOTE)).toBeGreaterThan(areaBefore);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should recolor a tile WHEN its note is modified', async () => {
    const fillBefore = await tileFill(EDITED_NOTE);
    await page().evaluate(async (path) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.append(file, 'edited');
    }, EDITED_NOTE);

    await expect.poll(() => tileFill(EDITED_NOTE)).not.toBe(fillBefore);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should drop a tile WHEN its note is deleted', async () => {
    await page().evaluate(async (path) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.delete(file);
    }, BIG_NOTE);

    await expect(tile(BIG_NOTE)).toHaveCount(0);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should show a note WHEN it is moved into the viewed folder', async () => {
    await page().evaluate(async ([from, to]) => {
      const file = window.app.vault.getFileByPath(from);
      if (!file) throw new Error(`missing ${from}`);
      await window.app.fileManager.renameFile(file, to);
    }, [OUTSIDE_NOTE, `${VIEWED_FOLDER}/Mover.md`] as const);

    await expect(tile(`${VIEWED_FOLDER}/Mover.md`)).toHaveCount(1);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should drop a tile WHEN its note is moved out of the viewed folder', async () => {
    await page().evaluate(async ([from, to]) => {
      const file = window.app.vault.getFileByPath(from);
      if (!file) throw new Error(`missing ${from}`);
      await window.app.fileManager.renameFile(file, to);
    }, [BIG_NOTE, `${OTHER_FOLDER}/Big.md`] as const);

    await expect(tile(BIG_NOTE)).toHaveCount(0);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should show a note WHEN it is created in a new subfolder of the viewed folder', async () => {
    writeExternally(`${VIEWED_FOLDER}/Sub/Deep.md`, 'deep note');

    await expect(tile(`${VIEWED_FOLDER}/Sub/Deep.md`)).toHaveCount(1);
    expect(await readViewState()).toEqual(stateBefore);
  });

  test('should show an edit made while the heatmap was a background tab WHEN its tab is shown again', async () => {
    const areaBefore = await tileArea(EDITED_NOTE);
    // A note opened in a new tab of the same tab group hides the heatmap tab.
    await page().evaluate(async (path) => {
      const file = window.app.vault.getAbstractFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.workspace.getLeaf(true).openFile(file);
    }, OUTSIDE_NOTE);
    await expect(page().locator(CANVAS)).toBeHidden();
    await page().evaluate(async ([path, content]) => {
      const file = window.app.vault.getFileByPath(path);
      if (!file) throw new Error(`missing ${path}`);
      await window.app.vault.modify(file, content);
    }, [EDITED_NOTE, 'x'.repeat(GROWN_NOTE_BYTES)] as const);
    await page().waitForTimeout(HIDDEN_DWELL_MS);

    await page().evaluate(async (type) => {
      const leaf = window.app.workspace.getLeavesOfType(type)[0];
      if (!leaf) throw new Error(`no ${type} leaf`);
      await window.app.workspace.revealLeaf(leaf);
    }, VIEW_TYPE_HEATMAP);

    await expect.poll(() => tileArea(EDITED_NOTE)).toBeGreaterThan(areaBefore);
  });
});
