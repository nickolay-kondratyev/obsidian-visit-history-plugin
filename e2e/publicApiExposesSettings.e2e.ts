// Public cross-plugin API (API.md): another plugin reads the attention marker and color
// settings through `app.plugins.getPlugin('visit-history').api`, and is told (onChangeV1)
// when the user edits a marker in Settings. Covers the real wiring (PluginFactory, main.ts);
// the returned shapes are unit-tested (VisitHistoryApiDefault).
import { expect, test } from '@playwright/test';
import { PLUGIN_ID } from './constants';
import { HIGH_IDLE_SECONDS, useHarness } from './harnessFixture';

const PICKED_COLOR = '#22cc44';
/** Wide enough for the settings modal to show the marker row's controls. */
const VIEWPORT = { width: 1280, height: 800 } as const;
/** Fail fast instead of using up the whole test timeout. */
const ACTION_TIMEOUT_MS = 10_000;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/;

/** The part of the API this spec uses (the shape API.md documents). */
interface SettingsApi {
  getAttentionMarkersV1(): { shape: string; tags: string[]; color: string }[];
  getColorSettingsV1(): { colorBy: string; gradient: { hot: string } };
  onChangeV1(callback: () => void): () => void;
}

test.describe('public API exposes settings', () => {
  const getHarness = useHarness(HIGH_IDLE_SECONDS);

  test('should return the active gradient via getColorSettingsV1', async () => {
    const hot = await getHarness().page.evaluate((pluginId) => {
      const plugin = window.app.plugins.getPlugin(pluginId) as { api: SettingsApi };
      return plugin.api.getColorSettingsV1().gradient.hot;
    }, PLUGIN_ID);

    expect(hot).toMatch(HEX_COLOR_RE);
  });

  test('should notify and return the new color WHEN a marker color is picked in Settings', async () => {
    const h = getHarness();
    const { page } = h;
    await h.trustVaultAuthor();
    await page.setViewportSize(VIEWPORT);
    // GIVEN another plugin that re-reads the outermost marker's color on every change
    await page.evaluate((pluginId) => {
      const { api } = window.app.plugins.getPlugin(pluginId) as { api: SettingsApi };
      api.onChangeV1(() => {
        document.body.dataset.apiMarkerColor = api.getAttentionMarkersV1()[0]?.color;
      });
      window.app.setting.open();
      window.app.setting.openTabById(pluginId);
    }, PLUGIN_ID);

    // WHEN the user picks another color for the outermost (first) marker
    await page.locator('.vh-attention-marker-row').first().locator('input[type="color"]').fill(PICKED_COLOR, { timeout: ACTION_TIMEOUT_MS });

    // THEN the plugin was told and read the new color
    await expect(page.locator('body')).toHaveAttribute('data-api-marker-color', PICKED_COLOR);
  });
});
