// Heatmap config panel: the hot/cold age unit chooser keeps each unit's own sliders —
// an edited minute bound survives a switch to days and back. Also writes screenshots of
// the open panel (wide + narrow pane) to the git-ignored .out/ for HUMAN layout review.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLUGIN_ID, VIEW_TYPE_HEATMAP } from './constants';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const NOTE_PATH = 'age-unit/Note.md';
const CONFIG_BUTTON_TITLE = 'Configure heatmap';
// run-e2e.sh cd's to the repo root before invoking Playwright, so cwd IS the repo root.
const SCREENSHOT_DIR = join(process.cwd(), '.out');
const SCREENSHOT_WIDE = join(SCREENSHOT_DIR, 'heatmap-config-age-unit-minutes.png');
const SCREENSHOT_NARROW = join(SCREENSHOT_DIR, 'heatmap-config-age-unit-minutes-narrow.png');
const WIDE_VIEWPORT = { width: 1280, height: 800 } as const;
const NARROW_VIEWPORT = { width: 320, height: 800 } as const;
const EDITED_MINUTE_HOT_MAX = '120';

test.describe('heatmap config age unit', () => {
  let h: ObsidianHarness | undefined;

  // GIVEN the heatmap open in a desktop-sized pane with its config panel open.
  test.beforeEach(async () => {
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: [{ path: NOTE_PATH, content: 'note\n' }],
    });
    await h.trustVaultAuthor(); // its modal would intercept clicks on the heatmap
    await h.page.evaluate(() => {
      window.app.workspace.leftSplit.collapse();
      window.app.workspace.rightSplit.collapse();
    });
    await h.page.setViewportSize(WIDE_VIEWPORT);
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

  function unitButton(label: string) {
    return page().locator('.vault-heatmap-view #config.open [role="radiogroup"][aria-label="Age unit"] button', {
      hasText: label,
    });
  }

  /** The hot slider's editable max bound (first slider in the heatmap options). */
  function hotMaxBound() {
    return page().locator('.vault-heatmap-view #config.open .bound-input[aria-label="Slider maximum (editable)"]').first();
  }

  test('should keep an edited minute bound after switching to days and back', async () => {
    await unitButton('Minutes').click();
    await hotMaxBound().fill(EDITED_MINUTE_HOT_MAX);
    await hotMaxBound().press('Enter');
    await page().screenshot({ path: SCREENSHOT_WIDE });
    await page().setViewportSize(NARROW_VIEWPORT);
    await page().screenshot({ path: SCREENSHOT_NARROW });
    await page().setViewportSize(WIDE_VIEWPORT);

    await unitButton('Days').click();
    await unitButton('Minutes').click();

    await expect(hotMaxBound()).toHaveValue(EDITED_MINUTE_HOT_MAX);
  });
});
