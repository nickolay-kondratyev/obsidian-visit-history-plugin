import { describe, expect, it } from 'vitest';
import { AttentionMarkersSettingSection, type AttentionMarkersSettingsHost } from './AttentionMarkersSettingSection';
import { AttentionMarkerDefaults, type AttentionMarkerSetting } from '../viewModel/AttentionMarkerSetting';
import { DEFAULT_NEW_MARKER_COLOR } from '../viewModel/AttentionMarkerColor';

/** A host over the three default markers that records saves and change notifications. */
class SpyHost implements AttentionMarkersSettingsHost {
  readonly settings: { attentionMarkers: AttentionMarkerSetting[] } = { attentionMarkers: AttentionMarkerDefaults.markers() };
  saveCount = 0;
  changeCount = 0;

  saveSettings(): Promise<void> {
    this.saveCount += 1;
    return Promise.resolve();
  }

  onAttentionMarkersChanged(): void {
    this.changeCount += 1;
  }
}

function build(): { section: AttentionMarkersSettingSection; host: SpyHost } {
  const host = new SpyHost();
  return { section: new AttentionMarkersSettingSection(host), host };
}

const NO_RERENDER = (): void => {};

describe('AttentionMarkersSettingSection', () => {
  describe('definition', () => {
    it('should be headed "Heatmap attention markers"', () => {
      expect(build().section.definition(NO_RERENDER).heading).toBe('Heatmap attention markers');
    });

    it('should list the description row, one row per marker, then the add row', () => {
      const names = build().section.definition(NO_RERENDER).items?.map(item => item.name);

      expect(names).toEqual(['How markers stack', '', '', '', 'New marker']);
    });

    it('should explain that a lower order is further out and ties sort by tags', () => {
      const about = build().section.definition(NO_RERENDER).items?.[0];
      const desc = about && 'desc' in about ? about.desc : undefined;

      expect(desc).toMatch(/lower order is further out; equal orders sort alphabetically by tags/);
    });

    it('should list one row per marker after a marker is added', async () => {
      const { section } = build();
      await section.addMarker();

      expect(section.definition(NO_RERENDER).items).toHaveLength(6);
    });
  });

  describe('labels', () => {
    it('should name the shapes clearly', () => {
      expect(AttentionMarkersSettingSection.SHAPE_LABELS).toEqual({ circle: 'Circle (ring)', square: 'Square' });
    });
  });

  describe('addMarker', () => {
    it('should append a tagless ring one order past the highest', async () => {
      const { section, host } = build();

      await section.addMarker();

      expect(host.settings.attentionMarkers[3]).toEqual({ shape: 'circle', tags: [], color: DEFAULT_NEW_MARKER_COLOR, order: 4 });
    });

    it('should give the first marker of an empty list order 1', async () => {
      const { section, host } = build();
      host.settings.attentionMarkers = [];

      await section.addMarker();

      expect(host.settings.attentionMarkers[0]?.order).toBe(1);
    });

    it('should save and re-render open heatmaps', async () => {
      const { section, host } = build();

      await section.addMarker();

      expect([host.saveCount, host.changeCount]).toEqual([1, 1]);
    });
  });

  describe('removeMarker', () => {
    it('should remove only the marker at the index', async () => {
      const { section, host } = build();

      await section.removeMarker(1);

      expect(host.settings.attentionMarkers.map(m => m.order)).toEqual([1, 3]);
    });

    it('should save and re-render open heatmaps', async () => {
      const { section, host } = build();

      await section.removeMarker(0);

      expect([host.saveCount, host.changeCount]).toEqual([1, 1]);
    });

    it('should ignore an out-of-range index without saving', async () => {
      const { section, host } = build();

      await section.removeMarker(3);

      expect([host.settings.attentionMarkers.length, host.saveCount]).toEqual([3, 0]);
    });
  });

  describe('undoRemove', () => {
    it('should put the removed marker back at its old position', async () => {
      // GIVEN the middle marker was removed
      const { section, host } = build();
      const before = host.settings.attentionMarkers.map(m => m.order);
      await section.removeMarker(1);

      // WHEN the user undoes the remove
      await section.undoRemove();

      // THEN the list is as before
      expect(host.settings.attentionMarkers.map(m => m.order)).toEqual(before);
    });

    it('should offer no undo before any remove', () => {
      const { section } = build();

      expect(section.canUndoRemove()).toBe(false);
    });

    it('should offer no second undo after an undo', async () => {
      const { section } = build();
      await section.removeMarker(0);

      await section.undoRemove();

      expect(section.canUndoRemove()).toBe(false);
    });

    it('should append when the old position is past the list end', async () => {
      // GIVEN the last marker was removed, then another one
      const { section, host } = build();
      await section.removeMarker(2);
      const lastRemovedOrder = 1;
      await section.removeMarker(0);

      // WHEN undoing (restores only the latest remove)
      await section.undoRemove();

      // THEN it is back at index 0
      expect(host.settings.attentionMarkers[0]?.order).toBe(lastRemovedOrder);
    });
  });

  describe('setShape', () => {
    it('should store a new shape', async () => {
      const { section, host } = build();

      await section.setShape(1, 'square');

      expect(host.settings.attentionMarkers[1]?.shape).toBe('square');
    });

    it('should not persist an unknown shape', async () => {
      const { section, host } = build();

      await section.setShape(1, 'triangle');

      expect([host.settings.attentionMarkers[1]?.shape, host.saveCount]).toEqual(['circle', 0]);
    });
  });

  describe('setTagsText', () => {
    it('should store typed text as the normalized tag list', async () => {
      const { section, host } = build();

      await section.setTagsText(2, 'todo, #Review review');

      expect(host.settings.attentionMarkers[2]?.tags).toEqual(['#todo', '#Review']);
    });

    it('should leave the other markers alone', async () => {
      const { section, host } = build();

      await section.setTagsText(2, '#todo');

      expect(host.settings.attentionMarkers[1]?.tags).toEqual(['#decision', '#action']);
    });

    it('should re-render open heatmaps', async () => {
      const { section, host } = build();

      await section.setTagsText(0, '#broken');

      expect(host.changeCount).toBe(1);
    });

    it('should ignore an index past the list without saving', async () => {
      const { section, host } = build();

      await section.setTagsText(9, '#todo');

      expect(host.saveCount).toBe(0);
    });
  });

  describe('setColor', () => {
    it('should store a picked color, lowercased', async () => {
      const { section, host } = build();

      await section.setColor(0, '#AABBCC');

      expect(host.settings.attentionMarkers[0]?.color).toBe('#aabbcc');
    });

    it('should not persist an invalid color', async () => {
      const { section, host } = build();
      const before = host.settings.attentionMarkers[0]?.color;

      await section.setColor(0, 'orange');

      expect([host.settings.attentionMarkers[0]?.color, host.saveCount]).toEqual([before, 0]);
    });
  });

  describe('setOrderText', () => {
    it.each([['7', 7], ['0', 0], ['-2', -2]])('should store the whole number %s', async (text, order) => {
      const { section, host } = build();

      await section.setOrderText(0, text);

      expect(host.settings.attentionMarkers[0]?.order).toBe(order);
    });

    it.each([[''], ['1.5'], ['abc'], [' ']])('should not persist the non-whole-number text "%s"', async (text) => {
      const { section, host } = build();

      await section.setOrderText(0, text);

      expect([host.settings.attentionMarkers[0]?.order, host.saveCount]).toEqual([1, 0]);
    });

    it('should keep the row in place (rows never re-sort while editing)', async () => {
      const { section, host } = build();

      await section.setOrderText(0, '99');

      expect(host.settings.attentionMarkers.map(m => m.order)).toEqual([99, 2, 3]);
    });
  });
});
