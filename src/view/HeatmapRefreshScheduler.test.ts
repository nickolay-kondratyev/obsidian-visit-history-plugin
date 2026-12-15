import { beforeEach, describe, expect, it } from 'vitest';
import { HeatmapRefreshScheduler, RefreshTimers } from './HeatmapRefreshScheduler';

const STRUCTURE_MS = HeatmapRefreshScheduler.STRUCTURE_DEBOUNCE_MS;
const CONTENT_MS = HeatmapRefreshScheduler.CONTENT_DEBOUNCE_MS;

/** Manual clock: timers fire only when the test advances time. */
class ManualTimers implements RefreshTimers {
  private now = 0;
  private nextHandle = 1;
  private readonly timers = new Map<number, { dueAt: number; callback: () => void }>();

  setTimeout(callback: () => void, delayMs: number): number {
    const handle = this.nextHandle++;
    this.timers.set(handle, { dueAt: this.now + delayMs, callback });
    return handle;
  }

  clearTimeout(handle: number): void {
    this.timers.delete(handle);
  }

  advance(ms: number): void {
    this.now += ms;
    for (const [handle, timer] of [...this.timers]) {
      if (timer.dueAt <= this.now) {
        this.timers.delete(handle);
        timer.callback();
      }
    }
  }
}

describe('HeatmapRefreshScheduler', () => {
  let timers: ManualTimers;
  let refreshCount: number;
  let shown: boolean;
  let scheduler: HeatmapRefreshScheduler;

  // GIVEN a shown view and no refresh yet.
  beforeEach(() => {
    timers = new ManualTimers();
    refreshCount = 0;
    shown = true;
    scheduler = new HeatmapRefreshScheduler(() => refreshCount++, () => shown, timers);
  });

  describe('onVaultChange', () => {
    it('should refresh once the structure debounce elapses WHEN a file is created', () => {
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);

      expect(refreshCount).toBe(1);
    });

    it('should not refresh before the content debounce elapses WHEN a file is edited', () => {
      scheduler.onVaultChange('content');
      timers.advance(CONTENT_MS - 1);

      expect(refreshCount).toBe(0);
    });

    it('should refresh once the content debounce elapses WHEN a file is edited', () => {
      scheduler.onVaultChange('content');
      timers.advance(CONTENT_MS);

      expect(refreshCount).toBe(1);
    });

    it('should coalesce a burst of edits into one refresh', () => {
      for (let i = 0; i < 5; i++) {
        scheduler.onVaultChange('content');
        timers.advance(CONTENT_MS / 2);
      }
      timers.advance(CONTENT_MS);

      expect(refreshCount).toBe(1);
    });

    it('should not postpone a pending structural refresh WHEN an edit follows', () => {
      scheduler.onVaultChange('structure');
      scheduler.onVaultChange('content');
      timers.advance(STRUCTURE_MS);

      expect(refreshCount).toBe(1);
    });

    it('should shorten a pending content refresh WHEN a structural change follows', () => {
      scheduler.onVaultChange('content');
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);

      expect(refreshCount).toBe(1);
    });

    it('should not refresh WHEN the view is hidden as the refresh falls due', () => {
      shown = false;
      scheduler.onVaultChange('content');
      timers.advance(CONTENT_MS);

      expect(refreshCount).toBe(0);
    });
  });

  describe('onShown', () => {
    it('should run the refresh skipped while hidden WHEN the view is shown again', () => {
      shown = false;
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);
      shown = true;

      scheduler.onShown();

      expect(refreshCount).toBe(1);
    });

    it('should run the skipped refresh only once WHEN shown repeatedly', () => {
      shown = false;
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);
      shown = true;

      scheduler.onShown();
      scheduler.onShown();

      expect(refreshCount).toBe(1);
    });

    it('should not refresh WHEN nothing changed while hidden', () => {
      scheduler.onShown();

      expect(refreshCount).toBe(0);
    });

    it('should keep the skipped refresh WHEN called while still hidden', () => {
      shown = false;
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);
      scheduler.onShown();
      shown = true;

      scheduler.onShown();

      expect(refreshCount).toBe(1);
    });
  });

  describe('cancel', () => {
    it('should drop a pending refresh', () => {
      scheduler.onVaultChange('structure');

      scheduler.cancel();
      timers.advance(CONTENT_MS);

      expect(refreshCount).toBe(0);
    });

    it('should drop a refresh skipped while hidden', () => {
      shown = false;
      scheduler.onVaultChange('structure');
      timers.advance(STRUCTURE_MS);
      shown = true;

      scheduler.cancel();
      scheduler.onShown();

      expect(refreshCount).toBe(0);
    });
  });
});
