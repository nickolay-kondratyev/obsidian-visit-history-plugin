import { describe, expect, it } from 'vitest';
import { ConfigProviderDefault, ConfigSettingsHost } from './ConfigProvider';
import { DevConfigOverrides } from './DevConfigOverridesReader';

type MutableHost = ConfigSettingsHost & {
  settings: {
    idleTimeoutSeconds: number;
    minFocusSecondsToRecord: number;
    heatmapFollowsFolderNotes: boolean;
    showHeatmapStatusBarButton: boolean;
    attentionTags: string[];
    innerAttentionTags: string[];
    attentionRingColor: string;
    innerAttentionRingColor: string;
    squareAttentionTags: string[];
    squareAttentionColor: string;
  };
};

function makeHost(idleTimeoutSeconds: number, minFocusSecondsToRecord = 2): MutableHost {
  return { settings: {
    idleTimeoutSeconds,
    minFocusSecondsToRecord,
    heatmapFollowsFolderNotes: true,
    showHeatmapStatusBarButton: true,
    attentionTags: ['#decision'],
    innerAttentionTags: ['#wait'],
    attentionRingColor: '#e9973f',
    innerAttentionRingColor: '#e040fb',
    squareAttentionTags: ['#fail'],
    squareAttentionColor: '#e53935',
  } };
}

describe(ConfigProviderDefault.name, () => {
  describe('getIdleTimeoutMs', () => {
    it('should return the setting in ms when no override is present', () => {
      const provider = new ConfigProviderDefault(makeHost(180), {});
      expect(provider.getIdleTimeoutMs()).toBe(180_000);
    });

    it('should return the override in ms when present', () => {
      const overrides: DevConfigOverrides = { idleTimeoutSeconds: 30 };
      const provider = new ConfigProviderDefault(makeHost(180), overrides);
      expect(provider.getIdleTimeoutMs()).toBe(30_000);
    });

    // The whole point: an override BELOW the settings floor (min 5 s) is honored,
    // never re-clamped — that is how e2e drives a fast idle close.
    it('should honor a sub-floor override without re-clamping to the 5 s floor', () => {
      const provider = new ConfigProviderDefault(makeHost(180), { idleTimeoutSeconds: 1 });
      expect(provider.getIdleTimeoutMs()).toBe(1_000);
    });

    it('should fall back to the setting when the override is zero', () => {
      const provider = new ConfigProviderDefault(makeHost(180), { idleTimeoutSeconds: 0 });
      expect(provider.getIdleTimeoutMs()).toBe(180_000);
    });

    it('should fall back to the setting when the override is negative', () => {
      const provider = new ConfigProviderDefault(makeHost(180), { idleTimeoutSeconds: -5 });
      expect(provider.getIdleTimeoutMs()).toBe(180_000);
    });

    it('should fall back to the setting when the override is NaN', () => {
      const provider = new ConfigProviderDefault(makeHost(180), { idleTimeoutSeconds: Number.NaN });
      expect(provider.getIdleTimeoutMs()).toBe(180_000);
    });

    // Live-read: the same provider reflects a later settings change (settings-tab
    // edits apply without a plugin reload).
    it('should reflect a live settings change when no override is present', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.idleTimeoutSeconds = 10;
      expect(provider.getIdleTimeoutMs()).toBe(10_000);
    });
  });

  describe('getMinFocusMsToRecord', () => {
    it('should return the setting converted from seconds to ms', () => {
      const provider = new ConfigProviderDefault(makeHost(180, 2), {});
      expect(provider.getMinFocusMsToRecord()).toBe(2_000);
    });

    it('should return zero when the filter is disabled', () => {
      const provider = new ConfigProviderDefault(makeHost(180, 0), {});
      expect(provider.getMinFocusMsToRecord()).toBe(0);
    });

    // Live-read: the same provider reflects a later settings change (settings-tab
    // edits apply without a plugin reload).
    it('should reflect a live settings change', () => {
      const host = makeHost(180, 2);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.minFocusSecondsToRecord = 7;
      expect(provider.getMinFocusMsToRecord()).toBe(7_000);
    });
  });

  describe('isHeatmapFollowingFolderNotes', () => {
    // Live-read: a settings-tab toggle applies to the next opened file.
    it('should reflect a live settings change', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.heatmapFollowsFolderNotes = false;
      expect(provider.isHeatmapFollowingFolderNotes()).toBe(false);
    });
  });

  describe('isHeatmapStatusBarButtonShown', () => {
    // Live-read: a settings-tab toggle shows/hides the button at once.
    it('should reflect a live settings change', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.showHeatmapStatusBarButton = false;
      expect(provider.isHeatmapStatusBarButtonShown()).toBe(false);
    });
  });

  describe('getAttentionTags', () => {
    // Live-read: a settings-tab edit applies to the next heatmap render.
    it('should reflect a live settings change', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.attentionTags = ['#todo'];
      expect(provider.getAttentionTags()).toEqual(['#todo']);
    });
  });

  describe('getInnerAttentionTags', () => {
    it('should reflect a live settings change', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.innerAttentionTags = ['#blocked'];
      expect(provider.getInnerAttentionTags()).toEqual(['#blocked']);
    });
  });

  describe('getSquareAttentionTags', () => {
    it('should reflect a live settings change', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.squareAttentionTags = ['#broken'];
      expect(provider.getSquareAttentionTags()).toEqual(['#broken']);
    });
  });

  describe('getAttentionMarkerColors', () => {
    it('should reflect live settings changes of all colors', () => {
      const host = makeHost(180);
      const provider = new ConfigProviderDefault(host, {});
      host.settings.attentionRingColor = '#111111';
      host.settings.innerAttentionRingColor = '#222222';
      host.settings.squareAttentionColor = '#333333';
      expect(provider.getAttentionMarkerColors()).toEqual({ outer: '#111111', inner: '#222222', square: '#333333' });
    });
  });
});
