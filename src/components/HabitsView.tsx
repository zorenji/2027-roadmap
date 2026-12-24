import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  FULL_MONTH_LABELS_2027,
  Habit,
  HabitLog,
  PILLAR_META,
  PILLARS,
  Pillar,
  SCHEMA_LIMITS,
  computeHabitStreak,
  formatIsoDate,
  formatReadableDate,
  formatShortDate,
  getCategoryLabel,
} from '../types/life';
import { HabitInput } from '../lib/dataService';
import { Modal } from './Modal';

interface HabitsViewProps {
  habits: Habit[];
  habitLogs: HabitLog[];
  customCategories?: string[];
  onCreate: (input: HabitInput) => Promise<void>;
  onUpdate: (habitId: string, input: Partial<HabitInput>) => Promise<void>;
  onDelete: (habitId: string) => Promise<void>;
  onToggleLog: (habit: Habit, dateStr: string, current: boolean | undefined) => Promise<void>;
}

const EMPTY_HABIT: HabitInput = {
  title: '',
  pillar: 'health',
  targetDaysPerWeek: 5,
  scheduleLabel: 'Morning · 30 min',
  active: true,
};

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function getMonday(anchor: Date): Date {
  const copy = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function build2027Months(): Array<{
  monthIdx: number;
  label: string;
  leadingBlanks: number;
  days: Array<{ day: number; iso: string }>;
}> {
  return Array.from({ length: 12 }, (_, monthIdx) => {
    const firstDay = new Date(2027, monthIdx, 1);
    const weekday = firstDay.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = weekday === 0 ? 6 : weekday - 1; // Monday-first
    const daysInMonth = new Date(2027, monthIdx + 1, 0).getDate();
    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const iso = `2027-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { day, iso };
    });
    return {
      monthIdx,
      label: FULL_MONTH_LABELS_2027[monthIdx],
      leadingBlanks,
      days,
    };
  });
}

const MONTHS_2027 = build2027Months();

const CUSTOM_NEW_VALUE = '__custom_new__';

export function HabitsView({
  habits,
  habitLogs,
  customCategories = [],
  onCreate,
  onUpdate,
  onDelete,
  onToggleLog,
}: HabitsViewProps) {
  const [viewMode, setViewMode] = useState<'week' | 'year'>('week');
  const [yearHabitFilter, setYearHabitFilter] = useState<string>('all');
  const [dayModalIso, setDayModalIso] = useState<string | null>(null);

  const [weekOffset, setWeekOffset] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [form, setForm] = useState<HabitInput>(EMPTY_HABIT);
  const [pillarSelect, setPillarSelect] = useState<string>('health');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const availableCustomCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customCategories) {
      const trimmed = c.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
    for (const h of habits) {
      if (h.pillar === 'custom' && h.customCategory?.trim()) {
        const trimmed = h.customCategory.trim();
        if (!map.has(trimmed.toLowerCase())) map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values());
  }, [customCategories, habits]);

  const logsByKey = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const log of habitLogs) {
      map.set(`${log.habitId}_${log.date}`, log.completed);
    }
    return map;
  }, [habitLogs]);

  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);
  const visibleHabits = useMemo(
    () => habits.filter((h) => (showArchived ? true : h.active)),
    [habits, showArchived]
  );

  const weekDates = useMemo(() => {
    const monday = getMonday(new Date());
    monday.setDate(monday.getDate() + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      return {
        iso: formatIsoDate(dt),
        dayLabel: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: dt.getDate(),
        isToday: formatIsoDate(dt) === formatIsoDate(new Date()),
      };
    });
  }, [weekOffset]);

  const focusedHabit = useMemo(() => {
    if (selectedHabitId) {
      return habits.find((h) => h.id === selectedHabitId) ?? visibleHabits[0] ?? null;
    }
    return visibleHabits[0] ?? null;
  }, [selectedHabitId, habits, visibleHabits]);

  const last35Days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 35 }, (_, i) => {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (34 - i));
      return {
        iso: formatIsoDate(dt),
        label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      };
    });
  }, []);

  const yearStats = useMemo(() => {
    let totalChecks = 0;
    let activeDays = 0;
    const pool =
      yearHabitFilter === 'all'
        ? activeHabits
        : activeHabits.filter((h) => h.id === yearHabitFilter);

    for (const month of MONTHS_2027) {
      for (const d of month.days) {
        let dayHits = 0;
        for (const h of pool) {
          if (logsByKey.get(`${h.id}_${d.iso}`)) {
            dayHits += 1;
            totalChecks += 1;
          }
        }
        if (dayHits > 0) activeDays += 1;
      }
    }
    return { totalChecks, activeDays };
  }, [activeHabits, logsByKey, yearHabitFilter]);

  const openCreate = () => {
    setEditingHabit(null);
    setForm(EMPTY_HABIT);
    setPillarSelect(EMPTY_HABIT.pillar);
    setCustomCategoryInput('');
    setModalOpen(true);
  };

  const openEdit = (habit: Habit) => {
    setEditingHabit(habit);
    const customLabel = (habit.customCategory ?? '').trim();
    const matchesSaved =
      habit.pillar === 'custom' &&
      availableCustomCategories.some((c) => c.toLowerCase() === customLabel.toLowerCase());
    setForm({
      title: habit.title,
      pillar: habit.pillar,
      customCategory: habit.customCategory,
      targetDaysPerWeek: habit.targetDaysPerWeek,
      scheduleLabel: habit.scheduleLabel,
      active: habit.active,
    });
    setPillarSelect(
      habit.pillar === 'custom' ? (matchesSaved ? `custom:${customLabel}` : CUSTOM_NEW_VALUE) : habit.pillar
    );
    setCustomCategoryInput(habit.pillar === 'custom' ? customLabel : '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    let pillar: Pillar = 'health';
    let customCategory: string | undefined;
    if (pillarSelect === CUSTOM_NEW_VALUE) {
      pillar = 'custom';
      customCategory = customCategoryInput.trim().slice(0, SCHEMA_LIMITS.customCategoryLenMax) || 'Custom';
    } else if (pillarSelect.startsWith('custom:')) {
      pillar = 'custom';
      customCategory = pillarSelect.slice('custom:'.length);
    } else {
      pillar = pillarSelect as Pillar;
    }
    const payload: HabitInput = { ...form, pillar, customCategory };
    setSaving(true);
    try {
      if (editingHabit) {
        await onUpdate(editingHabit.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const getCellIntensity = (iso: string): { level: 0 | 1 | 2 | 3; count: number; total: number } => {
    if (yearHabitFilter === 'all') {
      const total = activeHabits.length;
      if (total === 0) return { level: 0, count: 0, total: 0 };
      let count = 0;
      for (const h of activeHabits) {
        if (logsByKey.get(`${h.id}_${iso}`)) count += 1;
      }
      if (count === 0) return { level: 0, count, total };
      const ratio = count / total;
      if (ratio >= 1) return { level: 3, count, total };
      if (ratio >= 0.5) return { level: 2, count, total };
      return { level: 1, count, total };
    }
    const done = Boolean(logsByKey.get(`${yearHabitFilter}_${iso}`));
    return { level: done ? 3 : 0, count: done ? 1 : 0, total: 1 };
  };

  const handleYearDayClick = (iso: string) => {
    if (yearHabitFilter === 'all') {
      setDayModalIso(iso);
      return;
    }
    const target = activeHabits.find((h) => h.id === yearHabitFilter);
    if (!target) return;
    const key = `${target.id}_${iso}`;
    const existing = logsByKey.has(key) ? logsByKey.get(key) : undefined;
    void onToggleLog(target, iso, existing);
  };

  const selectedFilterHabit =
    yearHabitFilter === 'all' ? null : activeHabits.find((h) => h.id === yearHabitFilter) ?? null;

  const weekRangeLabel = `${formatShortDate(weekDates[0].iso)} – ${formatShortDate(weekDates[6].iso)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Habits &amp; Streaks
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Track weekly execution and view your full 2027 consistency calendar at a glance.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Habit
        </button>
      </div>

      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl px-4 py-3">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'week'
                ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            Weekly Matrix
          </button>
          <button
            type="button"
            onClick={() => setViewMode('year')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'year'
                ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            2027 Year Calendar
          </button>
        </div>

        {viewMode === 'week' ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Previous week"
                className="p-1.5 text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-md cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular-nums min-w-[138px] text-center">
                {weekRangeLabel}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                aria-label="Next week"
                className="p-1.5 text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-md cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-[#CBD5E1]"
              />
              Show paused
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={yearHabitFilter}
              onChange={(e) => setYearHabitFilter(e.target.value)}
              aria-label="Filter 2027 calendar by habit"
              className="pl-3 pr-9 py-2 text-xs font-medium bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
            >
              <option value="all">All active habits ({activeHabits.length})</option>
              {activeHabits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title}
                </option>
              ))}
            </select>
            <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {yearStats.activeDays} active days · {yearStats.totalChecks} check-offs
            </span>
          </div>
        )}
      </div>

      {/* FULL 2027 YEAR CALENDAR VIEW */}
      {viewMode === 'year' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8] px-1">
            <span>
              {selectedFilterHabit
                ? `Click any date in 2027 to toggle "${selectedFilterHabit.title}".`
                : 'Click any date in 2027 to check off or inspect habits for that day.'}
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#EEF2F6] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155]" />
                None
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#BFDBFE] dark:bg-[#1E3A8A]" />
                Partial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#60A5FA] dark:bg-[#2563EB]" />
                Most
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#1D4ED8] dark:bg-[#60A5FA]" />
                All
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {MONTHS_2027.map((month) => {
              let monthCompleted = 0;
              let monthActiveDays = 0;
              for (const d of month.days) {
                const stats = getCellIntensity(d.iso);
                monthCompleted += stats.count;
                if (stats.count > 0) monthActiveDays += 1;
              }
              return (
                <div
                  key={month.monthIdx}
                  className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-4"
                >
                  <div className="flex items-baseline justify-between gap-2 mb-3">
                    <h2 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {month.label} 2027
                    </h2>
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {monthActiveDays}d · {monthCompleted}✓
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-1 mb-1">
                    {WEEKDAY_INITIALS.map((w, i) => (
                      <div
                        key={i}
                        className="text-center text-[10px] font-mono text-[#94A3B8] dark:text-[#64748B]"
                      >
                        {w}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: month.leadingBlanks }).map((_, i) => (
                      <div key={`blank-${i}`} className="aspect-square" />
                    ))}
                    {month.days.map((d) => {
                      const info = getCellIntensity(d.iso);
                      const cellClass =
                        info.level === 3
                          ? 'bg-[#1D4ED8] dark:bg-[#60A5FA] text-white dark:text-[#0B0F17] border-transparent font-medium'
                          : info.level === 2
                          ? 'bg-[#60A5FA] dark:bg-[#2563EB] text-white border-transparent'
                          : info.level === 1
                          ? 'bg-[#DBEAFE] dark:bg-[#1E3A8A] text-[#1E3A8A] dark:text-[#BFDBFE] border-transparent'
                          : 'bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#64748B] dark:text-[#64748B] border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#94A3B8]';
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => handleYearDayClick(d.iso)}
                          title={`${formatReadableDate(d.iso)}: ${info.count}/${info.total} completed`}
                          aria-label={`${formatReadableDate(d.iso)}: ${info.count} of ${info.total} habits completed`}
                          className={`aspect-square rounded-[4px] border text-[10px] font-mono tabular-nums flex items-center justify-center transition-colors cursor-pointer ${cellClass}`}
                        >
                          {d.day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* WEEKLY MATRIX VIEW */}
      {viewMode === 'week' && (
        <>
          {visibleHabits.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">No habits tracked yet</p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Create a recurring morning, workday, or evening habit to track streaks.
              </p>
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add First Habit
              </button>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E7EC] dark:border-[#1E293B]">
                    <th className="text-left text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-6 py-3.5 w-[260px]">
                      Habit
                    </th>
                    {weekDates.map((d) => (
                      <th
                        key={d.iso}
                        className={`text-center text-xs font-medium px-2 py-3.5 ${
                          d.isToday
                            ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        <div>{d.dayLabel}</div>
                        <div className="font-mono tabular-nums mt-0.5">{d.dayNum}</div>
                      </th>
                    ))}
                    <th className="text-right text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-4 py-3.5">
                      Week
                    </th>
                    <th className="text-right text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-4 py-3.5">
                      Streak
                    </th>
                    <th className="text-right text-xs font-medium text-[#64748B] dark:text-[#94A3B8] px-5 py-3.5 w-[96px]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
                  {visibleHabits.map((habit) => {
                    const weekDone = weekDates.filter((d) => logsByKey.get(`${habit.id}_${d.iso}`)).length;
                    const streak = computeHabitStreak(habit.id, logsByKey);
                    const meta = PILLAR_META[habit.pillar];
                    const isSelected = focusedHabit?.id === habit.id;
                    return (
                      <tr
                        key={habit.id}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-[#F7F8FA] dark:bg-[#1E293B]/45'
                            : 'hover:bg-[#F7F8FA]/60 dark:hover:bg-[#1E293B]/25'
                        }`}
                      >
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            onClick={() => setSelectedHabitId(habit.id)}
                            className="text-left block w-full cursor-pointer"
                          >
                            <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              {habit.title}
                            </p>
                            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                              <span className={meta.textClass}>{getCategoryLabel(habit.pillar, habit.customCategory)}</span>
                              {habit.scheduleLabel ? ` · ${habit.scheduleLabel}` : ''}
                              {!habit.active ? ' · Paused' : ''}
                            </p>
                          </button>
                        </td>
                        {weekDates.map((d) => {
                          const key = `${habit.id}_${d.iso}`;
                          const currentState = logsByKey.has(key) ? logsByKey.get(key) : undefined;
                          const done = Boolean(currentState);
                          return (
                            <td key={d.iso} className="text-center px-2 py-4">
                              <button
                                type="button"
                                onClick={() => void onToggleLog(habit, d.iso, currentState)}
                                aria-label={`Mark ${habit.title} on ${d.iso} as ${done ? 'incomplete' : 'complete'}`}
                                className={`w-8 h-8 mx-auto rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                                  done
                                    ? 'text-white border-transparent'
                                    : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#64748B] bg-white dark:bg-[#0B0F17]'
                                }`}
                                style={done ? { backgroundColor: meta.color } : undefined}
                              >
                                {done && <Check className="w-4 h-4 stroke-[2.5]" />}
                              </button>
                            </td>
                          );
                        })}
                        <td className="text-right font-mono text-xs text-[#334155] dark:text-[#CBD5E1] px-4 py-4 tabular-nums whitespace-nowrap">
                          {weekDone} / {habit.targetDaysPerWeek}
                        </td>
                        <td className="text-right font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] px-4 py-4 tabular-nums whitespace-nowrap">
                          {streak}d
                        </td>
                        <td className="text-right px-5 py-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(habit)}
                              aria-label={`Edit ${habit.title}`}
                              className="p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === habit.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void onDelete(habit.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-medium text-white bg-[#DC2626] rounded cursor-pointer"
                              >
                                Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(habit.id)}
                                aria-label={`Delete ${habit.title}`}
                                className="p-1.5 text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-md hover:bg-[#FEE2E2]/50 dark:hover:bg-[#7F1D1D]/20 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {focusedHabit && (
            <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    35-Day Consistency: {focusedHabit.title}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    Click any square to toggle completion for that date.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#334155] dark:text-[#CBD5E1] tabular-nums">
                  {last35Days.filter((d) => logsByKey.get(`${focusedHabit.id}_${d.iso}`)).length} / 35 days completed
                </span>
              </div>

              <div className="grid grid-cols-7 sm:grid-cols-12 lg:grid-cols-[repeat(35,minmax(0,1fr))] gap-1.5">
                {last35Days.map((day) => {
                  const key = `${focusedHabit.id}_${day.iso}`;
                  const currentState = logsByKey.has(key) ? logsByKey.get(key) : undefined;
                  const done = Boolean(currentState);
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      title={`${day.label}: ${done ? 'Completed' : 'Not logged'}`}
                      aria-label={`${day.label}: ${done ? 'Completed' : 'Not logged'}`}
                      onClick={() => void onToggleLog(focusedHabit, day.iso, currentState)}
                      className={`aspect-square rounded-sm border transition-colors cursor-pointer ${
                        done
                          ? 'border-transparent'
                          : 'border-[#E4E7EC] dark:border-[#1E293B] bg-[#F1F5F9] dark:bg-[#0B0F17] hover:border-[#94A3B8]'
                      }`}
                      style={done ? { backgroundColor: PILLAR_META[focusedHabit.pillar].color } : undefined}
                    />
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Day Detail Modal (from 2027 Year Calendar click) */}
      <Modal
        open={dayModalIso !== null}
        onClose={() => setDayModalIso(null)}
        title={dayModalIso ? formatReadableDate(dayModalIso) : 'Habit Log'}
        description="Toggle any active habit for this date."
      >
        {activeHabits.length === 0 ? (
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">No active habits yet.</p>
        ) : (
          <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
            {activeHabits.map((h) => {
              const iso = dayModalIso ?? '2027-01-01';
              const key = `${h.id}_${iso}`;
              const existing = logsByKey.has(key) ? logsByKey.get(key) : undefined;
              const done = Boolean(existing);
              return (
                <li key={h.id} className="py-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void onToggleLog(h, iso, existing)}
                    className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                          : 'border-[#CBD5E1] dark:border-[#475569]'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">{h.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {getCategoryLabel(h.pillar, h.customCategory)}
                      </p>
                    </div>
                  </button>
                  <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {done ? 'Done' : 'Missed'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>

      {/* Create / Edit Habit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'New Habit'}
        description="Consistent small actions compound across 2027."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="habit-title" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Habit name
            </label>
            <input
              id="habit-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.habitTitleMax}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Morning walk outside"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="habit-pillar" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Category
              </label>
              <select
                id="habit-pillar"
                value={pillarSelect}
                onChange={(e) => setPillarSelect(e.target.value)}
                className="w-full pl-3.5 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                {PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {PILLAR_META[p].shortLabel}
                  </option>
                ))}
                {availableCustomCategories.map((c) => (
                  <option key={`custom:${c}`} value={`custom:${c}`}>
                    {c}
                  </option>
                ))}
                <option value={CUSTOM_NEW_VALUE}>Custom...</option>
              </select>
            </div>
            <div>
              <label htmlFor="habit-freq" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Target days / week
              </label>
              <input
                id="habit-freq"
                type="number"
                min={1}
                max={7}
                value={form.targetDaysPerWeek}
                onChange={(e) => setForm({ ...form, targetDaysPerWeek: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          {pillarSelect === CUSTOM_NEW_VALUE && (
            <div>
              <label htmlFor="habit-custom-cat" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Custom category name
              </label>
              <input
                id="habit-custom-cat"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.customCategoryLenMax}
                value={customCategoryInput}
                onChange={(e) => setCustomCategoryInput(e.target.value)}
                placeholder="e.g., Spirituality, Parenting, Community"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          )}

          <div>
            <label htmlFor="habit-schedule" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Cue or schedule note
            </label>
            <input
              id="habit-schedule"
              type="text"
              maxLength={SCHEMA_LIMITS.habitScheduleMax}
              value={form.scheduleLabel}
              onChange={(e) => setForm({ ...form, scheduleLabel: e.target.value })}
              placeholder="e.g., 07:00 · After coffee"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="rounded border-[#CBD5E1]"
            />
            Active in daily dashboard
          </label>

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
              {saving ? 'Saving...' : editingHabit ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
