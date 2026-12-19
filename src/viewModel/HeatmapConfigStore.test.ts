import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { HeatmapSettingsHost, PluginHeatmapConfigStore } from './HeatmapConfigStore';
import { DEFAULT_HEATMAP_CONFIG, HeatmapConfig } from './heatmapConfig';

describe('PluginHeatmapConfigStore', () => {
  let host: HeatmapSettingsHost;
  let saveSettings: Mock<() => Promise<void>>;
  let unloadCallbacks: Array<() => void>;

  function makeConfig(hotValue: number): HeatmapConfig {
    return {
      ...DEFAULT_HEATMAP_CONFIG,
      ageThresholds: {
        ...DEFAULT_HEATMAP_CONFIG.ageThresholds,
        days: { ...DEFAULT_HEATMAP_CONFIG.ageThresholds.days, hot: { value: hotValue, min: 1, max: 100 } },
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // The store schedules via window.* (obsidianmd lint rule); the node test
    // env has no window — point it at the (fake-timer-mocked) globals.
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    saveSettings = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    unloadCallbacks = [];
    host = {
      settings: { heatmap: DEFAULT_HEATMAP_CONFIG },
      saveSettings,
      register: cb => unloadCallbacks.push(cb),
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('load', () => {
    it('should return the config held in the plugin settings', () => {
      // GIVEN a store over the plugin settings
      const store = new PluginHeatmapConfigStore(host);
      // WHEN loading
      // THEN the settings' heatmap config is returned
      expect(store.load()).toBe(DEFAULT_HEATMAP_CONFIG);
    });

    it('should return the pending config while its save is still debounced', () => {
      // GIVEN a change still inside the debounce window
      const store = new PluginHeatmapConfigStore(host);
      const pending = makeConfig(30);
      store.save(pending);
      // WHEN a reopened view loads the config
      // THEN it sees the pending change, not the stale settings copy
      expect(store.load()).toBe(pending);
    });

    it('should return the settings config once the debounce window elapses', () => {
      // GIVEN a flushed save
      const store = new PluginHeatmapConfigStore(host);
      const saved = makeConfig(30);
      store.save(saved);
      vi.runAllTimers();
      // WHEN loading
      // THEN the persisted settings copy is returned
      expect(store.load()).toBe(saved);
    });
  });

  describe('save', () => {
    it('should NOT write immediately (debounced)', () => {
      // GIVEN a store
      const store = new PluginHeatmapConfigStore(host);
      // WHEN saving
      store.save(makeConfig(30));
      // THEN nothing is persisted yet
      expect(saveSettings).not.toHaveBeenCalled();
    });

    it('should persist the config after the debounce window', () => {
      // GIVEN a saved config
      const store = new PluginHeatmapConfigStore(host);
      store.save(makeConfig(30));
      // WHEN the debounce window elapses
      vi.runAllTimers();
      // THEN the settings hold the new config and were saved once
      expect(host.settings.heatmap.ageThresholds.days.hot.value).toBe(30);
      expect(saveSettings).toHaveBeenCalledTimes(1);
    });

    it('should coalesce rapid saves into one write of the LAST config', () => {
      // GIVEN a burst of saves (slider drag)
      const store = new PluginHeatmapConfigStore(host);
      store.save(makeConfig(10));
      store.save(makeConfig(20));
      store.save(makeConfig(30));
      // WHEN the debounce window elapses
      vi.runAllTimers();
      // THEN only the last config was written, once
      expect(host.settings.heatmap.ageThresholds.days.hot.value).toBe(30);
      expect(saveSettings).toHaveBeenCalledTimes(1);
    });
  });

  describe('unload flush', () => {
    it('should flush a pending save on plugin unload', () => {
      // GIVEN a save still inside its debounce window
      const store = new PluginHeatmapConfigStore(host);
      store.save(makeConfig(42));
      // WHEN the plugin unloads
      unloadCallbacks.forEach(cb => cb());
      // THEN the pending config was persisted
      expect(host.settings.heatmap.ageThresholds.days.hot.value).toBe(42);
    });

    it('should not write on unload when nothing is pending', () => {
      // GIVEN a store with no pending save
      new PluginHeatmapConfigStore(host);
      // WHEN the plugin unloads
      unloadCallbacks.forEach(cb => cb());
      // THEN nothing was persisted
      expect(saveSettings).not.toHaveBeenCalled();
    });
  });

  describe('onConfigApplied', () => {
    it('should run AFTER the debounced config landed in the settings', () => {
      // GIVEN a store whose callback captures the settings at call time
      let seenHotValue: number | undefined;
      const store = new PluginHeatmapConfigStore(host, () => {
        seenHotValue = host.settings.heatmap.ageThresholds.days.hot.value;
      });
      store.save(makeConfig(30));
      // WHEN the debounce window elapses
      vi.runAllTimers();
      // THEN the callback already saw the new config
      expect(seenHotValue).toBe(30);
    });

    it('should not run WHILE a save is still inside its debounce window', () => {
      // GIVEN a store with a callback
      const onConfigApplied = vi.fn();
      const store = new PluginHeatmapConfigStore(host, onConfigApplied);
      // WHEN saving without the window elapsing
      store.save(makeConfig(30));
      // THEN the callback has not run
      expect(onConfigApplied).not.toHaveBeenCalled();
    });
  });
});
