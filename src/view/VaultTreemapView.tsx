import { ItemView, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';
import { Root, createRoot } from 'react-dom/client';
import { App as TreemapApp } from './components/App';
import { buildVaultTree } from '../viewModel/buildVaultTree';
import { PluginFactory } from "../core/init/PluginFactory";
import { ObsidianFileOpener } from '../viewModel/FileOpener';
import { FolderNoteRule } from '../viewModel/FolderNoteRule';
import { AttentionTagRule } from '../viewModel/AttentionTagRule';
import { HeatmapViewStateCodec } from '../viewModel/HeatmapViewState';
import { AttentionMarkerRule } from '../viewModel/AttentionMarkerRule';
import { HeatmapRefreshScheduler } from './HeatmapRefreshScheduler';

// ── Constants ───────────────────────────────────────────────────────────────

export const VIEW_TYPE_TREEMAP = 'vault-heatmap';

/**
 * Body class applied while a heatmap view is ACTIVE — styles.css hides the
 * status bar under it. Toggled by the workspace-level listener in main.ts;
 * removing the class restores the status bar to whatever state other
 * plugins/themes gave it (we never touch its inline styles).
 */
export const CSS_CLASS_HEATMAP_ACTIVE = 'vault-heatmap-active';

// ── ItemView ────────────────────────────────────────────────────────────────

/**
 * Obsidian ItemView host for the vault heatmap visualization.
 *
 * This is the **only file in src/view/ that imports from 'obsidian'**.
 *
 * Responsibilities:
 * - Mounts/unmounts the React tree inside an Obsidian leaf panel.
 * - Builds the VaultNode tree from the plugin's visit tracking infrastructure.
 * - Re-renders live on vault changes — create/delete/rename and content edits
 *   (vault 'modify'; metadataCache 'changed' for tags/emptiness, which Obsidian
 *   parses after the save) — debounced and deferred while hidden by
 *   {@link HeatmapRefreshScheduler}; and on an explicit refresh() (e.g. after
 *   modified times were restored from git). A refresh only re-renders App with
 *   new data (same React key), so drill, zoom/pan, filters and open popovers stay.
 * - Follows folder notes: opening one drills the heatmap into its folder
 *   (setting-gated, see FolderNoteRule).
 */
export class VaultTreemapView extends ItemView {
  private root: Root | null = null;
  private readonly pluginFactory: PluginFactory;
  private readonly refreshScheduler = new HeatmapRefreshScheduler(
    () => void this.refresh().catch(console.error),
    () => this.containerEl.isShown(),
    window,
  );
  /**
   * Bumped per refresh() call: a refresh whose vault read finishes after a
   * NEWER one started does not render (it read an older vault snapshot).
   */
  private refreshGeneration = 0;
  /**
   * Vault folder the heatmap starts drilled into (from the file-tree context
   * menu), or undefined for the full vault. Persisted via getState so the
   * view survives workspace layout save/restore. See HeatmapViewState.
   */
  private folderPath: string | undefined;
  /**
   * Folder the user is CURRENTLY drilled into (undefined = vault root), kept
   * in sync by App's onFolderPathChange and persisted via getState, so a
   * reload restores the drill position. See HeatmapViewState.
   */
  private currentFolderPath: string | undefined;
  /**
   * Folder the App starts at, set ONLY by setState (restored drill, else the
   * open target). Also the App's React key: a different start remounts App;
   * the same one (e.g. a fresh vault-level open, whose setState lands after
   * onOpen mounted App) keeps the live App and any navigation in flight.
   * Kept apart from {@link currentFolderPath} because a stale App can still
   * report its old position after setState changed the start.
   */
  private startFolderPath: string | undefined;
  /**
   * Whether the React app is CURRENTLY rendering the whole-vault root
   * (updated via {@link handleAtVaultRootChange} from App's onAtVaultRootChange).
   * Defaults to true: a freshly opened vault-level view starts at the root.
   * For a folder-targeted view this may lag until App reports, but that never
   * mis-triggers the guard because {@link isVaultLevel} is false there.
   */
  private atVaultRoot = true;
  /** App's "drill into folder" function; undefined until App mounts. */
  private followFolder: ((folderPath: string) => void) | undefined;

  constructor(leaf: WorkspaceLeaf, pluginFactory: PluginFactory) {
    super(leaf);
    // Navigable: a file opened from the heatmap replaces it IN THIS TAB, and
    // Obsidian records the heatmap (getState — incl. the drill position) in the
    // tab's history, so Back returns to it at the same folder.
    this.navigation = true;
    this.pluginFactory = pluginFactory;
  }

  // ── Duplicate-open guard surface (read by main.ts) ────────────────────
  // (vault-root dedupe + status-bar "open at last folder" reveal)

  /** Vault-LEVEL heatmap (no target folder) vs. a folder-targeted one. */
  isVaultLevel(): boolean {
    return this.folderPath === undefined;
  }

  /** Whether the view is currently rendering the whole-vault root. */
  isAtVaultRoot(): boolean {
    return this.atVaultRoot;
  }

  /** Folder the view is currently drilled into; undefined = vault root. */
  getCurrentFolderPath(): string | undefined {
    return this.currentFolderPath;
  }

  private readonly handleAtVaultRootChange = (atRoot: boolean): void => {
    this.atVaultRoot = atRoot;
  };

  private readonly handleFolderPathChange = (folderPath: string | undefined): void => {
    // Before the dedupe: App's mount report of its START folder equals the
    // value setState pre-set, yet opening/restoring a heatmap there IS viewing it.
    this.pluginFactory.lastHeatmapFolderStore.set(folderPath);
    if (folderPath === this.currentFolderPath) return;
    this.currentFolderPath = folderPath;
    // Debounced by Obsidian; getState is read at save time.
    this.app.workspace.requestSaveLayout();
  };

  private readonly registerFollowFolder = (followFolder: (folderPath: string) => void): void => {
    this.followFolder = followFolder;
  };

  /** Drills into the folder of an opened folder note (setting read live). */
  private readonly handleFileOpen = (file: TFile | null): void => {
    if (!file || !this.pluginFactory.configProvider.isHeatmapFollowingFolderNotes()) return;
    const folderPath = FolderNoteRule.folderPathOf(
      file.path,
      path => this.app.vault.getFolderByPath(path) !== null,
    );
    if (folderPath !== undefined) this.followFolder?.(folderPath);
  };

  /** Same entry point as the command (one code path); it refreshes the views when done. */
  private readonly handleRestoreFromGit = (): void => {
    void this.pluginFactory.gitMtimeRestoreAction.run();
  };

  getViewType(): string {
    return VIEW_TYPE_TREEMAP;
  }

  getDisplayText(): string {
    return 'Vault heatmap';
  }

  getIcon(): string {
    return 'layout-grid';
  }

  async onOpen(): Promise<void> {
    const container = this.containerEl.children[1];
    if (!container) {
      throw new Error('VaultTreemapView: container element not found');
    }
    container.addClass('vault-heatmap-view');
    this.root = createRoot(container);
    await this.refresh();

    // Live update on vault changes (debounced; deferred while hidden).
    this.registerEvent(this.app.vault.on('create', () => this.refreshScheduler.onVaultChange('structure')));
    this.registerEvent(this.app.vault.on('delete', () => this.refreshScheduler.onVaultChange('structure')));
    this.registerEvent(this.app.vault.on('rename', () => this.refreshScheduler.onVaultChange('structure')));
    // Size + modified time. Also the only signal for canvas/raw Excalidraw,
    // which metadataCache never parses.
    this.registerEvent(this.app.vault.on('modify', () => this.refreshScheduler.onVaultChange('content')));
    // Tags + emptiness: Obsidian parses AFTER 'modify'; this re-arms the
    // debounce so the refresh reads the parsed cache.
    this.registerEvent(this.app.metadataCache.on('changed', () => this.refreshScheduler.onVaultChange('content')));
    // file-open also fires when switching to a tab of an already-open note.
    this.registerEvent(this.app.workspace.on('file-open', this.handleFileOpen));
  }

  async onClose(): Promise<void> {
    // WHY: opening a file from the heatmap closes this view (navigation); a
    // pending refresh would otherwise still walk the whole vault for nothing.
    this.refreshScheduler.cancel();
    this.root?.unmount();
    this.root = null;
  }

  // ── View state (folder targeting) ─────────────────────────────────────

  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const viewState = HeatmapViewStateCodec.parse(state);
    this.folderPath = viewState.folderPath;
    // The restored drill; the open target when the state has none (fresh open,
    // or state saved before the field existed) — see HeatmapViewStateCodec.
    const startFolderPath = viewState.currentFolderPath;
    // Only a NEW start remounts App (React key) — reset the reported position
    // then, ahead of the new App's mount report (closes the window where the
    // dedupe guard would see a stale "at root"). The same start keeps the live
    // App, whose already-reported position must not be clobbered.
    if (startFolderPath !== this.startFolderPath) {
      this.startFolderPath = startFolderPath;
      this.currentFolderPath = startFolderPath;
      this.atVaultRoot = startFolderPath === undefined;
    }
    await super.setState(state, result);
    // Re-render if already mounted (setState can arrive after onOpen, e.g.
    // when an existing leaf is re-targeted at a different folder).
    if (this.root) {
      await this.refresh();
    }
  }

  override getState(): Record<string, unknown> {
    return HeatmapViewStateCodec.serialize({
      folderPath: this.folderPath,
      currentFolderPath: this.currentFolderPath,
    });
  }

  // ── Private helpers ───────────────────────────────────────────────────

  /** Obsidian calls this on resize — incl. when a hidden tab/sidebar is shown again. */
  override onResize(): void {
    this.refreshScheduler.onShown();
  }

  /** Re-reads the vault and re-renders (also called after restoring modified times from git). */
  async refresh(): Promise<void> {
    if (!this.root) return; // not mounted (closed, or setState before onOpen)
    const generation = ++this.refreshGeneration;
    const vaultUtil = this.pluginFactory.vaultUtil;
    // Single vault walk: visit stamps ride along on TrackedFile (LRU-cached
    // per doc id inside VisitHistoryServiceV3).
    const trackedFiles = await vaultUtil.getTrackedFiles();
    const data = buildVaultTree(vaultUtil.getName(), trackedFiles);

    const fileOpener = new ObsidianFileOpener(this.app);
    // Re-probed per refresh (one cheap stat): a vault can become a repo while open.
    const hasGitRepo = await this.pluginFactory.gitMtimeRestoreAction.hasGitRepo();
    // WHY: live updates make overlapping refreshes common (scheduler +
    // recorded sessions); the latest-started one must win.
    if (generation !== this.refreshGeneration) return;

    this.root?.render(
      // key: remount App (fresh nav state) when setState changes the start
      // folder; plain refreshes keep the key stable, preserving user navigation.
      <TreemapApp
        key={this.startFolderPath ?? ''}
        data={data}
        fileOpener={fileOpener}
        initialFolderPath={this.startFolderPath}
        configStore={this.pluginFactory.heatmapConfigStore}
        contentTermMatcher={this.pluginFactory.contentTermMatcher}
        onAtVaultRootChange={this.handleAtVaultRootChange}
        onFolderPathChange={this.handleFolderPathChange}
        onRestoreModifiedTimesFromGit={hasGitRepo ? this.handleRestoreFromGit : undefined}
        registerFollowFolder={this.registerFollowFolder}
        attentionMarkerRule={this.attentionMarkerRule()}
      />,
    );
  }

  /** The attention marks from the live settings (rebuilt per refresh — a settings change refreshes open heatmaps). */
  private attentionMarkerRule(): AttentionMarkerRule {
    const config = this.pluginFactory.configProvider;
    return new AttentionMarkerRule(
      new AttentionTagRule(config.getAttentionTags()),
      new AttentionTagRule(config.getInnerAttentionTags()),
      new AttentionTagRule(config.getSquareAttentionTags()),
      config.getAttentionMarkerColors(),
    );
  }
}
