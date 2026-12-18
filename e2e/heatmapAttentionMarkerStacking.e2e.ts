// Heatmap attention markers with a CUSTOM marker list seeded into data.json:
// square(1) ⊃ circle(2) ⊃ square(3) ⊃ circle(4) on one big tile draws all four
// marks in that order (squares with a mark inside are frames, the innermost
// mark a ring), the stack grows OUTWARD (innermost = a lone mark's size), and an
// order tie sorts alphabetically by tags. Placement math is
// unit-tested (AttentionMarkerLayout); this proves the real-Obsidian wiring.
// Default-list behavior + Settings edits: heatmapAttentionMarker.e2e.ts.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness, type AttentionMarkerSeed } from './obsidianHarness';

const ROOT_FOLDER = 'stack';
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_DARK = join(SCREENSHOT_DIR, 'heatmap-attention-stack-dark.png');
const SCREENSHOT_LIGHT = join(SCREENSHOT_DIR, 'heatmap-attention-stack-light.png');
const VIEWPORT = { width: 1280, height: 800 } as const;
/**
 * Big enough that each of the few tiles hits the 64 px base cap UNSCALED: a lone
 * mark needs a shorter side ≥ 64 / 0.38 ≈ 168 px, the 4-stack (≈ 2.54 bases)
 * ≥ 2.54 × 64 + 2 × 3 ≈ 169 px. The innermost-vs-lone size test relies on it.
 */
const BIG_BYTES = 20_000;
const TIE_ORDER = 10;

const FOUR_STACK_PATH = `${ROOT_FOLDER}/Four stack.md`;
const TIE_PATH = `${ROOT_FOLDER}/Order tie.md`;
const LONE_PATH = `${ROOT_FOLDER}/Lone ring.md`;
/** Sub-pixel rounding slack when comparing on-screen mark sizes. */
const SIZE_TOLERANCE_PX = 1;

const MARKERS: readonly AttentionMarkerSeed[] = [
  // Listed out of order on purpose: stacking follows `order`, not list position.
  { shape: 'circle', tags: ['#c4'], color: '#00bcd4', order: 4 },
  { shape: 'square', tags: ['#s1'], color: '#e53935', order: 1 },
  { shape: 'square', tags: ['#s3'], color: '#fdd835', order: 3 },
  { shape: 'circle', tags: ['#c2'], color: '#e9973f', order: 2 },
  // Tie at one order: "#alpha" sorts before "#zeta" → the alpha circle is outermost.
  { shape: 'square', tags: ['#zeta'], color: '#43a047', order: TIE_ORDER },
  { shape: 'circle', tags: ['#alpha'], color: '#e040fb', order: TIE_ORDER },
];

function note(tags: readonly string[]): string {
  return `---\ntags:\n${tags.map((t) => `  - ${t}`).join('\n')}\n---\n${'x'.repeat(BIG_BYTES)}\n`;
}

/** A tile's marks by depth: `circle` | `square` (+ `+hole` for a frame) and color, outermost first. */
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

/** On-screen widths of a tile's marks, outermost first. */
async function markWidthsOn(page: Page, path: string): Promise<number[]> {
  return page
    .locator(`.vault-heatmap-view [data-path="${path}"] [data-attention-depth]`)
    .evaluateAll((els) => els
      .map((el) => ({ depth: Number(el.getAttribute('data-attention-depth')), width: el.getBoundingClientRect().width }))
      .sort((a, b) => a.depth - b.depth)
      .map((mark) => mark.width));
}

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate((t) => {
    document.body.classList.remove('theme-dark', 'theme-light');
    document.body.classList.add(`theme-${t}`);
  }, theme);
}

test.describe('heatmap attention markers (custom stack)', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN a custom marker list and a folder of a few big tagged notes, heatmap open on it.
  test.beforeEach(async () => {
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      attentionMarkers: MARKERS,
      seedFiles: [
        { path: FOUR_STACK_PATH, content: note(['s1', 'c2', 's3', 'c4']) },
        { path: TIE_PATH, content: note(['zeta', 'alpha']) },
        { path: LONE_PATH, content: note(['c4']) },
        { path: `${ROOT_FOLDER}/Plain.md`, content: note(['other']) },
      ],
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

  test('should draw square ⊃ ring ⊃ square ⊃ ring by order (screenshots dark + light in .out/)', async () => {
    await expect.poll(() => stackOn(page(), FOUR_STACK_PATH))
      .toEqual(['square+hole', 'circle', 'square+hole', 'circle']);

    await setTheme(page(), 'dark');
    await page().screenshot({ path: SCREENSHOT_DARK });
    await setTheme(page(), 'light');
    await page().screenshot({ path: SCREENSHOT_LIGHT });
  });

  test('should grow the stack outward: each outer mark wider than the one inside it', async () => {
    await expect.poll(() => stackOn(page(), FOUR_STACK_PATH)).toHaveLength(4);
    const widths = await markWidthsOn(page(), FOUR_STACK_PATH);

    expect(widths.every((w, i) => i === 0 || w < (widths[i - 1] ?? 0))).toBe(true);
  });

  test('should give the innermost mark of a stack the size of a lone mark (both tiles at the base cap)', async () => {
    await expect.poll(() => stackOn(page(), FOUR_STACK_PATH)).toHaveLength(4);
    await expect.poll(() => stackOn(page(), LONE_PATH)).toEqual(['circle']);
    const innermost = (await markWidthsOn(page(), FOUR_STACK_PATH))[3] ?? 0;
    const [lone] = await markWidthsOn(page(), LONE_PATH);

    expect(Math.abs(innermost - (lone ?? 0))).toBeLessThanOrEqual(SIZE_TOLERANCE_PX);
  });

  test('should color each depth with its own marker color', async () => {
    const strokes = page()
      .locator(`.vault-heatmap-view [data-path="${FOUR_STACK_PATH}"] .leaf-node__attention-marker-ring`);
    await expect(strokes).toHaveCount(4);

    expect(await strokes.evaluateAll((els) => els.map((el) => el.getAttribute('stroke'))))
      .toEqual(['#e53935', '#e9973f', '#fdd835', '#00bcd4']);
  });

  test('should sort an order tie alphabetically by tags (#alpha ring outside the #zeta square)', async () => {
    await expect.poll(() => stackOn(page(), TIE_PATH)).toEqual(['circle', 'square']);
  });
});
