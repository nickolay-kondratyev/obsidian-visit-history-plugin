import { Plugin, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import { SettingsSanitizer, VisitHistoryPluginSettings } from './settings';
import { PluginFactory } from './core/init/PluginFactory';
import { HiddenFileUtil } from './core/util/file/hidden/HiddenFileUtil';
import { HiddenFileUtilDefault } from './core/util/file/hidden/impl/HiddenFileUtilDefault';
import { VhTopDirRenameMigrationService } from './core/service/migration/VhTopDirRenameMigrationService';
import { VhPluginDataMoveMigrationService } from './core/service/migration/VhPluginDataMoveMigrationService';
import { VhUserScopeMigrationService } from './core/service/migration/VhUserScopeMigrationService';
import { UserNotifier } from './core/util/userComm/UserNotifier';
import { UserNotifierDefault } from './core/util/userComm/impl/UserNotifierDefault';
import { CSS_CLASS_HEATMAP_ACTIVE, VaultTreemapView, VIEW_TYPE_TREEMAP } from './view/VaultTreemapView';
import { HeatmapLeafCandidate, HeatmapLeafFinder } from './view/HeatmapLeafFinder';
import { HeatmapViewStateCodec } from './viewModel/HeatmapViewState';
import { HeatmapStatusBarButton } from './statusBar/HeatmapStatusBarButton';
import { NoteAgeStatusBarItem } from './statusBar/NoteAgeStatusBarItem';
import { VisitHistorySettingTab } from './settingsTab/VisitHistorySettingTab';
import { INLINE_NOTE_ACTION_NAME } from './core/service/inlineNote/impl/ModalInlineNoteDialogs';
import { ReadingViewEmbedIconProcessor } from './editorChrome/embedInlineIcon/ReadingViewEmbedIconProcessor';
import { LivePreviewEmbedIconExtension } from './editorChrome/embedInlineIcon/LivePreviewEmbedIconExtension';
import { GitMtimeRestoreTexts } from './core/service/gitMtimeRestore/GitMtimeRestoreTexts';
import { VISIT_HISTORY_API_READY_EVENT, VisitHistoryApi } from './api/VisitHistoryApi';

// ── VisitHistoryPlugin ────────────────────────────────────────────────────────
export default class VisitHistoryPlugin extends Plugin {
  settings!: VisitHistoryPluginSettings;
  userNotifier!: UserNotifier;
  /**
   * PUBLIC cross-plugin API (read-only; contract + docs: src/api/VisitHistoryApi.ts,
   * API.md). Other plugins read `app.plugins.getPlugin('visit-history')?.api`.
   * undefined before onload wires it and after unload. Never rename.
   */
  api: VisitHistoryApi | undefined;
  // Optional: onunload must not throw when onload failed before wiring.
  private factory?: PluginFactory;
  // Optional: wired in onload (initVaultTreeMapView); saveSettings tolerates its absence.
  private heatmapStatusBarButton?: HeatmapStatusBarButton;
  // Guards pinUserNameAndStartRecording: its awaits (modal, migration) can
  // straddle a plugin unload, and activating recording on an unloaded
  // Component would leak its registered listeners forever.
  private unloaded = false;

  async onload() {
    await this.loadSettings();

    const hiddenFileUtil = new HiddenFileUtilDefault(this.app);
    // Two chained one-shot migrations run FIRST — before user-name resolution:
    // the user-name modal lists `.plugin_data/visit_history/user` for joinable
    // identities, so any not-yet-relocated data would hide them. (onLayoutReady
    // fires after onload completes, so these awaits settle before the modal
    // opens.) Ancient vaults chain through both: `.visit_history` →
    // `__visit_history` (rename), then `__visit_history` files →
    // `.plugin_data/visit_history` (move).
    try {
      // TODO(cleanup): remove after 2026-October (see VhTopDirRenameMigrationService).
      await new VhTopDirRenameMigrationService(hiddenFileUtil, new UserNotifierDefault(this))
        .migrateIfLegacyPresent();
    } catch (error) {
      // Never blocks load: legacy dir stays untouched, retried on next load.
      console.error('[VHP][main] VH top-dir rename migration failed', error);
    }
    try {
      // TODO(cleanup): remove after 2027-February (see VhPluginDataMoveMigrationService).
      await new VhPluginDataMoveMigrationService(hiddenFileUtil).migrateIfLegacyPresent();
    } catch (error) {
      // Never blocks load: legacy files stay untouched, retried on next load.
      console.error('[VHP][main] VH plugin-data move migration failed', error);
    }

    // The factory wires only NAME-INDEPENDENT parts (heatmap reads, doc-id
    // assignment) — the plugin fully loads without a pinned user name.
    const factory = new PluginFactory(this);
    this.factory = factory;
    this.userNotifier = factory.userNotifier;

    this.initVaultTreeMapView(factory);
    this.initInlineNote(factory);
    this.initGitMtimeRestore(factory);

    this.addSettingTab(new VisitHistorySettingTab(
      this.app,
      this,
      factory.docIdBackfillService,
      this.userNotifier,
    ));

    // Deferred: user-name pin (modal on unpinned devices) + everything that
    // writes user-scoped VH data — onLayoutReady keeps UI and file IO off
    // the load path.
    this.app.workspace.onLayoutReady(() => {
      // Published only now: before layout-ready the vault may not be fully
      // indexed, and the API would answer `undefined` for not-yet-listed files.
      // So `api` present == ready — consumers never need to poll a status.
      this.exposeApi(factory.visitHistoryApi);
      // FIRST: a doc already open at plugin enable got no leaf-change — sync
      // it onto the dispatch chain BEFORE activation enqueues its replay.
      factory.focusTracker.syncWithActiveLeaf();
      void this.pinUserNameAndStartRecording(factory, hiddenFileUtil);
    });
  }

  /**
   * Publishes the public API: the `api` field for plugins checking AFTER us,
   * plus the ready event for those that checked first and listen for it.
   */
  private exposeApi(api: VisitHistoryApi): void {
    // onLayoutReady is not Component-tied: never publish a dead plugin's API.
    if (this.unloaded) {
      return;
    }
    this.api = api;
    this.app.workspace.trigger(VISIT_HISTORY_API_READY_EVENT, api);
  }

  /**
   * Resolves the user name (already-pinned devices resolve silently; others
   * get the confirmation modal) and activates VH recording. A dismissed
   * modal pins nothing: no VH is recorded this session and the modal shows
   * again on the next plugin start.
   */
  private async pinUserNameAndStartRecording(
    factory: PluginFactory,
    hiddenFileUtil: HiddenFileUtil,
  ): Promise<void> {
    // onLayoutReady is not Component-tied: unloading before layout-ready must
    // not open the name modal (dispose() already ran — nothing would close it).
    if (this.unloaded) {
      return;
    }
    try {
      const userName = await factory.userNameProvider.getUserName();
      if (userName === null || this.unloaded) {
        return;
      }
      try {
        // Legacy-layout move BEFORE recording activates, so new visits can
        // never be written to the legacy location mid-move.
        // TODO(cleanup): remove after 2026-October (see VhUserScopeMigrationService).
        await new VhUserScopeMigrationService(hiddenFileUtil, userName).migrateIfLegacyPresent();
      } catch (error) {
        // Never blocks recording: new visits go to the user-scoped layout,
        // legacy dirs stay untouched, and the migration retries on next load.
        console.error('[VHP][main] user-scope VH migration failed', error);
      }
      // Re-check after the migration await: unloading mid-migration must not
      // activate recording (nor write the README) on a dead plugin.
      if (this.unloaded) {
        return;
      }
      factory.activateUserScopedRecording(userName);
    } catch (error) {
      console.error('[VHP][main] user-name resolution failed — no VH recording this session', error);
    }
  }

  private initVaultTreeMapView(pluginFactory: PluginFactory) {
    this.registerView(
      VIEW_TYPE_TREEMAP,
      (leaf) => new VaultTreemapView(leaf, pluginFactory),
    );

    /** Opens the heatmap in a new leaf, optionally drilled into a folder. */
    const openHeatmap = (folderPath?: string) => {
      void this.app.workspace.getLeaf(true).setViewState({
        type: VIEW_TYPE_TREEMAP,
        active: true,
        state: { folderPath },
      });
    };

    /**
     * Shows an existing heatmap leaf AND makes it the active leaf. WHY both:
     * revealLeaf only selects the tab (verified on 1.12.7) — the previously
     * active note would stay active (status bar, commands, focus tracking).
     */
    const revealAndActivate = (leaf: WorkspaceLeaf) => {
      // Activate only once revealed: revealLeaf first loads a deferred leaf.
      void this.app.workspace.revealLeaf(leaf)
        .then(() => this.app.workspace.setActiveLeaf(leaf, { focus: true }))
        // WHY: a leaf closed between lookup and reveal (or a failing deferred
        // load) must not surface as an unhandled rejection.
        .catch((error: unknown) => console.error('[VHP][main] heatmap reveal failed', error));
    };

    // Vault-level open (command + ribbon): if ANY heatmap is already open
    // (at the root, drilled into a folder, or folder-targeted), reveal that
    // tab silently — keeping its filter, drill and other choices — instead of
    // opening a duplicate. Otherwise open at the folder last viewed in any
    // heatmap (filters and config are sticky in settings.heatmap; the folder
    // position is remembered in LastHeatmapFolderStore) so closing and
    // reopening the heatmap keeps the user's place.
    const revealOrOpenVaultHeatmap = () => {
      const existing = this.findExistingHeatmapLeaf();
      if (existing !== null) {
        revealAndActivate(existing);
        return;
      }
      openHeatmap(pluginFactory.lastHeatmapFolderStore.get());
    };

    this.addCommand({
      id: 'open-vault-heatmap',
      name: 'Open vault heatmap',
      callback: () => revealOrOpenVaultHeatmap(),
    });

    this.addRibbonIcon('layout-grid', 'Open vault heatmap', () => revealOrOpenVaultHeatmap());

    // Status-bar button: reopen the heatmap at the folder last viewed in ANY
    // heatmap. A heatmap already showing that folder is revealed instead of
    // duplicated; the vault root reuses the vault-level open (revelation of an
    // already-open heatmap).
    const openHeatmapAtLastFolder = () => {
      const folderPath = pluginFactory.lastHeatmapFolderStore.get();
      if (folderPath === undefined) {
        revealOrOpenVaultHeatmap();
        return;
      }
      const existing = HeatmapLeafFinder.firstLeafAtFolder(this.heatmapLeafCandidates(), folderPath);
      if (existing !== null) {
        revealAndActivate(existing);
        return;
      }
      openHeatmap(folderPath);
    };
    this.heatmapStatusBarButton = new HeatmapStatusBarButton(
      this,
      pluginFactory.lastHeatmapFolderStore,
      () => pluginFactory.configProvider.isHeatmapStatusBarButtonShown(),
      openHeatmapAtLastFolder,
    );

    // Active note's modified/created ages, on its heatmap color — quick staleness read on opening a note.
    new NoteAgeStatusBarItem(this, pluginFactory.visitHistoryApi);

    // Hide the status bar while the heatmap view is the ACTIVE view.
    // CSS-only (body class → styles.css): removing the class restores the
    // status bar to whatever state it had before entering the heatmap.
    const updateStatusBarVisibility = () => {
      const heatmapActive = this.app.workspace.getActiveViewOfType(VaultTreemapView) !== null;
      document.body.toggleClass(CSS_CLASS_HEATMAP_ACTIVE, heatmapActive);
    };
    this.registerEvent(this.app.workspace.on('active-leaf-change', updateStatusBarVisibility));
    // Plugin unload must not leave the status bar hidden.
    this.register(() => document.body.removeClass(CSS_CLASS_HEATMAP_ACTIVE));
    updateStatusBarVisibility();

    // File-tree context menu: open the heatmap drilled into the folder.
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!(file instanceof TFolder)) return;
        menu.addItem(item =>
          item
            .setTitle('Open heatmap for folder')
            .setIcon('layout-grid')
            .onClick(() => openHeatmap(file.path)),
        );
      }),
    );
  }

  /**
   * "Restore modified times from git": this command and the heatmap banner's
   * button both call the same `gitMtimeRestoreAction.run()`.
   */
  private initGitMtimeRestore(pluginFactory: PluginFactory) {
    this.addCommand({
      id: 'restore-modified-times-from-git',
      name: GitMtimeRestoreTexts.ACTION_NAME,
      callback: () => void pluginFactory.gitMtimeRestoreAction.run(),
    });
  }

  /**
   * Re-reads every open heatmap (all windows) at once — after changes the
   * views' live update does not cover (or covers only after its debounce):
   * restored modified times, newly recorded visit sessions (VH files are
   * invisible to the Vault API) and edited attention markers.
   */
  refreshOpenHeatmaps(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TREEMAP)) {
      if (leaf.view instanceof VaultTreemapView) {
        leaf.view.refresh().catch(error => console.error('[VHP][main] heatmap refresh failed', error));
      }
    }
  }

  /** Attention markers were edited (settings tab): re-render open heatmaps + tell public API subscribers. */
  onAttentionMarkersChanged(): void {
    this.refreshOpenHeatmaps();
    this.factory?.notifyAttentionMarkersChanged();
  }

  /**
   * "Inline note (visit history aware)", started FROM the note to inline
   * (note2): file context menu (explorer / tab menu) + a command for the
   * active note. Offered for every `.md` file; the action itself refuses
   * (with reasons) whatever it can't inline. Plus an icon on the embed
   * `![[note2]]` itself when it is note2's only link (reading view + live
   * preview; both clean up after themselves on unload).
   */
  private initInlineNote(pluginFactory: PluginFactory) {
    const isMarkdownFile = (file: unknown): file is TFile => file instanceof TFile && file.extension === 'md';

    this.addCommand({
      id: 'inline-note',
      name: INLINE_NOTE_ACTION_NAME,
      checkCallback: (checking) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!isMarkdownFile(activeFile)) return false;
        if (!checking) void pluginFactory.inlineNoteAction.run(activeFile);
        return true;
      },
    });

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!isMarkdownFile(file)) return;
        menu.addItem(item =>
          item
            .setTitle(INLINE_NOTE_ACTION_NAME)
            .setIcon('merge')
            .onClick(() => void pluginFactory.inlineNoteAction.run(file)),
        );
      }),
    );

    const embedIconRule = pluginFactory.embedInlineIconRule;
    this.registerEvent(this.app.metadataCache.on('resolved', () => embedIconRule.onLinksResolved()));
    this.registerEvent(this.app.metadataCache.on('deleted', () => embedIconRule.onLinksResolved()));
    const readingViewEmbedIcons = new ReadingViewEmbedIconProcessor(pluginFactory.embedInlineIconDecorator);
    this.registerMarkdownPostProcessor(readingViewEmbedIcons.process);
    this.register(() => readingViewEmbedIcons.teardown());
    // Unregistered by Obsidian on unload, which destroy()s each view's plugin.
    this.registerEditorExtension(LivePreviewEmbedIconExtension.create(pluginFactory.embedInlineIconDecorator));
  }

  /** An already-open heatmap leaf (any state), or null when none. */
  private findExistingHeatmapLeaf(): WorkspaceLeaf | null {
    return HeatmapLeafFinder.firstLeaf(this.heatmapLeafCandidates());
  }

  /**
   * Every open heatmap leaf (spans popouts — getLeavesOfType enumerates all
   * windows) with the facts the pure HeatmapLeafFinder selects on.
   */
  private heatmapLeafCandidates(): HeatmapLeafCandidate<WorkspaceLeaf>[] {
    return this.app.workspace
      .getLeavesOfType(VIEW_TYPE_TREEMAP)
      .map((leaf) => {
        const view = leaf.view;
        if (view instanceof VaultTreemapView) {
          return { leaf, currentFolderPath: view.getCurrentFolderPath() };
        }
        // Deferred (restored, never-shown background tab): no VaultTreemapView
        // yet — read its saved state, else the status-bar folder match would
        // miss it.
        const saved = HeatmapViewStateCodec.parse(leaf.getViewState().state);
        return { leaf, currentFolderPath: saved.currentFolderPath };
      });
  }

  onunload() {
    this.unloaded = true;
    // Consumers must not keep reaching a dead plugin through `getPlugin(...).api`.
    this.api = undefined;
    // Best-effort flush of an in-progress V3 focus session. The append is
    // async and unload cannot await it — on a hard app quit the last open
    // session may be lost (accepted limitation). Safe with no pinned name
    // (recording never activated). Also closes a still-open user-name modal.
    this.factory?.dispose();
  }

  async loadSettings() {
    // Sanitized at the boundary: see SettingsSanitizer for WHY.
    this.settings = SettingsSanitizer.sanitize(await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    // Every settings save re-applies the button's visibility: the settings
    // tab's toggle (declarative or imperative) then takes effect live.
    this.heatmapStatusBarButton?.syncVisibility();
  }
}
