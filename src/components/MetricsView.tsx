import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  METRIC_CATEGORY_META,
  MetricCategory,
  MetricLog,
  SCHEMA_LIMITS,
  ThemeMode,
  formatReadableDate,
  formatShortDate,
  getTodayIso,
} from '../types/life';
import { MetricLogInput } from '../lib/dataService';
import { Modal } from './Modal';

interface MetricsViewProps {
  logs: MetricLog[];
  theme: ThemeMode;
  onCreate: (input: MetricLogInput) => Promise<void>;
  onDelete: (metricLogId: string) => Promise<void>;
}

const CATEGORIES: MetricCategory[] = ['savings', 'fitness', 'reading', 'focus', 'custom'];

export function MetricsView({ logs, theme, onCreate, onDelete }: MetricsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<MetricCategory | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<MetricLogInput>({
    category: 'savings',
    label: 'Emergency Reserve',
    value: 0,
    unit: 'USD',
    date: getTodayIso(),
  });
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return logs
      .filter((l) => (selectedCategory === 'all' ? true : l.category === selectedCategory))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [logs, selectedCategory]);

  const seriesSummaries = useMemo(() => {
    const map = new Map<string, { label: string; category: MetricCategory; unit: string; latest: MetricLog; count: number }>();
    for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
      const key = `${log.category}::${log.label.toLowerCase()}`;
      const existing = map.get(key);
      map.set(key, {
        label: log.label,
        category: log.category,
        unit: log.unit,
        latest: log,
        count: (existing?.count ?? 0) + 1,
      });
    }
    return Array.from(map.values());
  }, [logs]);

  const chartSeriesKey = useMemo(() => {
    if (selectedCategory !== 'all') {
      const match = seriesSummaries.find((s) => s.category === selectedCategory);
      if (match) return `${match.category}::${match.label.toLowerCase()}`;
    }
    return seriesSummaries[0] ? `${seriesSummaries[0].category}::${seriesSummaries[0].label.toLowerCase()}` : null;
  }, [selectedCategory, seriesSummaries]);

  const activeSeriesInfo = useMemo(
    () => seriesSummaries.find((s) => `${s.category}::${s.label.toLowerCase()}` === chartSeriesKey) ?? null,
    [seriesSummaries, chartSeriesKey]
  );

  const chartData = useMemo(() => {
    if (!chartSeriesKey) return [];
    return logs
      .filter((l) => `${l.category}::${l.label.toLowerCase()}` === chartSeriesKey)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({
        date: formatShortDate(l.date),
        value: l.value,
      }));
  }, [logs, chartSeriesKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim()) return;
    setSaving(true);
    try {
      await onCreate(form);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const activeColor = activeSeriesInfo
    ? theme === 'dark'
      ? METRIC_CATEGORY_META[activeSeriesInfo.category].darkColor
      : METRIC_CATEGORY_META[activeSeriesInfo.category].color
    : theme === 'dark'
    ? '#60A5FA'
    : '#1D4ED8';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Life Metrics &amp; Snapshots
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Log savings balances, training totals, reading volume, or deep work hours over time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const cat = selectedCategory === 'all' ? 'savings' : selectedCategory;
            setForm({
              category: cat,
              label:
                cat === 'savings'
                  ? 'Emergency Reserve'
                  : cat === 'fitness'
                  ? 'Running Distance'
                  : cat === 'reading'
                  ? 'Pages Read'
                  : cat === 'focus'
                  ? 'Deep Work Hours'
                  : 'Custom Metric',
              value: 0,
              unit: METRIC_CATEGORY_META[cat].defaultUnit,
              date: getTodayIso(),
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Log Snapshot
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg overflow-x-auto w-fit max-w-full">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
          }`}
        >
          All Categories
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            {METRIC_CATEGORY_META[cat].label}
          </button>
        ))}
      </div>

      {/* Series Summary Row */}
      {seriesSummaries.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {seriesSummaries
            .filter((s) => (selectedCategory === 'all' ? true : s.category === selectedCategory))
            .slice(0, 4)
            .map((s) => (
              <div
                key={`${s.category}-${s.label}`}
                className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-5"
              >
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {METRIC_CATEGORY_META[s.category].label} · {s.count} {s.count === 1 ? 'log' : 'logs'}
                </p>
                <p className="mt-1 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  {s.label}
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                  {s.latest.value.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">
                    {s.unit}
                  </span>
                </p>
                <p className="mt-1 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                  As of {formatShortDate(s.latest.date)}
                </p>
              </div>
            ))}
        </div>
      )}

      {/* Progression Chart */}
      {activeSeriesInfo && chartData.length >= 2 && (
        <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {activeSeriesInfo.label}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {METRIC_CATEGORY_META[activeSeriesInfo.category].label} trajectory ({activeSeriesInfo.unit})
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="metricAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={activeColor} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={activeColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  tick={{ fill: theme === 'dark' ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: theme === 'dark' ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
                    borderColor: theme === 'dark' ? '#1E293B' : '#E4E7EC',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(val: unknown) => [`${Number(val).toLocaleString()} ${activeSeriesInfo.unit}`, activeSeriesInfo.label]}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={activeColor}
                  strokeWidth={2}
                  fill="url(#metricAreaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Ledger Table */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">No snapshots recorded yet</p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Log your first balance, distance, or reading snapshot to track momentum across 2027.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log First Snapshot
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-[#1E293B]">
                <th className="text-left text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-6 py-3">Date</th>
                <th className="text-left text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-4 py-3">Metric</th>
                <th className="text-left text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-4 py-3">Category</th>
                <th className="text-right text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-4 py-3">Value</th>
                <th className="text-right text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-6 py-3 w-[80px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#F7F8FA] dark:hover:bg-[#1E293B]/35 transition-colors">
                  <td className="px-6 py-3 font-mono text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                    {formatReadableDate(log.date)}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {log.label}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {METRIC_CATEGORY_META[log.category].label}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums whitespace-nowrap">
                    {log.value.toLocaleString()} {log.unit}
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    {confirmDeleteId === log.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          void onDelete(log.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1 text-[11px] font-medium text-white bg-[#DC2626] rounded cursor-pointer"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(log.id)}
                        aria-label={`Delete ${log.label} snapshot`}
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-md hover:bg-[#FEE2E2]/50 dark:hover:bg-[#7F1D1D]/20 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Log Snapshot Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Metric Snapshot"
        description="Track personal numbers chronologically throughout 2027."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="metric-cat" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Category
              </label>
              <select
                id="metric-cat"
                value={form.category}
                onChange={(e) => {
                  const cat = e.target.value as MetricCategory;
                  setForm({ ...form, category: cat, unit: METRIC_CATEGORY_META[cat].defaultUnit });
                }}
                className="w-full pl-3.5 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {METRIC_CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="metric-date" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Date
              </label>
              <input
                id="metric-date"
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="metric-label" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Metric name
            </label>
            <input
              id="metric-label"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.metricLabelMax}
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="e.g., Emergency Reserve, Body Weight, Books Read"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="metric-value" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Value
              </label>
              <input
                id="metric-value"
                type="number"
                step="any"
                required
                value={form.value}
                onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label htmlFor="metric-unit" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Unit
              </label>
              <input
                id="metric-unit"
                type="text"
                maxLength={SCHEMA_LIMITS.metricUnitMax}
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="USD, km, hrs"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Snapshot'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
