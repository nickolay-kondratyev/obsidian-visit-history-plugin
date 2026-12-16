import { describe, expect, it } from 'vitest';
import { LastHeatmapFolderStore, VaultLocalStorage } from './LastHeatmapFolderStore';

/** In-memory stand-in for Obsidian's vault-scoped localStorage (null clears, like the real one). */
class FakeVaultLocalStorage implements VaultLocalStorage {
  readonly entries = new Map<string, unknown>();

  loadLocalStorage(key: string): unknown {
    return this.entries.has(key) ? this.entries.get(key) : null;
  }

  saveLocalStorage(key: string, data: unknown): void {
    if (data === null) {
      this.entries.delete(key);
    } else {
      this.entries.set(key, data);
    }
  }
}

function setup(): { store: LastHeatmapFolderStore; storage: FakeVaultLocalStorage } {
  const storage = new FakeVaultLocalStorage();
  return { store: new LastHeatmapFolderStore(storage), storage };
}

describe('LastHeatmapFolderStore', () => {
  describe('get', () => {
    it('should return undefined (vault root) when nothing is stored yet', () => {
      const { store } = setup();

      expect(store.get()).toBeUndefined();
    });

    it('should return undefined (vault root) for a non-string stored value', () => {
      // GIVEN a hand-edited, corrupt entry
      const { store, storage } = setup();
      storage.entries.set(LastHeatmapFolderStore.STORAGE_KEY, 42);

      expect(store.get()).toBeUndefined();
    });

    it('should return undefined (vault root) for an empty stored string', () => {
      const { store, storage } = setup();
      storage.entries.set(LastHeatmapFolderStore.STORAGE_KEY, '');

      expect(store.get()).toBeUndefined();
    });
  });

  describe('set', () => {
    it('should return the folder from get after it was set', () => {
      const { store } = setup();

      store.set('Projects/Alpha');

      expect(store.get()).toBe('Projects/Alpha');
    });

    it('should persist the folder in the vault localStorage (survives a new store instance)', () => {
      const { store, storage } = setup();

      store.set('Projects');

      expect(new LastHeatmapFolderStore(storage).get()).toBe('Projects');
    });

    it('should clear the stored entry when set back to the vault root', () => {
      // GIVEN a stored folder
      const { store, storage } = setup();
      store.set('Projects');
      // WHEN the user goes back to the vault root
      store.set(undefined);
      // THEN no entry is left
      expect(storage.entries.has(LastHeatmapFolderStore.STORAGE_KEY)).toBe(false);
    });

    it('should notify listeners when the folder changes', () => {
      const { store } = setup();
      let calls = 0;
      store.onChange(() => calls++);

      store.set('Projects');

      expect(calls).toBe(1);
    });

    it('should NOT notify listeners when the same folder is set again', () => {
      // GIVEN a stored folder
      const { store } = setup();
      store.set('Projects');
      let calls = 0;
      store.onChange(() => calls++);
      // WHEN the same folder is reported again (e.g. a view remount)
      store.set('Projects');
      // THEN nothing fires
      expect(calls).toBe(0);
    });

    it('should NOT notify a listener after it unsubscribed', () => {
      const { store } = setup();
      let calls = 0;
      const unsubscribe = store.onChange(() => calls++);
      unsubscribe();

      store.set('Projects');

      expect(calls).toBe(0);
    });
  });
});
