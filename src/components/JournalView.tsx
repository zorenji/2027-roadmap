import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ENERGY_LABELS,
  JournalEntry,
  MOOD_LABELS,
  SCHEMA_LIMITS,
  ThemeMode,
  formatReadableDate,
  formatShortDate,
  getTodayIso,
} from '../types/life';
import { JournalInput } from '../lib/dataService';

interface JournalViewProps {
  entries: JournalEntry[];
  theme: ThemeMode;
  onSave: (input: JournalInput, isExisting: boolean) => Promise<void>;
  onDelete: (entryId: string) => Promise<void>;
}

export function JournalView({ entries, theme, onSave, onDelete }: JournalViewProps) {
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [mood, setMood] = useState(4);
  const [energy, setEnergy] = useState(4);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [highlights, setHighlights] = useState<string[]>([]);
  const [newHighlight, setNewHighlight] = useState('');
  const [reflection, setReflection] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [search, setSearch] = useState('');

  const existingEntry = useMemo(
    () => entries.find((e) => e.date === selectedDate) ?? null,
    [entries, selectedDate]
  );

  // Sync editor draft when selectedDate or stored entry changes
  useEffect(() => {
    if (existingEntry) {
      setMood(existingEntry.mood);
      setEnergy(existingEntry.energy);
      setSleepHours(existingEntry.sleepHours);
      setHighlights(existingEntry.highlights);
      setReflection(existingEntry.reflection);
    } else {
      setMood(3);
      setEnergy(3);
      setSleepHours(7.5);
      setHighlights([]);
      setReflection('');
    }
    setSavedBanner(false);
  }, [existingEntry, selectedDate]);

  const sortedHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((e) =>
        q
          ? e.reflection.toLowerCase().includes(q) ||
            e.highlights.some((h) => h.toLowerCase().includes(q)) ||
            e.date.includes(q)
          : true
      );
  }, [entries, search]);

  const trendData = useMemo(() => {
    return [...entries]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((e) => ({
        date: formatShortDate(e.date),
        mood: e.mood,
        energy: e.energy,
        sleep: e.sleepHours,
      }));
  }, [entries]);

  const addHighlight = () => {
    const trimmed = newHighlight.trim().slice(0, SCHEMA_LIMITS.highlightItemMax);
    if (!trimmed || highlights.length >= SCHEMA_LIMITS.highlightMaxItems) return;
    setHighlights([...highlights, trimmed]);
    setNewHighlight('');
  };

  const removeHighlight = (idx: number) => {
    setHighlights(highlights.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await onSave(
        {
          date: selectedDate,
          mood,
          energy,
          sleepHours,
          highlights,
          reflection,
        },
        Boolean(existingEntry)
      );
      setSavedBanner(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Journal &amp; Daily Check-ins
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
          Record mood, energy, sleep, top highlights, and honest daily reflections.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {formatReadableDate(selectedDate)}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {existingEntry ? 'Editing saved entry' : 'New daily entry'}
              </p>
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Select check-in date"
              className="px-3 py-1.5 text-xs font-mono bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          {/* Mood */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">Mood</span>
              <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {mood}/5 · {MOOD_LABELS[mood]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMood(val)}
                  className={`py-2 px-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    mood === val
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white dark:bg-[#3B82F6] dark:border-[#3B82F6]'
                      : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] text-[#334155] dark:text-[#CBD5E1] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="font-mono tabular-nums">{val}</div>
                  <div className="text-[11px] opacity-90 mt-0.5 truncate">{MOOD_LABELS[val]}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Energy */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">Energy</span>
              <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {energy}/5 · {ENERGY_LABELS[energy]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setEnergy(val)}
                  className={`py-2 px-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    energy === val
                      ? 'bg-[#0F172A] border-[#0F172A] text-white dark:bg-[#F1F5F9] dark:border-[#F1F5F9] dark:text-[#0F172A]'
                      : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] text-[#334155] dark:text-[#CBD5E1] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="font-mono tabular-nums">{val}</div>
                  <div className="text-[11px] opacity-90 mt-0.5 truncate">{ENERGY_LABELS[val]}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Sleep Hours */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label htmlFor="sleep-hours" className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
              Sleep hours
            </label>
            <div className="flex items-center gap-3">
              <input
                id="sleep-hours"
                type="range"
                min={0}
                max={14}
                step={0.5}
                value={sleepHours}
                onChange={(e) => setSleepHours(Number(e.target.value))}
                className="w-40 accent-[#1D4ED8]"
              />
              <span className="font-mono text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular-nums w-12 text-right">
                {sleepHours.toFixed(1)}h
              </span>
            </div>
          </div>

          {/* Highlights (strictly max 5) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="new-highlight" className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                Highlights or priorities
              </label>
              <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {highlights.length} / {SCHEMA_LIMITS.highlightMaxItems}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="new-highlight"
                type="text"
                maxLength={SCHEMA_LIMITS.highlightItemMax}
                value={newHighlight}
                disabled={highlights.length >= SCHEMA_LIMITS.highlightMaxItems}
                onChange={(e) => setNewHighlight(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addHighlight();
                  }
                }}
                placeholder="Add a win, gratitude, or key focus..."
                className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] disabled:opacity-50"
              />
              <button
                type="button"
                onClick={addHighlight}
                disabled={!newHighlight.trim() || highlights.length >= SCHEMA_LIMITS.highlightMaxItems}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-[#F1F5F9] dark:bg-[#1E293B] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            {highlights.length > 0 && (
              <ul className="mt-3 divide-y divide-[#E4E7EC] dark:divide-[#1E293B] border-t border-b border-[#E4E7EC] dark:border-[#1E293B]">
                {highlights.map((h, i) => (
                  <li key={`${h}-${i}`} className="py-2 flex items-center justify-between gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
                    <span className="min-w-0 truncate">{h}</span>
                    <button
                      type="button"
                      onClick={() => removeHighlight(i)}
                      aria-label="Remove highlight"
                      className="p-1 text-[#64748B] hover:text-[#DC2626] rounded cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Reflection */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="reflection-text" className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                Daily reflection
              </label>
              <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {reflection.length} / {SCHEMA_LIMITS.reflectionMax}
              </span>
            </div>
            <textarea
              id="reflection-text"
              rows={5}
              maxLength={SCHEMA_LIMITS.reflectionMax}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="What went well today? What deserves attention tomorrow?"
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] resize-y"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="text-xs text-[#059669] dark:text-[#34D399] flex items-center gap-1.5">
              {savedBanner && (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Saved to your 2027 journal
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {existingEntry && (
                <button
                  type="button"
                  onClick={() => void onDelete(existingEntry.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#7F1D1D]/20 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : existingEntry ? 'Update Entry' : 'Save Check-in'}
              </button>
            </div>
          </div>
        </form>

        {/* Trend & History */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Mood &amp; Energy Trend
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 mb-4">
              Recent {trendData.length} logged days (scale 1–5)
            </p>
            {trendData.length < 2 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-8 text-center">
                Log at least 2 daily check-ins to visualize your mood and energy trajectory.
              </p>
            ) : (
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 8, right: 12, left: -20, bottom: 4 }}>
                    <XAxis
                      dataKey="date"
                      tick={{ fill: theme === 'dark' ? '#94A3B8' : '#64748B', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[1, 5]}
                      ticks={[1, 2, 3, 4, 5]}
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
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      type="monotone"
                      dataKey="mood"
                      name="Mood"
                      stroke={theme === 'dark' ? '#60A5FA' : '#1D4ED8'}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="energy"
                      name="Energy"
                      stroke={theme === 'dark' ? '#34D399' : '#059669'}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
            <div className="p-4 border-b border-[#E4E7EC] dark:border-[#1E293B] flex items-center justify-between gap-3">
              <h2 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Entry History ({entries.length})
              </h2>
              <div className="relative w-40">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  aria-label="Search journal entries"
                  className="w-full pl-8 pr-2.5 py-1 text-xs bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>
            </div>
            {sortedHistory.length === 0 ? (
              <p className="p-6 text-xs text-[#64748B] dark:text-[#94A3B8] text-center">
                No journal entries yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B] max-h-[380px] overflow-y-auto">
                {sortedHistory.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(entry.date)}
                      className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                        entry.date === selectedDate
                          ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/20'
                          : 'hover:bg-[#F7F8FA] dark:hover:bg-[#1E293B]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                        <span>{formatReadableDate(entry.date)}</span>
                        <span>
                          M {entry.mood} · E {entry.energy} · {entry.sleepHours}h
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#334155] dark:text-[#CBD5E1] line-clamp-2">
                        {entry.reflection || entry.highlights[0] || 'Check-in recorded.'}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
