import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Wand2 } from 'lucide-react';
import {
  Goal,
  PACE_STATUS_META,
  PILLAR_META,
  PaceStatus,
  SCHEMA_LIMITS,
  WeeklyCheckin,
  computeGoalProgress,
  formatIsoDate,
  formatReadableDate,
  formatShortDate,
  getCategoryLabel,
  getWeekStartIso,
  isGoalQuantified,
} from '../types/life';
import { generateWeeklyReview } from '../lib/aiApi';

interface WeeklyCheckinViewProps {
  goals: Goal[];
  checkins: WeeklyCheckin[];
  onUpdateGoalPace: (goalId: string, status: PaceStatus) => Promise<void>;
  onSaveCheckin: (
    input: Omit<WeeklyCheckin, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
}

const PACE_OPTIONS: PaceStatus[] = ['ahead', 'on_track', 'off_track'];

export function WeeklyCheckinView({
  goals,
  checkins,
  onUpdateGoalPace,
  onSaveCheckin,
}: WeeklyCheckinViewProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const weekStart = useMemo(() => {
    const base = getWeekStartIso(new Date());
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(y, m - 1, d + weekOffset * 7);
    return formatIsoDate(dt);
  }, [weekOffset]);

  const weekEnd = useMemo(() => {
    const [y, m, d] = weekStart.split('-').map(Number);
    return formatIsoDate(new Date(y, m - 1, d + 6));
  }, [weekStart]);

  const existing = useMemo(
    () => checkins.find((c) => c.weekStart === weekStart) ?? null,
    [checkins, weekStart]
  );

  const [overallStatus, setOverallStatus] = useState<PaceStatus>('on_track');
  const [wins, setWins] = useState('');
  const [blockers, setBlockers] = useState('');
  const [nextWeekFocus, setNextWeekFocus] = useState('');
  const [aiAdvice, setAiAdvice] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [reviewingAi, setReviewingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) {
      setOverallStatus(existing.overallStatus);
      setWins(existing.wins);
      setBlockers(existing.blockers);
      setNextWeekFocus(existing.nextWeekFocus);
      setAiAdvice(existing.aiAdvice);
    } else {
      setOverallStatus('on_track');
      setWins('');
      setBlockers('');
      setNextWeekFocus('');
      setAiAdvice('');
    }
    setSavedFlag(false);
    setAiError(null);
  }, [existing, weekStart]);

  const activeGoals = useMemo(() => goals.filter((g) => g.status !== 'paused'), [goals]);
  const paceCounts = useMemo(() => {
    const ahead = activeGoals.filter((g) => g.paceStatus === 'ahead').length;
    const off = activeGoals.filter((g) => g.paceStatus === 'off_track').length;
    const on = activeGoals.length - ahead - off;
    return { ahead, on, off };
  }, [activeGoals]);

  const handleGetAiReview = async () => {
    setReviewingAi(true);
    setAiError(null);
    try {
      const advice = await generateWeeklyReview({
        weekStart,
        overallStatus,
        goals: activeGoals.map((g) => ({
          title: g.title,
          paceStatus: g.paceStatus ?? 'on_track',
          progressPct: computeGoalProgress(g),
        })),
        wins,
        blockers,
        nextWeekFocus,
      });
      setAiAdvice(advice);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate weekly review.');
    } finally {
      setReviewingAi(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedFlag(false);
    try {
      const goalSnapshot = `Ahead: ${paceCounts.ahead} · On track: ${paceCounts.on} · Off track: ${paceCounts.off}`;
      await onSaveCheckin(
        {
          weekStart,
          overallStatus,
          wins,
          blockers,
          nextWeekFocus,
          goalSnapshot,
          aiAdvice,
        },
        Boolean(existing)
      );
      setSavedFlag(true);
    } finally {
      setSaving(false);
    }
  };

  const history = useMemo(
    () => [...checkins].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [checkins]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Weekly Check-in
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Confirm whether you&apos;re ahead, on track, or off track on each 2027 goal.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg px-2 py-1.5 w-fit">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            aria-label="Previous week"
            className="p-1 text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular-nums px-2 whitespace-nowrap">
            {formatShortDate(weekStart)} – {formatShortDate(weekEnd)}
          </span>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            aria-label="Next week"
            className="p-1 text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Pace Summary Strip */}
      <div className="grid grid-cols-3 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl divide-x divide-[#E4E7EC] dark:divide-[#1E293B]">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Ahead</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{paceCounts.ahead}</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">On track</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{paceCounts.on}</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">Off track</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{paceCounts.off}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Per-Goal Pace Confirmation */}
          <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
            <div className="px-6 py-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
              <h2 className="font-display text-base font-semibold">Goal Pace Check</h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                Tap a status for each active goal — updates immediately across your dashboard.
              </p>
            </div>
            {activeGoals.length === 0 ? (
              <p className="p-6 text-sm text-[#64748B] dark:text-[#94A3B8]">
                No active goals yet. Add goals first to track weekly pace.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
                {activeGoals.map((goal) => {
                  const status: PaceStatus = goal.paceStatus ?? 'on_track';
                  const pct = computeGoalProgress(goal);
                  return (
                    <li
                      key={goal.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          {goal.title}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums mt-0.5">
                          <span className={PILLAR_META[goal.pillar].textClass}>
                            {getCategoryLabel(goal.pillar, goal.customCategory)}
                          </span>
                          {' · '}
                          {isGoalQuantified(goal)
                            ? `${pct}% (${goal.currentValue}/${goal.targetValue}${goal.unit ? ` ${goal.unit}` : ''})`
                            : goal.status === 'completed'
                            ? 'Completed'
                            : 'Qualitative goal'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {PACE_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => void onUpdateGoalPace(goal.id, opt)}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                              status === opt
                                ? PACE_STATUS_META[opt].activeClass
                                : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] text-[#475569] dark:text-[#94A3B8] hover:border-[#94A3B8]'
                            }`}
                          >
                            {PACE_STATUS_META[opt].label}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Weekly Reflection Form */}
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6 space-y-5"
          >
            <div>
              <span className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-2">
                Overall status for week of {formatReadableDate(weekStart)}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {PACE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setOverallStatus(opt)}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      overallStatus === opt
                        ? PACE_STATUS_META[opt].activeClass
                        : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] text-[#475569] dark:text-[#94A3B8]'
                    }`}
                  >
                    {PACE_STATUS_META[opt].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="wk-wins" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                What went well this week?
              </label>
              <textarea
                id="wk-wins"
                rows={2}
                maxLength={SCHEMA_LIMITS.weeklyTextMax}
                value={wins}
                onChange={(e) => setWins(e.target.value)}
                placeholder="Completed sessions, decisions made, momentum gained..."
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
              />
            </div>

            <div>
              <label htmlFor="wk-blockers" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                What slowed you down?
              </label>
              <textarea
                id="wk-blockers"
                rows={2}
                maxLength={SCHEMA_LIMITS.weeklyTextMax}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder="Energy dips, schedule conflicts, unclear next steps..."
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
              />
            </div>

            <div>
              <label htmlFor="wk-next" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Main focus for next week
              </label>
              <textarea
                id="wk-next"
                rows={2}
                maxLength={SCHEMA_LIMITS.weeklyTextMax}
                value={nextWeekFocus}
                onChange={(e) => setNextWeekFocus(e.target.value)}
                placeholder="One to three non-negotiables for the coming week..."
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
              />
            </div>

            {/* Optional AI Review */}
            <div className="pt-3 border-t border-[#E4E7EC] dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label htmlFor="wk-advice" className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                  Adjustment notes (AI-assisted &amp; editable)
                </label>
                <button
                  type="button"
                  onClick={() => void handleGetAiReview()}
                  disabled={reviewingAi}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {reviewingAi ? 'Analyzing...' : 'Get AI adjustment'}
                </button>
              </div>
              {aiError && (
                <p className="mb-2 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
                  {aiError}
                </p>
              )}
              <textarea
                id="wk-advice"
                rows={3}
                maxLength={SCHEMA_LIMITS.weeklyAdviceMax}
                value={aiAdvice}
                onChange={(e) => setAiAdvice(e.target.value)}
                placeholder="Click 'Get AI adjustment' for tailored advice, or write your own coaching note."
                className="w-full px-3.5 py-2 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg resize-y"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                {savedFlag && (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Weekly check-in saved
                  </>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {saving ? 'Saving...' : existing ? 'Update Check-in' : 'Save Check-in'}
              </button>
            </div>
          </form>
        </div>

        {/* History Sidebar */}
        <aside className="lg:col-span-4 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl">
          <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#1E293B]">
            <h2 className="font-display text-sm font-semibold">Check-in History ({history.length})</h2>
          </div>
          {history.length === 0 ? (
            <p className="p-6 text-xs text-[#64748B] dark:text-[#94A3B8] text-center">
              Save your first weekly review to build a pace log across 2027.
            </p>
          ) : (
            <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B] max-h-[540px] overflow-y-auto">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m, d] = item.weekStart.split('-').map(Number);
                      const [by, bm, bd] = getWeekStartIso(new Date()).split('-').map(Number);
                      const diffDays = Math.round(
                        (new Date(y, m - 1, d).getTime() - new Date(by, bm - 1, bd).getTime()) /
                          86_400_000
                      );
                      setWeekOffset(Math.round(diffDays / 7));
                    }}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                      item.weekStart === weekStart
                        ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/20'
                        : 'hover:bg-[#F7F8FA] dark:hover:bg-[#1E293B]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#475569] dark:text-[#94A3B8] tabular-nums">
                        Week of {formatShortDate(item.weekStart)}
                      </span>
                      <span className={`font-medium ${PACE_STATUS_META[item.overallStatus].textClass}`}>
                        {PACE_STATUS_META[item.overallStatus].label}
                      </span>
                    </div>
                    {item.goalSnapshot && (
                      <p className="mt-1 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                        {item.goalSnapshot}
                      </p>
                    )}
                    {item.nextWeekFocus && (
                      <p className="mt-1 text-xs text-[#334155] dark:text-[#CBD5E1] line-clamp-2">
                        {item.nextWeekFocus}
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
