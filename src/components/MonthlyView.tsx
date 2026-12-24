import { useMemo, useState } from 'react';
import { Pencil, Plus, Wand2, X } from 'lucide-react';
import {
  FULL_MONTH_LABELS_2027,
  MONTH_KEYS_2027,
  MONTH_LABELS_2027,
  Milestone,
  MonthlyPlan,
  PILLAR_META,
  QUARTERS,
  Quarter,
  QuarterlyPlan,
  SCHEMA_LIMITS,
  formatShortDate,
  getQuarterFromMonthKey,
} from '../types/life';
import { Modal } from './Modal';

interface MonthlyViewProps {
  monthlyPlans: MonthlyPlan[];
  quarterlyPlans: QuarterlyPlan[];
  milestones: Milestone[];
  generating: boolean;
  generationError: string | null;
  onGenerateRoadmap: () => Promise<void>;
  onSaveMonth: (
    monthKey: string,
    quarter: Quarter,
    input: { theme: string; focusNote: string; actionSteps: string[] },
    isExisting: boolean
  ) => Promise<void>;
}

export function MonthlyView({
  monthlyPlans,
  quarterlyPlans,
  milestones,
  generating,
  generationError,
  onGenerateRoadmap,
  onSaveMonth,
}: MonthlyViewProps) {
  const [quarterFilter, setQuarterFilter] = useState<Quarter | 'all'>('all');
  const [editingMonthKey, setEditingMonthKey] = useState<string | null>(null);
  const [draftTheme, setDraftTheme] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftSteps, setDraftSteps] = useState<string[]>([]);
  const [newStep, setNewStep] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleMonthIndices = useMemo(() => {
    return MONTH_KEYS_2027.map((key, idx) => ({
      key,
      idx,
      quarter: getQuarterFromMonthKey(key),
    })).filter((item) => (quarterFilter === 'all' ? true : item.quarter === quarterFilter));
  }, [quarterFilter]);

  const openEdit = (monthKey: string) => {
    const plan = monthlyPlans.find((m) => m.monthKey === monthKey);
    const idx = MONTH_KEYS_2027.indexOf(monthKey);
    setEditingMonthKey(monthKey);
    setDraftTheme(plan?.theme ?? `${FULL_MONTH_LABELS_2027[idx] ?? monthKey} Focus`);
    setDraftNote(plan?.focusNote ?? '');
    setDraftSteps(plan?.actionSteps ?? []);
    setNewStep('');
  };

  const addDraftStep = () => {
    const trimmed = newStep.trim().slice(0, SCHEMA_LIMITS.monthActionStepLenMax);
    if (!trimmed || draftSteps.length >= SCHEMA_LIMITS.monthActionStepsMax) return;
    setDraftSteps([...draftSteps, trimmed]);
    setNewStep('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonthKey) return;
    setSaving(true);
    try {
      const exists = monthlyPlans.some((m) => m.monthKey === editingMonthKey);
      await onSaveMonth(
        editingMonthKey,
        getQuarterFromMonthKey(editingMonthKey),
        { theme: draftTheme, focusNote: draftNote, actionSteps: draftSteps },
        exists
      );
      setEditingMonthKey(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            2027 Monthly Overview
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Quarterly milestones broken down into practical, editable steps for each month.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onGenerateRoadmap()}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          {generating ? 'Generating...' : monthlyPlans.length > 0 ? 'Regenerate Monthly Plan' : 'Generate Monthly Plan'}
        </button>
      </div>

      {generationError && (
        <div
          className="bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#991B1B] rounded-xl px-5 py-3.5 text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
          role="alert"
        >
          {generationError}
        </div>
      )}

      {/* Quarter Filter */}
      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setQuarterFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            quarterFilter === 'all'
              ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
              : 'text-[#475569] dark:text-[#94A3B8]'
          }`}
        >
          All 12 Months
        </button>
        {QUARTERS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setQuarterFilter(q)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              quarterFilter === q
                ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                : 'text-[#475569] dark:text-[#94A3B8]'
            }`}
          >
            {q}
          </button>
        ))}
      </div>

      {/* Month Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {visibleMonthIndices.map(({ key, idx, quarter }) => {
          const plan = monthlyPlans.find((m) => m.monthKey === key);
          const qPlan = quarterlyPlans.find((q) => q.quarter === quarter);
          const monthMilestones = milestones.filter((ms) => ms.date.startsWith(key));

          return (
            <section
              key={key}
              className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {MONTH_LABELS_2027[idx]} 2027 · {quarter}
                      {qPlan ? ` · ${qPlan.theme}` : ''}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {plan?.theme || FULL_MONTH_LABELS_2027[idx]}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(key)}
                    aria-label={`Edit ${FULL_MONTH_LABELS_2027[idx]}`}
                    className="p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                {plan?.focusNote && (
                  <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {plan.focusNote}
                  </p>
                )}

                {plan && plan.actionSteps.length > 0 && (
                  <ul className="mt-4 pt-3 border-t border-[#E4E7EC] dark:border-[#1E293B] space-y-2">
                    {plan.actionSteps.map((step, i) => (
                      <li key={i} className="text-xs text-[#334155] dark:text-[#CBD5E1] flex gap-2 leading-relaxed">
                        <span className="font-mono text-[#64748B] shrink-0">{i + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Linked Milestones falling in this month */}
              <div className="pt-3 border-t border-[#E4E7EC] dark:border-[#1E293B]">
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                  Milestones ({monthMilestones.length})
                </p>
                {monthMilestones.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#64748B]">None scheduled this month.</p>
                ) : (
                  <ul className="space-y-1">
                    {monthMilestones.map((ms) => (
                      <li key={ms.id} className="text-xs flex items-center justify-between gap-2">
                        <span className={`truncate ${ms.completed ? 'line-through text-[#64748B]' : 'text-[#0F172A] dark:text-[#F1F5F9]'}`}>
                          {ms.title}
                        </span>
                        <span className={`font-mono text-[11px] shrink-0 ${PILLAR_META[ms.pillar].textClass}`}>
                          {formatShortDate(ms.date)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Edit Month Modal */}
      <Modal
        open={editingMonthKey !== null}
        onClose={() => setEditingMonthKey(null)}
        title={
          editingMonthKey
            ? `Edit ${FULL_MONTH_LABELS_2027[MONTH_KEYS_2027.indexOf(editingMonthKey)] ?? editingMonthKey} 2027`
            : 'Edit Month'
        }
        description="Adjust monthly theme, focus note, and up to 8 action steps."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label htmlFor="m-theme" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Monthly theme
            </label>
            <input
              id="m-theme"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.planThemeMax}
              value={draftTheme}
              onChange={(e) => setDraftTheme(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="m-note" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Focus note
            </label>
            <textarea
              id="m-note"
              rows={3}
              maxLength={SCHEMA_LIMITS.monthFocusNoteMax}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="m-step" className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                Monthly action steps
              </label>
              <span className="font-mono text-[#64748B] tabular-nums">
                {draftSteps.length} / {SCHEMA_LIMITS.monthActionStepsMax}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="m-step"
                type="text"
                maxLength={SCHEMA_LIMITS.monthActionStepLenMax}
                value={newStep}
                disabled={draftSteps.length >= SCHEMA_LIMITS.monthActionStepsMax}
                onChange={(e) => setNewStep(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraftStep();
                  }
                }}
                placeholder="Add concrete monthly step..."
                className="flex-1 px-3 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
              />
              <button
                type="button"
                onClick={addDraftStep}
                disabled={!newStep.trim() || draftSteps.length >= SCHEMA_LIMITS.monthActionStepsMax}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            {draftSteps.length > 0 && (
              <ul className="mt-3 divide-y divide-[#E4E7EC] dark:divide-[#1E293B] border-y border-[#E4E7EC] dark:border-[#1E293B]">
                {draftSteps.map((s, idx) => (
                  <li key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#334155] dark:text-[#CBD5E1]">{s}</span>
                    <button
                      type="button"
                      onClick={() => setDraftSteps(draftSteps.filter((_, i) => i !== idx))}
                      className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      aria-label="Remove step"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingMonthKey(null)}
              className="px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Month'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
