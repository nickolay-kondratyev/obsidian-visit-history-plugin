import {
  FIELD_OPTIONS,
  GRADIENTS,
  GRADIENT_KEYS,
  type GradientKey,
} from '../../constants';
import {
  AGE_THRESHOLD_HARD_MIN,
  type AgeThresholds,
  type AgeUnit,
  type BoundedValue,
  type HeatmapConfig,
} from '../../../viewModel/heatmapConfig';
import { RadioGroup } from './RadioGroup';
import { RangeSlider } from './RangeSlider';
import { SegmentedToggle } from './SegmentedToggle';

const AGE_UNIT_OPTIONS: readonly { value: AgeUnit; label: string; title: string }[] = [
  { value: 'minutes', label: 'Minutes', title: 'Hot/cold thresholds in minutes' },
  { value: 'hours', label: 'Hours', title: 'Hot/cold thresholds in hours' },
  { value: 'days', label: 'Days', title: 'Hot/cold thresholds in days' },
];

/** Singular unit word, for "1 day" vs "3 days". */
const AGE_UNIT_SINGULAR: Record<AgeUnit, string> = {
  minutes: 'minute',
  hours: 'hour',
  days: 'day',
};

interface HeatmapOptionsProps {
  config: HeatmapConfig;
  onConfigChange: (partial: Partial<HeatmapConfig>) => void;
}

/**
 * Heatmap configuration: timestamp field, gradient radio group, age unit and
 * hot/cold threshold sliders (with editable bounds) of that unit — the other
 * units' sliders stay saved, untouched. Fully controlled — no internal
 * state; changes flow up via onConfigChange.
 */
export function HeatmapOptions({ config, onConfigChange }: HeatmapOptionsProps) {
  const g = GRADIENTS[config.gradKey];
  // Mono gradient has near-white/near-black endpoints; dim for dark-bg legibility.
  const hotColor = config.gradKey === 'mono' ? '#888888' : g.hot;
  const coldColor = config.gradKey === 'mono' ? '#666666' : g.cold;

  const unit = config.ageUnit;
  const active = config.ageThresholds[unit];

  function formatAge(value: number): string {
    return `${value} ${value === 1 ? AGE_UNIT_SINGULAR[unit] : unit}`;
  }

  /** Writes to the ACTIVE unit's thresholds only. */
  function onActiveThresholdsChange(partial: Partial<AgeThresholds>): void {
    onConfigChange({ ageThresholds: { ...config.ageThresholds, [unit]: { ...active, ...partial } } });
  }

  // Cross-invariant hot < cold: clamp the moved slider's VALUE against the
  // other one (bounds stay as the user set them).
  function onHotChange(range: BoundedValue): void {
    const value = Math.max(Math.min(range.value, active.cold.value - 1), range.min);
    onActiveThresholdsChange({ hot: { ...range, value } });
  }

  function onColdChange(range: BoundedValue): void {
    const value = Math.min(Math.max(range.value, active.hot.value + 1), range.max);
    onActiveThresholdsChange({ cold: { ...range, value } });
  }

  return (
    <div>
      <div className="cfg-label" style={{ marginBottom: '6px' }}>
        Timestamp field
      </div>
      <RadioGroup
        ariaLabel="Timestamp field"
        options={FIELD_OPTIONS}
        value={config.field}
        onChange={f => onConfigChange({ field: f })}
      />

      <div className="cfg-label" style={{ marginBottom: '6px' }}>
        Gradient
      </div>
      <select
        className="cfg-select"
        title="Heatmap color gradient"
        aria-label="Heatmap color gradient"
        value={config.gradKey}
        // DOM boundary: <option> values are exactly GRADIENT_KEYS entries.
        onChange={e => onConfigChange({ gradKey: e.target.value as GradientKey })}
      >
        {GRADIENT_KEYS.map(key => (
          <option key={key} value={key}>
            {GRADIENTS[key].label} — {GRADIENTS[key].sub}
          </option>
        ))}
      </select>

      <div className="cfg-label" style={{ marginBottom: '6px' }}>
        Age unit
      </div>
      <SegmentedToggle
        ariaLabel="Age unit"
        options={AGE_UNIT_OPTIONS}
        value={unit}
        onChange={u => onConfigChange({ ageUnit: u })}
      />
      {/* key={unit}: remount per unit so a bound input's draft never leaks into another unit. */}
      <RangeSlider
        key={`hot-${unit}`}
        label={<span style={{ color: hotColor }}>hot / new</span>}
        valueText={formatAge(active.hot.value)}
        title={`Files newer than this many ${unit} get the hot color`}
        range={active.hot}
        step={1}
        hardMin={AGE_THRESHOLD_HARD_MIN}
        onChange={onHotChange}
      />
      <RangeSlider
        key={`cold-${unit}`}
        label={<span style={{ color: coldColor }}>cold / old</span>}
        valueText={formatAge(active.cold.value)}
        title={`Files older than this many ${unit} get the cold color`}
        range={active.cold}
        step={1}
        hardMin={AGE_THRESHOLD_HARD_MIN}
        onChange={onColdChange}
      />

      <div
        className="grad-preview"
        style={{
          background: `linear-gradient(to right, ${g.hot}, ${g.cold})`,
        }}
      />
      <div className="grad-ends">
        <span>← newer</span>
        <span>older →</span>
      </div>
      <div className="null-row">
        <div className="null-pip" style={{ background: g.nil }} />
        <span>null / missing timestamp</span>
      </div>
    </div>
  );
}
