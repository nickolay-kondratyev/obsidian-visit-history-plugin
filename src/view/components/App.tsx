import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Header, type HeaderPanel } from './Header';
import { ConfigPanel } from './ConfigPanel';
import { TreemapViz, type TreemapStats } from './TreemapViz';
import { FilterPopover } from './header/FilterPopover';
import { FieldPopover } from './header/FieldPopover';
import { InfoPopover } from './header/InfoPopover';
import type { VaultNode } from '../../core/data/VaultNode';
import type { IFileOpener } from '../../viewModel/FileOpener';
import type { FilterTerm, FilterTermKind, HeatmapConfig } from '../../viewModel/heatmapConfig';
import type { HeatmapConfigStore } from '../../viewModel/HeatmapConfigStore';
import type { ContentTermMatcher } from '../../viewModel/ContentTermMatcher';
import { FILTER_TERM_KEY_SEP, FilterTermOps } from '../../viewModel/FilterTermOps';
import type { HeatmapTreeFilter } from '../../viewModel/filterVaultTree';
import { findFolderTrail, findNearestFolderTrail } from '../../viewModel/folderTrail';
import { isWithinArchive } from '../../viewModel/pruneArchiveFolders';
import type { TileSizing } from '../../viewModel/tileSize';
import { ClusteredTimestampsRule } from '../../viewModel/ClusteredTimestampsRule';
import { LeafColorRule } from '../../viewModel/LeafColorRule';
import type { AttentionMarkerRule } from '../../viewModel/AttentionMarkerRule';

interface AppProps {
  data: VaultNode;
  fileOpener: IFileOpener;
  /** Loads the initial config and persists every change (sticky settings). */
  configStore: HeatmapConfigStore;
  /** Resolves CONTENT filter terms to matching file paths (async, Obsidian-backed). */
  contentTermMatcher: ContentTermMatcher;
  /**
   * Vault folder path to start drilled into (file-tree context menu target, or
   * the drill position restored after a reload). Read once on mount; the host
   * remounts App (via React key) to re-target. A path absent from the tree
   * renders its nearest existing ancestor (vault root at worst).
   */
  initialFolderPath?: string;
  /**
   * Reports the drilled-in folder path (undefined = vault root) on mount and
   * whenever it changes, so the host can persist it across reloads. Reports
   * the nav INTENT (raw folderSegments), not the resolved trail: a folder
   * briefly missing from the tree (e.g. not yet indexed) must not overwrite
   * the remembered position.
   */
  onFolderPathChange?: (folderPath: string | undefined) => void;
  /**
   * Reports whether the view is CURRENTLY rendering the whole-vault root
   * (fired on mount and whenever it flips). The ItemView host uses it so the
   * "open vault heatmap" command can reveal an existing vault-root heatmap
   * instead of opening a duplicate. Derived from the RENDERED trail, not raw
   * folderSegments — an unresolvable path renders its nearest ancestor (or the root).
   */
  onAtVaultRootChange?: (atRoot: boolean) => void;
  /**
   * Restores modified times from git history; undefined when the vault is
   * not a git repo (no button then).
   */
  onRestoreModifiedTimesFromGit?: () => void;
  /**
   * Hands the host a "drill into this vault folder path" function (re-handed
   * whenever it changes). The host calls it when a folder note is opened.
   */
  registerFollowFolder?: (followFolder: (folderPath: string) => void) => void;
  /** Which file tiles get which attention rings + ring colors (from Settings → Visit History; a change re-renders). */
  attentionMarkerRule: AttentionMarkerRule;
}

/**
 * Top-level state owner for the treemap view.
 *
 * Obsidian-agnostic — receives `data` as a prop from the ItemView host.
 * All config state lives here and threads down to children. Config changes
 * are written through to the HeatmapConfigStore so they survive restarts.
 * Stats bubble up from TreemapViz via onStatsChange.
 *
 * Folder drill-down:
 * - `folderSegments` (vault-relative folder path) is the ONLY nav state;
 *   the ancestor trail / current root derive from it against the canonical
 *   `data` tree each render. WHY path-based: TreemapViz renders pruned/filtered
 *   COPIES of the tree — storing clicked nodes would pin nav to a stale copy
 *   (files removed by a filter could never come back; vault refreshes would
 *   keep showing the old subtree).
 * - Drilling appends the clicked folder's root-relative segments; "back"
 *   drops the last segment — walking up one level at a time.
 */
export function App({
  data,
  fileOpener,
  configStore,
  contentTermMatcher,
  initialFolderPath,
  onAtVaultRootChange,
  onFolderPathChange,
  onRestoreModifiedTimesFromGit,
  registerFollowFolder,
  attentionMarkerRule,
}: AppProps) {
  const [config, setConfig] = useState<HeatmapConfig>(() => configStore.load());
  /** The single open header panel — at most one popover/panel at a time. */
  const [openPanel, setOpenPanel] = useState<HeaderPanel | null>(null);
  const [stats, setStats] = useState<TreemapStats>(
    { files: 0, folders: 0, size: '—', hiddenNoVisitCount: 0, hiddenEmptyCount: 0, clusteredTimestamps: undefined },
  );

  /** Applies a config change AND writes it through to the persistent store. */
  function updateConfig(partial: Partial<HeatmapConfig>): void {
    const next = { ...config, ...partial };
    setConfig(next);
    configStore.save(next);
  }

  const handlePanelToggle = useCallback((panel: HeaderPanel) => {
    setOpenPanel(prev => (prev === panel ? null : panel));
  }, []);

  // ── Zoom reset relay ─────────────────────────────────────────────────────
  // The reset action lives in TreemapViz (owns the zoom), the button in the
  // Header — a ref bridges the siblings without lifting zoom state into App.
  const zoomResetRef = useRef<() => void>(() => {});
  const registerResetZoom = useCallback((reset: () => void) => {
    zoomResetRef.current = reset;
  }, []);
  const handleResetZoom = useCallback(() => zoomResetRef.current(), []);

  // ── Click-outside dismissal ──────────────────────────────────────────────
  // Any pointer-down outside the header chrome (header row + its popovers,
  // all inside `chromeRef`) closes the open panel. Listener registered on the
  // chrome's ownerDocument — the view may live in an Obsidian popout window,
  // where the main window's `document` would never see the event. Capture
  // phase so an inner stopPropagation cannot leave a stale panel open.
  const chromeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openPanel === null) return;
    const chrome = chromeRef.current;
    if (!chrome) return;
    const onPointerDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && !chrome.contains(e.target)) setOpenPanel(null);
    };
    const doc = chrome.ownerDocument;
    doc.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => doc.removeEventListener('pointerdown', onPointerDown, { capture: true });
  }, [openPanel]);

  // ── Filter terms → tree filter ───────────────────────────────────────────

  const pathTerms = useMemo(
    () => FilterTermOps.textsOfKind(config.filterTerms, 'path'),
    [config.filterTerms],
  );
  // Single string key so the (expensive) content-matching effect re-runs only
  // when the CONTENT term set changes — not when a path term is added.
  const contentTermsKey = useMemo(
    () => FilterTermOps.textsOfKind(config.filterTerms, 'content').join(FILTER_TERM_KEY_SEP),
    [config.filterTerms],
  );

  /** undefined ⇔ no content terms exist ⇔ content filtering inactive. */
  const [contentMatchedPaths, setContentMatchedPaths] = useState<
    ReadonlySet<string> | undefined
  >(undefined);

  useEffect(() => {
    if (contentTermsKey === '') {
      setContentMatchedPaths(undefined);
      return;
    }
    // First activation (incl. persisted terms at mount): EMPTY set until the
    // scan resolves — results fill in monotonically, no flash-then-vanish.
    // Later term changes keep the PREVIOUS set meanwhile (stale-but-close).
    setContentMatchedPaths(prev => prev ?? new Set());
    // Latest-wins: a stale resolution arriving after a newer term change (or
    // vault refresh) is discarded via the cleanup flag.
    let cancelled = false;
    contentTermMatcher
      .findPathsMatchingAnyTerm(contentTermsKey.split(FILTER_TERM_KEY_SEP))
      .then(paths => {
        if (!cancelled) setContentMatchedPaths(paths);
      })
      .catch(error => console.error('heatmap content filter: matching failed', error));
    return () => {
      cancelled = true;
    };
    // `data` IS a dep: every live vault refresh (create/delete/RENAME/edit)
    // rebuilds it — a renamed matched file's stale OLD path must not linger in
    // the set, and an edit may add/remove a term.
  }, [contentTermsKey, data, contentTermMatcher]);

  const treeFilter = useMemo<HeatmapTreeFilter>(
    () => ({ pathTerms, contentMatchedPaths }),
    [pathTerms, contentMatchedPaths],
  );

  function addFilterTerm(kind: FilterTermKind, text: string): void {
    const next = FilterTermOps.add(config.filterTerms, kind, text);
    // Same reference = no-op add (blank or duplicate) — skip the save.
    if (next !== config.filterTerms) updateConfig({ filterTerms: next });
  }

  function removeFilterTerm(term: FilterTerm): void {
    updateConfig({ filterTerms: FilterTermOps.remove(config.filterTerms, term) });
  }

  function clearFilterTerms(): void {
    updateConfig({ filterTerms: [] });
  }

  // Thresholds of the ACTIVE age unit, unit-agnostic (ms) — LeafColorRule owns the conversion.
  const { hotMs, coldMs } = LeafColorRule.settingsOf(config);

  // TreemapViz consumes the ACTIVE mode's sizing with plain per-type factors
  // — strip the slider bounds.
  const activeSizing = config.sizing[config.sizeBy];
  const tileSizing = useMemo<TileSizing>(
    () => ({
      sizeBy: config.sizeBy,
      curve: activeSizing.curve,
      scales: Object.fromEntries(
        Object.entries(activeSizing.scales).map(([type, s]) => [type, s.value]),
      ),
    }),
    [config.sizeBy, activeSizing],
  );

  function sizeByContent(): void {
    updateConfig({ sizeBy: 'contentSize' });
  }

  function showEmptyFiles(): void {
    updateConfig({ hideEmptyFiles: false });
  }

  // ── Folder drill-down state (path-based — see component doc) ────────────

  /** Vault-relative folder path segments of the view root ([] = full vault). */
  const [folderSegments, setFolderSegments] = useState<string[]>(
    () => (initialFolderPath ? initialFolderPath.split('/') : []),
  );

  // Ancestor trail derived against the canonical tree; an unresolvable path
  // (folder deleted/renamed) falls back to its nearest existing ancestor
  // (vault root at worst) — no ghost breadcrumb.
  const trail = useMemo(() => findNearestFolderTrail(data, folderSegments), [data, folderSegments]);
  const currentRoot: VaultNode | null =
    trail.length > 0 ? trail[trail.length - 1]! : null;

  const handleFolderClick = useCallback(
    (relativeSegments: string[]) => {
      // Clicked segments are RELATIVE to the RENDERED root (TreemapViz builds
      // its hierarchy over currentRoot ?? data). Append to the RESOLVED trail
      // rather than raw state so a stale unresolvable path cannot poison the
      // next click (the trail then ends at the rendered ancestor).
      setFolderSegments([...trail.map(n => n.name), ...relativeSegments]);
    },
    [trail],
  );

  // Host-driven drill (folder note opened). Ignored when the folder is not in
  // the tree (e.g. it holds no tracked files yet): an unresolvable path would
  // fall back to an ancestor, yanking the user away from where they were.
  const followFolder = useCallback(
    (folderPath: string) => {
      if (findFolderTrail(data, folderPath)) setFolderSegments(folderPath.split('/'));
    },
    [data],
  );
  useEffect(() => {
    registerFollowFolder?.(followFolder);
  }, [followFolder, registerFollowFolder]);

  // Report the drill position to the host (persisted per leaf for reloads).
  const folderPathIntent = folderSegments.length > 0 ? folderSegments.join('/') : undefined;
  useEffect(() => {
    onFolderPathChange?.(folderPathIntent);
  }, [folderPathIntent, onFolderPathChange]);

  const handleBack = useCallback(() => {
    setFolderSegments(trail.slice(0, -1).map(n => n.name));
  }, [trail]);

  // Breadcrumb derives from the RESOLVED trail (not raw segments) so it
  // always names what is actually rendered.
  const breadcrumb = useMemo(() => trail.map(n => n.name), [trail]);

  // Report vault-root state to the ItemView host (empty trail = rendering the
  // whole-vault root). Derived from the RENDERED trail so an unresolvable path
  // — which falls back to an ancestor/the root — is reported truthfully.
  const atVaultRoot = trail.length === 0;
  useEffect(() => {
    onAtVaultRootChange?.(atVaultRoot);
  }, [atVaultRoot, onAtVaultRootChange]);

  const clusteredTimestamps = ClusteredTimestampsRule.forLiveConfig(
    stats.clusteredTimestamps,
    config.field,
    config.colorMode,
  );

  // Within an archive ALL archived content is visible (nested archives
  // included) — TreemapViz skips its _archive pruning then.
  const showArchived = useMemo(() => isWithinArchive(trail), [trail]);

  return (
    <>
      {/* Header chrome boundary for click-outside dismissal. Deliberately
          UNPOSITIONED: children stay absolutely positioned against the
          .vault-heatmap-view container, exactly as when they were siblings. */}
      <div ref={chromeRef}>
        <Header
          colorMode={config.colorMode}
          field={config.field}
          filterTerms={config.filterTerms}
          openPanel={openPanel}
          onPanelToggle={handlePanelToggle}
          onRemoveTerm={removeFilterTerm}
          breadcrumb={breadcrumb}
          onBack={breadcrumb.length > 0 ? handleBack : undefined}
          onResetZoom={handleResetZoom}
          // Stats bubble up one effect late — gate on the LIVE mode so the
          // banner never lingers for a frame after switching to content size.
          hiddenNoVisitCount={config.sizeBy === 'visitTime' ? stats.hiddenNoVisitCount : 0}
          hiddenEmptyCount={config.hideEmptyFiles ? stats.hiddenEmptyCount : 0}
          onShowEmptyFiles={showEmptyFiles}
          clusteredTimestamps={clusteredTimestamps}
          onRestoreFromGit={
            clusteredTimestamps && ClusteredTimestampsRule.offersGitRestore(clusteredTimestamps)
              ? onRestoreModifiedTimesFromGit
              : undefined
          }
        />
        {/* Popovers are SIBLINGS of the header (it clips overflow); at most one
            is open (openPanel), so the shared left/right anchors never collide. */}
        <FilterPopover
          open={openPanel === 'filter'}
          onAddTerm={addFilterTerm}
        />
        <FieldPopover
          open={openPanel === 'field'}
          field={config.field}
          onFieldChange={field => updateConfig({ field })}
        />
        <InfoPopover
          open={openPanel === 'info'}
          stats={stats}
          colorMode={config.colorMode}
          gradKey={config.gradKey}
        />
        <ConfigPanel
          open={openPanel === 'config'}
          config={config}
          onConfigChange={updateConfig}
        />
      </div>
      <TreemapViz
        data={data}
        currentRoot={currentRoot}
        showArchived={showArchived}
        filter={treeFilter}
        hideEmptyFiles={config.hideEmptyFiles}
        attentionMarkerRule={attentionMarkerRule}
        colorMode={config.colorMode}
        gradKey={config.gradKey}
        field={config.field}
        hotMs={hotMs}
        coldMs={coldMs}
        sizing={tileSizing}
        onStatsChange={setStats}
        onFolderClick={handleFolderClick}
        fileOpener={fileOpener}
        registerResetZoom={registerResetZoom}
        onClearFilters={clearFilterTerms}
        onSizeByContent={sizeByContent}
        onShowEmptyFiles={showEmptyFiles}
      />
    </>
  );
}
