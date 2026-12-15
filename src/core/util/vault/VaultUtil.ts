import { App, getAllTags, normalizePath, TFile } from 'obsidian';
import { FileTimeMetadata } from "../../data/FileTimeMetadata";
import { VisitStatsProvider } from "../../service/visitHistoryService/VisitStatsProvider";
import { IsTrackedProvider } from "./IsTrackedProvider";
import { NoteTags } from "../tag/NoteTags";
import { PlainNoteCheck } from "../../service/inlineNote/PlainNoteCheck";

/** Obsidian's metadataCache section type for the frontmatter block. */
const FRONTMATTER_SECTION_TYPE = 'yaml';

export interface VaultUtil {
  getName(): string;

  /**
   * Tracked files WITHOUT time/visit metadata — cheap sync enumeration.
   * Use when last-visit stamps (doc-id reads) are not needed, e.g. content
   * matching (ContentTermMatcher).
   */
  getTrackedTFiles(): TFile[];

  getTrackedFiles(): Promise<TrackedFile[]>;

  /**
   * The tracked file at a vault-relative path with its time/visit metadata
   * (same metadata as {@link getTrackedFiles}), or undefined when no file
   * exists there or it is not tracked. Read-only.
   */
  getTrackedFile(path: string): Promise<TrackedFile | undefined>;

  /**
   * The file's tags (`#`-prefixed; frontmatter + inline) from Obsidian's
   * metadataCache as resolved NOW, deduplicated case-insensitively (first
   * spelling wins, order kept). Empty when the file has no cache entry
   * (e.g. canvas) or no tags.
   */
  getTags(file: TFile): string[];

  /**
   * True when the file has no content worth showing: 0 bytes, OR a plain
   * `.md` note (not `.excalidraw.md`) whose body after the frontmatter is
   * whitespace-only — a frontmatter-only note IS empty. Decided from
   * metadataCache as resolved NOW (no file read); a note without a cache
   * entry yet (still indexing) is NOT empty, so it stays shown.
   */
  isEmpty(file: TFile): boolean;
}

/** File in vault that is part of
 *  {@link TRACKED_EXTENSIONS} and is outside of the legacy _visit_history
 *  directory ({@link VISIT_HISTORY_TOP_DIR})
 *  */
export interface TrackedFile {
  file: TFile;
  timeMetadata: FileTimeMetadata,
  /** See {@link VaultUtil.getTags}. */
  tags: string[];
  /** See {@link VaultUtil.isEmpty}. */
  isEmpty: boolean;
}

export class VaultUtilDefault implements VaultUtil {
  constructor(
    private readonly app: App,
    private readonly visitStatsProvider: VisitStatsProvider,
    private readonly isTrackedProvider: IsTrackedProvider
  ) {
  }

  getName(): string {
    return this.app.vault.getName();
  }

  getTrackedTFiles(): TFile[] {
    return this.app.vault.getFiles()
      .filter(f => this.isTrackedProvider.isTrackedFile(f));
  }

  async getTrackedFiles(): Promise<TrackedFile[]> {
    return Promise.all(this.getTrackedTFiles().map(f => this.toTrackedFile(f)));
  }

  async getTrackedFile(path: string): Promise<TrackedFile | undefined> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (file === null || !this.isTrackedProvider.isTrackedFile(file)) {
      return undefined;
    }
    return this.toTrackedFile(file);
  }

  getTags(file: TFile): string[] {
    const cache = this.app.metadataCache.getFileCache(file);
    if (cache === null) return [];
    return NoteTags.dedupe(getAllTags(cache) ?? []);
  }

  isEmpty(file: TFile): boolean {
    if (file.stat.size === 0) return true;
    // WHY md only: canvas/Excalidraw content emptiness would need a file read
    // (parse the JSON / drawing) — accepted gap, only 0 bytes counts for them.
    if (!PlainNoteCheck.hasPlainMarkdownName(file)) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    if (cache === null) return false;
    // Whitespace-only text yields no sections, so absent/empty = empty body.
    return (cache.sections ?? []).every(section => section.type === FRONTMATTER_SECTION_TYPE);
  }

  /** The ONE mapping of a tracked file onto its time metadata (heatmap + API read the same). */
  private async toTrackedFile(file: TFile): Promise<TrackedFile> {
    const visitStats = await this.visitStatsProvider.getVisitStats(file);
    return {
      file,
      timeMetadata: {
        createdMs: file.stat.ctime,
        modifiedMs: file.stat.mtime,
        visitedMs: visitStats.lastVisitMs,
        totalFocusMs: visitStats.totalFocusMs,
      },
      tags: this.getTags(file),
      isEmpty: this.isEmpty(file),
    };
  }
}
