/**
 * Pure: the tooltip/aria-label text of the status-bar heatmap button, so the
 * user sees WHERE a click opens the heatmap.
 */
export class HeatmapStatusBarLabel {
  private constructor() {}

  /** `folderPath` undefined = vault root. */
  static forFolder(folderPath: string | undefined): string {
    return folderPath === undefined ? 'Open vault heatmap' : `Open heatmap: ${folderPath}`;
  }
}
