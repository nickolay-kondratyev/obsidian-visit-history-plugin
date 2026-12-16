import { describe, expect, it } from 'vitest';
import type {
  App,
  SettingDefinitionControl,
  SettingDefinitionGroup,
  SettingColorControl,
  SettingNumberControl,
  SettingTextControl,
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
import {
  DEFAULT_INNER_ATTENTION_RING_COLOR,
  DEFAULT_OUTER_ATTENTION_RING_COLOR,
  DEFAULT_SQUARE_ATTENTION_COLOR,
} from '../viewModel/AttentionMarkerColor';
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
    {} as unknown as VisitHistoryPlugin,
    {} as unknown as DocIdBackfillService,
    {} as unknown as UserNotifier,
  );
}

/** A plugin fake that records how many times saveSettings() ran. */
interface SpyPlugin {
  settings: {
    idleTimeoutSeconds: number;
    attentionTags: string[];
    innerAttentionTags: string[];
    attentionRingColor: string;
    innerAttentionRingColor: string;
    squareAttentionTags: string[];
    squareAttentionColor: string;
  };
  saveCount: number;
  refreshCount: number;
  saveSettings: () => Promise<void>;
  refreshOpenHeatmaps: () => void;
}

/**
 * setControlValue persists onto the real plugin object, so it needs a plugin
 * with a live settings bag and a recordable save (unlike the hollow buildTab).
 */
function buildTabWithSpyPlugin(): { tab: VisitHistorySettingTab; plugin: SpyPlugin } {
  const plugin: SpyPlugin = {
    settings: {
      idleTimeoutSeconds: DEFAULT_IDLE_TIMEOUT_SECONDS,
      attentionTags: ['#decision'],
      innerAttentionTags: ['#wait'],
      attentionRingColor: DEFAULT_OUTER_ATTENTION_RING_COLOR,
      innerAttentionRingColor: DEFAULT_INNER_ATTENTION_RING_COLOR,
      squareAttentionTags: ['#fail'],
      squareAttentionColor: DEFAULT_SQUARE_ATTENTION_COLOR,
    },
    saveCount: 0,
    refreshCount: 0,
    saveSettings(): Promise<void> {
      this.saveCount += 1;
      return Promise.resolve();
    },
    refreshOpenHeatmaps(): void {
      this.refreshCount += 1;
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

/** Item `index` of the attention-markers group: 0 outer tags, 1 outer color, 2 inner tags, 3 inner color, 4 square tags, 5 square color. */
function attentionMarkersItem(index: number): SettingDefinitionControl {
  return attentionMarkersGroup().items?.[index] as SettingDefinitionControl;
}

function attentionTagsControl(): SettingTextControl {
  return attentionMarkersItem(0).control as SettingTextControl;
}

function outerRingColorControl(): SettingColorControl {
  return attentionMarkersItem(1).control as SettingColorControl;
}

function innerAttentionTagsControl(): SettingTextControl {
  return attentionMarkersItem(2).control as SettingTextControl;
}

function innerRingColorControl(): SettingColorControl {
  return attentionMarkersItem(3).control as SettingColorControl;
}

function squareAttentionTagsControl(): SettingTextControl {
  return attentionMarkersItem(4).control as SettingTextControl;
}

function squareColorControl(): SettingColorControl {
  return attentionMarkersItem(5).control as SettingColorControl;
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

    it('should expose the attention-tags control as a text input', () => {
      expect(attentionTagsControl().type).toBe('text');
    });

    it('should bind the attention-tags control to the persisted settings key', () => {
      expect(attentionTagsControl().key).toBe('attentionTags');
    });

    it('should default the attention-tags control to the shared defaults as text', () => {
      expect(attentionTagsControl().defaultValue).toBe('#decision, #action');
    });

    it('should group the marker settings under the attention-markers heading', () => {
      expect(attentionMarkersGroup().heading).toBe('Heatmap attention markers');
    });

    it('should name the marker settings outer ring first, then inner ring, then square', () => {
      const names = [0, 1, 2, 3, 4, 5].map(i => attentionMarkersItem(i).name);

      expect(names).toEqual([
        'Outer ring tags', 'Outer ring color', 'Inner ring tags', 'Inner ring color', 'Square tags', 'Square color',
      ]);
    });

    it('should bind the square-tags control to its own settings key', () => {
      expect(squareAttentionTagsControl().key).toBe('squareAttentionTags');
    });

    it('should default the square-tags control to #fail, #failure as text', () => {
      expect(squareAttentionTagsControl().defaultValue).toBe('#fail, #failure');
    });

    it('should expose the square color as a color control on its key', () => {
      const control = squareColorControl();

      expect([control.type, control.key, control.defaultValue])
        .toEqual(['color', 'squareAttentionColor', DEFAULT_SQUARE_ATTENTION_COLOR]);
    });

    it('should bind the inner-tags control to its own settings key', () => {
      expect(innerAttentionTagsControl().key).toBe('innerAttentionTags');
    });

    it('should default the inner-tags control to #wait as text', () => {
      expect(innerAttentionTagsControl().defaultValue).toBe('#wait');
    });

    it('should expose the outer ring color as a color control on its key', () => {
      const control = outerRingColorControl();

      expect([control.type, control.key, control.defaultValue])
        .toEqual(['color', 'attentionRingColor', DEFAULT_OUTER_ATTENTION_RING_COLOR]);
    });

    it('should expose the inner ring color as a color control on its key', () => {
      const control = innerRingColorControl();

      expect([control.type, control.key, control.defaultValue])
        .toEqual(['color', 'innerAttentionRingColor', DEFAULT_INNER_ATTENTION_RING_COLOR]);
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

  describe('attention tags as text', () => {
    it('should read the stored list as comma-separated text', () => {
      // GIVEN stored tags ['#decision']
      const { tab } = buildTabWithSpyPlugin();
      // WHEN Obsidian reads the control value
      // THEN it gets text
      expect(tab.getControlValue('attentionTags')).toBe('#decision');
    });

    it('should read other keys straight from the settings', () => {
      const { tab } = buildTabWithSpyPlugin();

      expect(tab.getControlValue('idleTimeoutSeconds')).toBe(DEFAULT_IDLE_TIMEOUT_SECONDS);
    });

    it('should store typed text as the normalized tag list', async () => {
      // GIVEN a tab over a plugin with recordable save
      const { tab, plugin } = buildTabWithSpyPlugin();
      // WHEN the user types tags without '#' and with a duplicate
      await tab.setControlValue('attentionTags', 'todo, #Review review');
      // THEN the canonical list is stored
      expect(plugin.settings.attentionTags).toEqual(['#todo', '#Review']);
    });

    it('should read back the typed text while it still means the stored list', async () => {
      // GIVEN the user typed a trailing separator (mid-typing a second tag)
      const { tab } = buildTabWithSpyPlugin();
      await tab.setControlValue('attentionTags', '#decision, ');
      // WHEN Obsidian re-reads the control value
      // THEN the typed text comes back unchanged (the separator is not eaten)
      expect(tab.getControlValue('attentionTags')).toBe('#decision, ');
    });

    it('should read the canonical text when the stored list changed elsewhere', async () => {
      // GIVEN typed text, then the stored list replaced outside the field
      const { tab, plugin } = buildTabWithSpyPlugin();
      await tab.setControlValue('attentionTags', 'todo,');
      plugin.settings.attentionTags = ['#action'];
      // WHEN Obsidian re-reads the control value
      // THEN it reflects the stored list
      expect(tab.getControlValue('attentionTags')).toBe('#action');
    });

    it('should re-render open heatmaps after a change', async () => {
      // GIVEN a tab over a plugin with recordable refresh (debounce is synchronous in tests)
      const { tab, plugin } = buildTabWithSpyPlugin();
      // WHEN the tags change
      await tab.setControlValue('attentionTags', '#todo');
      // THEN open heatmaps are refreshed
      expect(plugin.refreshCount).toBe(1);
    });
  });

  describe('inner attention tags as text', () => {
    it('should read the stored inner list as text', () => {
      const { tab } = buildTabWithSpyPlugin();

      expect(tab.getControlValue('innerAttentionTags')).toBe('#wait');
    });

    it('should store typed inner text as the normalized tag list', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('innerAttentionTags', 'blocked, #Wait wait');

      expect(plugin.settings.innerAttentionTags).toEqual(['#blocked', '#Wait']);
    });

    it('should leave the outer list alone when the inner list changes', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('innerAttentionTags', '#blocked');

      expect(plugin.settings.attentionTags).toEqual(['#decision']);
    });

    it('should read back typed inner text per field (not the outer field\'s text)', async () => {
      // GIVEN both fields mid-typing with trailing separators
      const { tab } = buildTabWithSpyPlugin();
      await tab.setControlValue('attentionTags', '#decision, ');
      await tab.setControlValue('innerAttentionTags', '#wait, ');
      // WHEN Obsidian re-reads the inner control
      // THEN the inner field's own typed text comes back
      expect(tab.getControlValue('innerAttentionTags')).toBe('#wait, ');
    });

    it('should re-render open heatmaps after an inner change', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('innerAttentionTags', '#blocked');

      expect(plugin.refreshCount).toBe(1);
    });
  });

  describe('square attention tags as text', () => {
    it('should store typed square text as the normalized tag list', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('squareAttentionTags', 'broken, #Fail');

      expect(plugin.settings.squareAttentionTags).toEqual(['#broken', '#Fail']);
    });

    it('should re-render open heatmaps after a square change', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('squareAttentionTags', '#broken');

      expect(plugin.refreshCount).toBe(1);
    });
  });

  describe('marker colors', () => {
    it('should store a picked outer color, lowercased', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('attentionRingColor', '#AABBCC');

      expect(plugin.settings.attentionRingColor).toBe('#aabbcc');
    });

    it('should store a picked inner color', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('innerAttentionRingColor', '#112233');

      expect(plugin.settings.innerAttentionRingColor).toBe('#112233');
    });

    it('should store a picked square color, lowercased', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('squareAttentionColor', '#FF0000');

      expect(plugin.settings.squareAttentionColor).toBe('#ff0000');
    });

    it('should not persist an invalid color', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('attentionRingColor', 'orange');

      expect([plugin.settings.attentionRingColor, plugin.saveCount]).toEqual([DEFAULT_OUTER_ATTENTION_RING_COLOR, 0]);
    });

    it('should re-render open heatmaps after a color change', async () => {
      const { tab, plugin } = buildTabWithSpyPlugin();

      await tab.setControlValue('innerAttentionRingColor', '#112233');

      expect(plugin.refreshCount).toBe(1);
    });

    it('should read the stored color for the color control', () => {
      const { tab } = buildTabWithSpyPlugin();

      expect(tab.getControlValue('innerAttentionRingColor')).toBe(DEFAULT_INNER_ATTENTION_RING_COLOR);
    });
  });
});
