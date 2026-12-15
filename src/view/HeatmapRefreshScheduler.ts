/**
 * What kind of vault change asks the heatmap to refresh.
 * - `structure`: a file was created, deleted or renamed/moved.
 * - `content`: a file's content changed (vault `modify`, metadataCache `changed`)
 *   — its size, modified time, tags or emptiness may differ.
 */
export type VaultChangeKind = 'structure' | 'content';

/** The timer functions the scheduler uses (the host passes its window). */
export interface RefreshTimers {
  setTimeout(callback: () => void, delayMs: number): number;
  clearTimeout(handle: number): void;
}

/**
 * Decides WHEN an open heatmap re-reads the vault after vault changes.
 *
 * - Changes coalesce into ONE trailing-debounced refresh. A structural change
 *   waits {@link STRUCTURE_DEBOUNCE_MS}; a content change waits the longer
 *   {@link CONTENT_DEBOUNCE_MS}, so typing (Obsidian saves while you type) does
 *   not walk the whole vault per save. A content change never postpones a
 *   pending structural refresh — that refresh reads the content change too.
 * - A refresh that falls due while the view is NOT shown (background tab,
 *   collapsed sidebar) is skipped and remembered; {@link onShown} runs it then.
 *   WHY: a hidden heatmap must not re-walk the vault on every edit elsewhere.
 *
 * Obsidian-free: the host wires the events, the visibility check and timers.
 */
export class HeatmapRefreshScheduler {
  static readonly STRUCTURE_DEBOUNCE_MS = 500;
  static readonly CONTENT_DEBOUNCE_MS = 2000;

  private pendingTimer: number | undefined;
  private pendingKind: VaultChangeKind | undefined;
  /** A due refresh was skipped while hidden. */
  private staleWhileHidden = false;

  constructor(
    private readonly refresh: () => void,
    private readonly isShown: () => boolean,
    private readonly timers: RefreshTimers,
  ) {}

  /** Schedules the refresh for one vault change (see class doc for the debounce). */
  onVaultChange(kind: VaultChangeKind): void {
    if (kind === 'content' && this.pendingKind === 'structure') return;
    this.clearPending();
    this.pendingKind = kind;
    this.pendingTimer = this.timers.setTimeout(() => this.fire(), HeatmapRefreshScheduler.delayOf(kind));
  }

  /** The view may have become visible: runs a refresh skipped while hidden. */
  onShown(): void {
    if (!this.staleWhileHidden || !this.isShown()) return;
    this.staleWhileHidden = false;
    this.refresh();
  }

  /** Drops any pending refresh (view closing). */
  cancel(): void {
    this.clearPending();
    this.staleWhileHidden = false;
  }

  private fire(): void {
    this.pendingTimer = undefined;
    this.pendingKind = undefined;
    if (this.isShown()) {
      this.refresh();
    } else {
      this.staleWhileHidden = true;
    }
  }

  private clearPending(): void {
    if (this.pendingTimer !== undefined) this.timers.clearTimeout(this.pendingTimer);
    this.pendingTimer = undefined;
    this.pendingKind = undefined;
  }

  private static delayOf(kind: VaultChangeKind): number {
    return kind === 'structure'
      ? HeatmapRefreshScheduler.STRUCTURE_DEBOUNCE_MS
      : HeatmapRefreshScheduler.CONTENT_DEBOUNCE_MS;
  }
}
