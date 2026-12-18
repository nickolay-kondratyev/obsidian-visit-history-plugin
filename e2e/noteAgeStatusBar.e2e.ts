// The status bar shows the active markdown note's modified/created ages, and hides
// itself when no markdown note is active.
import { expect, test } from '@playwright/test';
import { HIGH_IDLE_SECONDS } from './harnessFixture';
import { ObsidianHarness } from './obsidianHarness';

const VIEWPORT = { width: 1200, height: 800 } as const;
const NOTE = 'Note.md';
const NOTE_AGE_ITEM = '.status-bar .vh-note-age-status-bar-item';

let h: ObsidianHarness | undefined;

test.describe('status bar note age', () => {
  test.beforeEach(async () => {
    // GIVEN a vault with one note, opened in the active tab
    h = await ObsidianHarness.launch({
      idleTimeoutSeconds: HIGH_IDLE_SECONDS,
      minFocusSecondsToRecord: 0,
      seedFiles: [{ path: NOTE, content: 'note' }],
    });
    await h.trustVaultAuthor(); // its modal would cover the status bar
    await h.page.setViewportSize(VIEWPORT);
    await h.page.evaluate(async (p) => {
      const file = window.app.vault.getAbstractFileByPath(p);
      if (!file) throw new Error(`file not found in vault: ${p}`);
      await window.app.workspace.getLeaf(true).openFile(file);
    }, NOTE);
    await h.waitForActiveViewType('markdown');
  });

  test.afterEach(async () => {
    if (h) await h.close();
    h = undefined;
  });

  test('should show the open note modified and created ages', async () => {
    await expect(h!.page.locator(NOTE_AGE_ITEM)).toHaveText(/^Modified .+ ago · Created .+ ago$/);
  });

  test('should hide WHEN the active tab is not a markdown note', async () => {
    // WHEN an empty tab becomes active
    await h!.page.evaluate(() => window.app.workspace.getLeaf(true));
    await expect(h!.page.locator(NOTE_AGE_ITEM)).toBeHidden();
  });
});
