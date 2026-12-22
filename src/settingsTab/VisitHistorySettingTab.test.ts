import { describe, expect, it } from 'vitest';
import type {
  App,
  SettingDefinitionControl,
  SettingDefinitionGroup,
  SettingNumberControl,
  SettingToggleControl,
} from 'obsidian';
import { VisitHistorySettingTab } from './VisitHistorySettingTab';
import {
  DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES,
  DEFAULT_IDLE_TIMEOUT_SECONDS,
  DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD,
  DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON,
  MIN_IDLE_TIMEOUT_SECONDS,
} from '../settings';
import type VisitHistoryPlugin from '../main';
import type { DocIdBackfillService } from '../core/service/docId/DocIdBackfillService';
import type { UserNotifier } from '../core/util/userComm/UserNotifier';

/**
 * getSettingDefinitions() returns plain data and never renders imperative UI,
 * so the tab can be built with hollow boundary fakes and the definitions
 * inspected directly.
 */
function buildTab(): VisitHistorySettingTab {
  return new VisitHistorySettingTab(
    {} as unknown as App,
    { settings: { attentionMarkers: [] } } as unknown as VisitHistoryPlugin,
    {} as unknown as DocIdBackfillService,
    {} as unknown as UserNotifier,
  );
}

/** A plugin fake that records how many times saveSettings() ran. */
interface SpyPlugin {
  settings: {
    idleTimeoutSeconds: number;
    attentionMarkers: [];
  };
  saveCount: number;
  changeCount: number;
  saveSettings: () => Promise<void>;
  onAttentionMarkersChanged: () => void;
}

/**
 * setControlValue persists onto the real plugin object, so it needs a plugin
 * with a live settings bag and a recordable save (unlike the hollow buildTab).
 */
function buildTabWithSpyPlugin(): { tab: VisitHistorySettingTab; plugin: SpyPlugin } {
  const plugin: SpyPlugin = {
    settings: {
      idleTimeoutSeconds: DEFAULT_IDLE_TIMEOUT_SECONDS,
      attentionMarkers: [],
    },
    saveCount: 0,
    changeCount: 0,
    saveSettings(): Promise<void> {
      this.saveCount += 1;
      return Promise.resolve();
    },
    onAttentionMarkersChanged(): void {
      this.changeCount += 1;
    },
  };
  const tab = new VisitHistorySettingTab(
    {} as unknown as App,
    plugin as unknown as VisitHistoryPlugin,
    {} as unknown as DocIdBackfillService,
    {} as unknown as UserNotifier,
  );
  return { tab, plugin };
}

function idleTimeoutControl(): SettingNumberControl {
  const definition = buildTab().getSettingDefinitions()[0] as SettingDefinitionControl;
  return definition.control as SettingNumberControl;
}

function minFocusControl(): SettingNumberControl {
  const definition = buildTab().getSettingDefinitions()[1] as SettingDefinitionControl;
  return definition.control as SettingNumberControl;
}

function followFolderNotesControl(): SettingToggleControl {
  const definition = buildTab().getSettingDefinitions()[2] as SettingDefinitionControl;
  return definition.control as SettingToggleControl;
}

function statusBarButtonControl(): SettingToggleControl {
  const definition = buildTab().getSettingDefinitions()[3] as SettingDefinitionControl;
  return definition.control as SettingToggleControl;
}

function attentionMarkersGroup(): SettingDefinitionGroup {
  return buildTab().getSettingDefinitions()[4] as SettingDefinitionGroup;
}

function backfillGroup(): SettingDefinitionGroup {
  return buildTab().getSettingDefinitions()[5] as SettingDefinitionGroup;
}

describe('VisitHistorySettingTab', () => {
  describe('getSettingDefinitions', () => {
    it('should name the idle-timeout setting for search and rendering', () => {
      // GIVEN the declarative definitions
      // WHEN reading the first definition
      // THEN it carries the idle-timeout name
      const definition = buildTab().getSettingDefinitions()[0] as SettingDefinitionControl;
      expect(definition.name).toBe('Idle timeout (seconds)');
    });

    it('should expose the idle-timeout control as a number input', () => {
      // GIVEN the idle-timeout control
      // WHEN reading its type
      // THEN it is a number control
      expect(idleTimeoutControl().type).toBe('number');
    });

    it('should bind the idle-timeout control to the persisted settings key', () => {
      // GIVEN the idle-timeout control
      // WHEN reading its key
      // THEN it targets settings.idleTimeoutSeconds
      expect(idleTimeoutControl().key).toBe('idleTimeoutSeconds');
    });

    it('should constrain the idle-timeout control to the minimum', () => {
      // GIVEN the idle-timeout control
      // WHEN reading its min
      // THEN it is the shared minimum
      expect(idleTimeoutControl().min).toBe(MIN_IDLE_TIMEOUT_SECONDS);
    });

    it('should default the idle-timeout control to the shared default', () => {
      // GIVEN the idle-timeout control
      // WHEN reading its defaultValue
      // THEN it is the shared default
      expect(idleTimeoutControl().defaultValue).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should reject an out-of-range value via validate', () => {
      // GIVEN the control validate
      // WHEN validating a below-minimum value
      // THEN an inline error string is returned
      expect(idleTimeoutControl().validate?.(MIN_IDLE_TIMEOUT_SECONDS - 1)).toBeTypeOf('string');
    });

    it('should reject a non-integer value via validate', () => {
      // GIVEN the control validate
      // WHEN validating a fractional value
      // THEN an inline error string is returned
      expect(idleTimeoutControl().validate?.(MIN_IDLE_TIMEOUT_SECONDS + 0.5)).toBeTypeOf('string');
    });

    it('should accept a valid value via validate', () => {
      // GIVEN the control validate
      // WHEN validating a whole value at the minimum
      // THEN no error is returned
      expect(idleTimeoutControl().validate?.(MIN_IDLE_TIMEOUT_SECONDS)).toBeUndefined();
    });

    it('should name the min-focus setting for search and rendering', () => {
      // GIVEN the declarative definitions
      // WHEN reading the second definition
      // THEN it carries the min-focus name
      const definition = buildTab().getSettingDefinitions()[1] as SettingDefinitionControl;
      expect(definition.name).toBe('Minimum focus time (seconds)');
    });

    it('should bind the min-focus control to the persisted settings key', () => {
      // GIVEN the min-focus control
      // WHEN reading its key
      // THEN it targets settings.minFocusSecondsToRecord
      expect(minFocusControl().key).toBe('minFocusSecondsToRecord');
    });

    it('should allow zero for the min-focus control (filter disabled)', () => {
      // GIVEN the min-focus control
      // WHEN reading its min
      // THEN zero is permitted
      expect(minFocusControl().min).toBe(0);
    });

    it('should default the min-focus control to the shared default', () => {
      // GIVEN the min-focus control
      // WHEN reading its defaultValue
      // THEN it is the shared default
      expect(minFocusControl().defaultValue).toBe(DEFAULT_MIN_FOCUS_SECONDS_TO_RECORD);
    });

    it('should accept zero via the min-focus validate (filter disabled)', () => {
      // GIVEN the min-focus control validate
      // WHEN validating zero
      // THEN no error is returned
      expect(minFocusControl().validate?.(0)).toBeUndefined();
    });

    it('should reject a negative value via the min-focus validate', () => {
      // GIVEN the min-focus control validate
      // WHEN validating a negative value
      // THEN an inline error string is returned
      expect(minFocusControl().validate?.(-1)).toBeTypeOf('string');
    });

    it('should expose the follow-folder-notes control as a toggle', () => {
      expect(followFolderNotesControl().type).toBe('toggle');
    });

    it('should bind the follow-folder-notes control to the persisted settings key', () => {
      expect(followFolderNotesControl().key).toBe('heatmapFollowsFolderNotes');
    });

    it('should default the follow-folder-notes control to the shared default', () => {
      expect(followFolderNotesControl().defaultValue).toBe(DEFAULT_HEATMAP_FOLLOWS_FOLDER_NOTES);
    });

    it('should expose the status-bar-button control as a toggle', () => {
      expect(statusBarButtonControl().type).toBe('toggle');
    });

    it('should bind the status-bar-button control to the persisted settings key', () => {
      expect(statusBarButtonControl().key).toBe('showHeatmapStatusBarButton');
    });

    it('should default the status-bar-button control to the shared default', () => {
      expect(statusBarButtonControl().defaultValue).toBe(DEFAULT_SHOW_HEATMAP_STATUS_BAR_BUTTON);
    });

    it('should group the attention markers under their heading', () => {
      expect(attentionMarkersGroup().heading).toBe('Heatmap attention markers');
    });

    it('should group the backfill action under its heading', () => {
      // GIVEN the declarative definitions
      // WHEN reading the group heading
      // THEN it is the file-modifying-actions heading
      expect(backfillGroup().heading).toBe('File modifying actions');
    });

    it('should provide the backfill button via a render escape hatch', () => {
      // GIVEN the backfill group's single item
      // WHEN checking how it is expressed
      // THEN it uses render (no declarative button control exists)
      const item = backfillGroup().items?.[0];
      expect(item !== undefined && 'render' in item).toBe(true);
    });
  });

  describe('setControlValue', () => {
    it('should write the value into the plugin settings', async () => {
      // GIVEN a tab over a plugin with recordable save
      const { tab, plugin } = buildTabWithSpyPlugin();
      // WHEN a control value is set
      await tab.setControlValue('idleTimeoutSeconds', 42);
      // THEN it is persisted onto settings under the key
      expect(plugin.settings.idleTimeoutSeconds).toBe(42);
    });

    it('should trigger a save', async () => {
      // GIVEN a tab over a plugin with recordable save
      const { tab, plugin } = buildTabWithSpyPlugin();
      // WHEN a control value is set
      await tab.setControlValue('idleTimeoutSeconds', 42);
      // THEN the plugin's save path runs exactly once
      expect(plugin.saveCount).toBe(1);
    });
  });

  describe('getControlValue', () => {
    it('should read a key straight from the settings', () => {
      const { tab } = buildTabWithSpyPlugin();

      expect(tab.getControlValue('idleTimeoutSeconds')).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });
  });
});
