import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Edit3,
  LayoutGrid,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AppView,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  Milestone,
  PILLAR_META,
  PILLARS,
  QUARTERS,
  ThemeMode,
  UserProfile,
  computeGoalProgress,
  formatIsoDate,
  formatShortDate,
  formatTargetMonth,
  get2027TemporalStatus,
  getCategoryLabel,
  getTodayIso,
} from '../types/life';
import { Modal } from './Modal';

interface OverviewViewProps {
  profile: UserProfile | null;
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  milestones: Milestone[];
  journalEntries: JournalEntry[];
  theme: ThemeMode;
  onNavigate: (view: AppView) => void;
  onToggleHabit: (habit: Habit, dateStr: string, current: boolean | undefined) => Promise<void>;
  onSeedStarter: () => Promise<void>;
  onSaveIntention: (focusWord: string, intention: string) => Promise<void>;
  seeding: boolean;
}

const DAWN_BANNER_PATH = '/src/assets/images/horizon_dawn_banner_1798095160868.jpg';

export function OverviewView({
  profile,
  goals,
  habits,
  habitLogs,
  milestones,
  journalEntries,
  theme,
  onNavigate,
  onToggleHabit,
  onSeedStarter,
  onSaveIntention,
  seeding,
}: OverviewViewProps) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const [intentionModalOpen, setIntentionModalOpen] = useState(false);
  const [draftWord, setDraftWord] = useState(profile?.yearFocusWord || 'Clarity');
  const [draftIntention, setDraftIntention] = useState(
    profile?.yearIntention || 'Build steady momentum across health, meaningful work, and restorative time.'
  );
  const [savingIntention, setSavingIntention] = useState(false);

  const todayIso = getTodayIso();
  const temporal = useMemo(() => get2027TemporalStatus(new Date()), []);

  const logsByKey = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const log of habitLogs) {
      map.set(`${log.habitId}_${log.date}`, log.completed);
    }
    return map;
  }, [habitLogs]);

  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);

  const avgGoalProgress = useMemo(() => {
    if (goals.length === 0) return 0;
    const sum = goals.reduce((acc, g) => acc + computeGoalProgress(g), 0);
    return Math.round(sum / goals.length);
  }, [goals]);

  const last7DayRate = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const today = new Date();
    let completed = 0;
    const possible = activeHabits.length * 7;
    for (let i = 0; i < 7; i += 1) {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = formatIsoDate(dt);
      for (const h of activeHabits) {
        if (logsByKey.get(`${h.id}_${iso}`)) completed += 1;
      }
    }
    return Math.round((completed / possible) * 100);
  }, [activeHabits, logsByKey]);

  const upcomingMilestones = useMemo(() => {
    return [...milestones]
      .filter((m) => !m.completed)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [milestones]);

  const latestJournal = useMemo(() => {
    return [...journalEntries].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  }, [journalEntries]);

  const pillarChartData = useMemo(() => {
    const base = PILLARS.map((pillar) => {
      const pillarGoals = goals.filter((g) => g.pillar === pillar);
      const avg =
        pillarGoals.length > 0
          ? Math.round(pillarGoals.reduce((acc, g) => acc + computeGoalProgress(g), 0) / pillarGoals.length)
          : 0;
      const habitCount = activeHabits.filter((h) => h.pillar === pillar).length;
      return {
        pillar,
        name: PILLAR_META[pillar].shortLabel,
        progress: avg,
        goalsCount: pillarGoals.length,
        habitsCount: habitCount,
        color: theme === 'dark' ? PILLAR_META[pillar].darkColor : PILLAR_META[pillar].color,
      };
    });
    const customGoals = goals.filter((g) => g.pillar === 'custom');
    const customHabits = activeHabits.filter((h) => h.pillar === 'custom');
    if (customGoals.length > 0 || customHabits.length > 0) {
      const avg =
        customGoals.length > 0
          ? Math.round(customGoals.reduce((acc, g) => acc + computeGoalProgress(g), 0) / customGoals.length)
          : 0;
      base.push({
        pillar: 'custom',
        name: 'Custom',
        progress: avg,
        goalsCount: customGoals.length,
        habitsCount: customHabits.length,
        color: theme === 'dark' ? PILLAR_META.custom.darkColor : PILLAR_META.custom.color,
      });
    }
    return base;
  }, [goals, activeHabits, theme]);

  const isEmpty = goals.length === 0 && habits.length === 0 && milestones.length === 0;
  const completedGoalsCount = goals.filter((g) => g.status === 'completed').length;
  const todayHabitsDone = activeHabits.filter((h) => logsByKey.get(`${h.id}_${todayIso}`)).length;

  const openIntentionModal = () => {
    setDraftWord(profile?.yearFocusWord || 'Clarity');
    setDraftIntention(
      profile?.yearIntention || 'Build steady momentum across health, meaningful work, and restorative time.'
    );
    setIntentionModalOpen(true);
  };

  const handleSaveIntention = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIntention(true);
    try {
      await onSaveIntention(draftWord, draftIntention);
      setIntentionModalOpen(false);
    } finally {
      setSavingIntention(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dawn Horizon Focal Banner */}
      <section className="relative rounded-xl overflow-hidden border border-[#E4E7EC] dark:border-[#1E293B] bg-[#0F172A] min-h-[210px] sm:min-h-[228px] flex items-end">
        {!bannerFailed ? (
          <img
            src={DAWN_BANNER_PATH}
            alt="Calm alpine horizon at first dawn light"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#1E3A5F] to-[#1D4ED8]/60" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0B1120]/90 via-[#0B1120]/50 to-[#0B1120]/20"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-200/90 mb-2.5">
              <span>{temporal.label}</span>
              <span aria-hidden="true">·</span>
              <span>{temporal.sublabel}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight [text-wrap:balance]">
              2027 Theme: {profile?.yearFocusWord || 'Clarity'}
            </h1>
            <p className="mt-2 text-sm text-slate-200/95 leading-relaxed max-w-[60ch]">
              {profile?.yearIntention ||
                'Build steady momentum across health, meaningful work, and restorative time.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openIntentionModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Theme
            </button>
          </div>
        </div>
      </section>

      {/* Optional Empty-State Onboarding */}
      {isEmpty && (
        <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Start shaping your 2027
            </h2>
            <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Your dashboard is ready for 2027. Walk through the setup questionnaire to choose your focus areas, confirm goals and milestones, and generate your quarterly roadmap.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void onSeedStarter()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
              Launch 2027 Setup Wizard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-[#F1F5F9] dark:bg-[#1E293B] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Goal
            </button>
          </div>
        </section>
      )}

      {/* 4-Column Flat KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] dark:divide-[#1E293B]">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Annual Goal Pace</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
            {avgGoalProgress}%
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {completedGoalsCount} of {goals.length} completed
          </p>
        </div>

        <div className="p-5 sm:p-6 border-l border-[#E4E7EC] dark:border-[#1E293B] lg:border-l-0">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">7-Day Habit Rate</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
            {last7DayRate}%
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {todayHabitsDone} / {activeHabits.length} logged today
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Open Milestones</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
            {milestones.filter((m) => !m.completed).length}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
            {upcomingMilestones[0]
              ? `Next: ${formatTargetMonth(upcomingMilestones[0].date, 'short')}`
              : 'No upcoming milestones'}
          </p>
        </div>

        <div className="p-5 sm:p-6 border-l border-[#E4E7EC] dark:border-[#1E293B] lg:border-l-0">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Journal Check-ins</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
            {journalEntries.length}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
            {latestJournal ? `Last: ${formatShortDate(latestJournal.date)}` : 'Start your first entry'}
          </p>
        </div>
      </section>

      {/* Main 2-Column Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Habits Quick Check */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
            <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Today&apos;s Habits
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums mt-0.5">
                  {formatShortDate(todayIso)} · {todayHabitsDone} of {activeHabits.length} done
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Full matrix
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeHabits.length === 0 ? (
              <div className="p-6 text-sm text-[#64748B] dark:text-[#94A3B8]">
                No active habits yet.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="text-[#1D4ED8] dark:text-[#60A5FA] font-medium hover:underline cursor-pointer"
                >
                  Add a daily ritual
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
                {activeHabits.slice(0, 6).map((habit) => {
                  const key = `${habit.id}_${todayIso}`;
                  const currentState = logsByKey.has(key) ? logsByKey.get(key) : undefined;
                  const done = Boolean(currentState);
                  return (
                    <li key={habit.id} className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F8FA] dark:hover:bg-[#1E293B]/40 transition-colors">
                      <button
                        type="button"
                        onClick={() => void onToggleHabit(habit, todayIso, currentState)}
                        className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            done
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] dark:bg-[#3B82F6] dark:border-[#3B82F6] text-white'
                              : 'border-[#CBD5E1] dark:border-[#475569] bg-white dark:bg-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium truncate ${
                              done
                                ? 'line-through text-[#64748B] dark:text-[#64748B]'
                                : 'text-[#0F172A] dark:text-[#F1F5F9]'
                            }`}
                          >
                            {habit.title}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                            {getCategoryLabel(habit.pillar, habit.customCategory)}
                            {habit.scheduleLabel ? ` · ${habit.scheduleLabel}` : ''}
                            {` · ${habit.targetDaysPerWeek}d/wk`}
                          </p>
                        </div>
                      </button>
                      <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                        {done ? 'Done' : 'Pending'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 2027 Quarterly Horizon */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
            <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  2027 Quarterly Horizon
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  Goals and milestones mapped across Q1–Q4
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('milestones')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Timeline
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC] dark:divide-[#1E293B]">
              {QUARTERS.map((q) => {
                const qGoals = goals.filter((g) => g.quarter === q);
                const qMilestones = milestones.filter((m) => m.quarter === q);
                const qDone = qMilestones.filter((m) => m.completed).length;
                const isCurrent = !temporal.isBefore2027 && temporal.currentQuarter === q;
                return (
                  <div key={q} className="p-5">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {q} 2027
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                          Now
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                      {qGoals.length} {qGoals.length === 1 ? 'goal' : 'goals'}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums mt-0.5">
                      {qMilestones.length} {qMilestones.length === 1 ? 'milestone' : 'milestones'}
                      {qMilestones.length > 0 ? ` (${qDone} done)` : ''}
                    </p>
                    {qMilestones[0] && (
                      <p className="mt-3 pt-3 border-t border-[#E4E7EC] dark:border-[#1E293B] text-xs text-[#0F172A] dark:text-[#E2E8F0] line-clamp-2">
                        {qMilestones[0].title}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Life Pillar Balance Chart */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Pillar Progress
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  Average completion % by life area
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                All goals
              </button>
            </div>

            <div className="h-[276px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={pillarChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fill: theme === 'dark' ? '#94A3B8' : '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={92}
                    tick={{ fill: theme === 'dark' ? '#CBD5E1' : '#334155', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: theme === 'dark' ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
                      borderColor: theme === 'dark' ? '#1E293B' : '#E4E7EC',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
                    }}
                    formatter={(val: unknown) => [`${String(val)}%`, 'Goal progress']}
                  />
                  <Bar dataKey="progress" radius={[0, 4, 4, 0]} barSize={18}>
                    {pillarChartData.map((entry) => (
                      <Cell key={entry.pillar} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Upcoming Milestones */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
            <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
              <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Upcoming Milestones
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('milestones')}
                className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all
              </button>
            </div>
            {upcomingMilestones.length === 0 ? (
              <div className="p-6 text-sm text-[#64748B] dark:text-[#94A3B8]">
                No upcoming milestones scheduled.
              </div>
            ) : (
              <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
                {upcomingMilestones.map((ms) => (
                  <li key={ms.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                        {ms.title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {getCategoryLabel(ms.pillar, ms.customCategory)} · {ms.quarter}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                      {formatTargetMonth(ms.date, 'short')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Latest Reflection Prompt */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-2">
              <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Daily Check-in
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('journal')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {latestJournal?.date === todayIso ? 'Update today' : 'Write entry'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {latestJournal ? (
              <div>
                <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {formatShortDate(latestJournal.date)} · Mood {latestJournal.mood}/5 · Energy {latestJournal.energy}/5
                </p>
                <p className="mt-2.5 text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed line-clamp-3">
                  {latestJournal.reflection || 'Check-in logged with highlights and ratings.'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Capture mood, energy, sleep hours, and a short reflection each day to spot patterns across 2027.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Edit 2027 Theme Modal */}
      <Modal
        open={intentionModalOpen}
        onClose={() => setIntentionModalOpen(false)}
        title="2027 Theme & Intention"
        description="A quiet north star displayed at the top of your dashboard."
      >
        <form onSubmit={(e) => void handleSaveIntention(e)} className="space-y-4">
          <div>
            <label htmlFor="focus-word" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Focus word
            </label>
            <input
              id="focus-word"
              type="text"
              maxLength={48}
              value={draftWord}
              onChange={(e) => setDraftWord(e.target.value)}
              placeholder="e.g., Clarity, Depth, Momentum"
              required
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>
          <div>
            <label htmlFor="year-intention" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Annual intention
            </label>
            <textarea
              id="year-intention"
              rows={3}
              maxLength={300}
              value={draftIntention}
              onChange={(e) => setDraftIntention(e.target.value)}
              placeholder="What matters most in 2027?"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] resize-none"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIntentionModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingIntention}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {savingIntention ? 'Saving...' : 'Save Theme'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
