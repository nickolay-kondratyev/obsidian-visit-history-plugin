import { fmtAgo } from '../view/utils';

/** File timestamps the note-age status item shows (epoch ms, as on `TFile.stat`). */
export interface NoteTimes {
  readonly ctime: number;
  readonly mtime: number;
}

/**
 * Pure: the texts of the status-bar note-age item — how stale the open note
 * is at a glance (short ages) with exact local dates on hover.
 */
export class NoteAgeLabel {
  private constructor() {}

  /** e.g. `Modified 3d ago · Created 412d ago`. */
  static text(times: NoteTimes, nowMs: number): string {
    return `Modified ${fmtAgo(times.mtime, nowMs)} · Created ${fmtAgo(times.ctime, nowMs)}`;
  }

  /** Exact local timestamps, one per line. */
  static tooltip(times: NoteTimes): string {
    return `Modified: ${NoteAgeLabel.exact(times.mtime)}\nCreated: ${NoteAgeLabel.exact(times.ctime)}`;
  }

  private static exact(ts: number): string {
    return new Date(ts).toLocaleString();
  }
}
