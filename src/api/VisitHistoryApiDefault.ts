import type { VaultUtil } from '../core/util/vault/VaultUtil';
import type { HeatmapConfig } from '../viewModel/heatmapConfig';
import { buildLeafNode } from '../viewModel/buildVaultTree';
import { LeafColorRule } from '../viewModel/LeafColorRule';
import { AttentionMarkerRule } from '../viewModel/AttentionMarkerRule';
import type { AttentionMarkerSetting } from '../viewModel/AttentionMarkerSetting';
import type { VisitHistoryChangeNotifier } from './VisitHistoryChangeNotifier';
import { GRADIENTS, type ColorMode, type HeatField } from '../view/constants';
import type { AttentionMarkerV1, ColorSettingsV1, FileColorV1, VisitHistoryApi, VisitStatsV1 } from './VisitHistoryApi';

/** Internal color mode → its V1 name (a rename of ours must not change the contract). */
const COLOR_BY_V1: Readonly<Record<ColorMode, ColorSettingsV1['colorBy']>> = { heatmap: 'time', type: 'type' };
/** Internal timestamp field → its V1 name. */
const TIME_FIELD_V1: Readonly<Record<HeatField, ColorSettingsV1['timeField']>> = {
  lastVisitedAt: 'visited',
  lastModifiedAt: 'modified',
  createdAt: 'created',
};

/**
 * The public API over the SAME read path the heatmap uses: tracked-ness and
 * time metadata from {@link VaultUtil.getTrackedFile} (doc ids via the
 * read-only `getDocId` — never `ensureDocId`), leaf fields from
 * {@link buildLeafNode}, color from {@link LeafColorRule}. Read-only by
 * construction: none of its dependencies can write.
 */
export class VisitHistoryApiDefault implements VisitHistoryApi {
  constructor(
    private readonly vaultUtil: VaultUtil,
    /** LIVE heatmap config (`settings.heatmap`) — read per call, never cached. */
    private readonly currentHeatmapConfig: () => HeatmapConfig,
    /** LIVE attention markers setting, in settings-list order — read per call, never cached. */
    private readonly currentAttentionMarkers: () => readonly AttentionMarkerSetting[],
    private readonly changeNotifier: VisitHistoryChangeNotifier,
  ) {
  }

  async getFileColorV1(path: string): Promise<FileColorV1 | undefined> {
    const trackedFile = await this.vaultUtil.getTrackedFile(path);
    const leaf = trackedFile === undefined ? undefined : buildLeafNode(trackedFile);
    if (leaf === undefined) return undefined;
    const settings = LeafColorRule.settingsOf(this.currentHeatmapConfig());
    const { fill, hasData } = LeafColorRule.baseColor(leaf, settings, Date.now());
    return { fill, hasData };
  }

  async getVisitStatsV1(path: string): Promise<VisitStatsV1 | undefined> {
    const trackedFile = await this.vaultUtil.getTrackedFile(path);
    if (trackedFile === undefined) return undefined;
    const { visitedMs, totalFocusMs } = trackedFile.timeMetadata;
    return { lastVisitMs: visitedMs, totalFocusMs };
  }

  getColorSettingsV1(): ColorSettingsV1 {
    const settings = LeafColorRule.settingsOf(this.currentHeatmapConfig());
    const { hot, cold, nil } = GRADIENTS[settings.gradKey];
    return {
      colorBy: COLOR_BY_V1[settings.colorMode],
      timeField: TIME_FIELD_V1[settings.field],
      hotUntilAgeMs: settings.hotMs,
      coldFromAgeMs: settings.coldMs,
      gradient: { hot, cold, noData: nil },
      typeFills: {
        md: LeafColorRule.typeColors('md').fill,
        canvas: LeafColorRule.typeColors('canvas').fill,
        excalidraw: LeafColorRule.typeColors('excalidraw').fill,
      },
    };
  }

  getAttentionMarkersV1(): AttentionMarkerV1[] {
    // Field by field: a setting added later must not leak into the V1 shape; tags
    // are copied so a consumer can't edit our live settings.
    return AttentionMarkerRule.stackingOrder(this.currentAttentionMarkers())
      .map(({ shape, tags, color }) => ({ shape, tags: [...tags], color }));
  }

  onChangeV1(callback: () => void): () => void {
    return this.changeNotifier.subscribe(callback);
  }
}
