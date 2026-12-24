import { useState } from 'react';
import { Check, Pencil, Wand2 } from 'lucide-react';
import {
  Goal,
  Milestone,
  QUARTERS,
  Quarter,
  QuarterlyPlan,
  SCHEMA_LIMITS,
  formatTargetMonth,
  getCategoryLabel,
} from '../types/life';
import { Modal } from './Modal';

interface RoadmapViewProps {
  quarterlyPlans: QuarterlyPlan[];
  goals: Goal[];
  milestones: Milestone[];
  generating: boolean;
  generationError: string | null;
  onGenerateRoadmap: () => Promise<void>;
  onSaveQuarter: (
    quarter: Quarter,
    input: { theme: string; philosophy: string; focusSummary: string },
    isExisting: boolean
  ) => Promise<void>;
  onMoveMilestoneQuarter: (milestone: Milestone, nextQuarter: Quarter) => Promise<void>;
  onToggleMilestone: (milestone: Milestone) => Promise<void>;
}

const QUARTER_DATE_RANGES: Record<Quarter, string> = {
  Q1: 'Jan – Mar 2027',
  Q2: 'Apr – Jun 2027',
  Q3: 'Jul – Sep 2027',
  Q4: 'Oct – Dec 2027',
};

export function RoadmapView({
  quarterlyPlans,
  goals,
  milestones,
  generating,
  generationError,
  onGenerateRoadmap,
  onSaveQuarter,
  onMoveMilestoneQuarter,
  onToggleMilestone,
}: RoadmapViewProps) {
  const [editingQuarter, setEditingQuarter] = useState<Quarter | null>(null);
  const [draftTheme, setDraftTheme] = useState('');
  const [draftPhilosophy, setDraftPhilosophy] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const openEdit = (q: Quarter) => {
    const plan = quarterlyPlans.find((p) => p.quarter === q);
    setEditingQuarter(q);
    setDraftTheme(plan?.theme ?? `${q} Focus`);
    setDraftPhilosophy(plan?.philosophy ?? '');
    setDraftSummary(plan?.focusSummary ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuarter) return;
    setSaving(true);
    try {
      const exists = quarterlyPlans.some((p) => p.quarter === editingQuarter);
      await onSaveQuarter(
        editingQuarter,
        { theme: draftTheme, philosophy: draftPhilosophy, focusSummary: draftSummary },
        exists
      );
      setEditingQuarter(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Quarterly Roadmap
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Set a theme and personal philosophy for each quarter, and balance milestones across 2027.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onGenerateRoadmap()}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          {generating ? 'Generating Plan...' : quarterlyPlans.length > 0 ? 'Regenerate with AI' : 'Generate AI Roadmap'}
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

      {quarterlyPlans.length === 0 && !generating && (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Your quarterly themes aren&apos;t set yet
            </h2>
            <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
              Generate an AI-crafted 2027 roadmap based on your {goals.length} goals and {milestones.length} milestones, or click Edit on any quarter below to write your own.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {QUARTERS.map((q) => {
          const plan = quarterlyPlans.find((p) => p.quarter === q);
          const qMilestones = milestones
            .filter((m) => m.quarter === q)
            .sort((a, b) => a.date.localeCompare(b.date));
          const qGoals = goals.filter((g) => g.quarter === q);

          return (
            <section
              key={q}
              className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl flex flex-col"
            >
              <div className="p-6 border-b border-[#E4E7EC] dark:border-[#1E293B]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {q} 2027 · {QUARTER_DATE_RANGES[q]}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {plan?.theme || `Shape ${q}`}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>

                {plan?.philosophy ? (
                  <p className="mt-3 text-sm italic text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                    &ldquo;{plan.philosophy}&rdquo;
                  </p>
                ) : (
                  <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No personal philosophy set for {q} yet.
                  </p>
                )}

                {plan?.focusSummary && (
                  <p className="mt-3 text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {plan.focusSummary}
                  </p>
                )}
              </div>

              <div className="p-6 flex-1 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Milestones ({qMilestones.length})
                  </span>
                  <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {qGoals.length} quarterly {qGoals.length === 1 ? 'goal' : 'goals'}
                  </span>
                </div>

                {qMilestones.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-2">
                    No milestones assigned to {q}. Move one from another quarter or add a milestone in Timeline.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
                    {qMilestones.map((ms) => (
                      <li key={ms.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => void onToggleMilestone(ms)}
                            aria-label={`Mark ${ms.title} ${ms.completed ? 'incomplete' : 'complete'}`}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                              ms.completed
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                : 'border-[#CBD5E1] dark:border-[#475569]'
                            }`}
                          >
                            {ms.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-sm truncate ${
                                ms.completed
                                  ? 'line-through text-[#64748B]'
                                  : 'font-medium text-[#0F172A] dark:text-[#F1F5F9]'
                              }`}
                            >
                              {ms.title}
                            </p>
                            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                              {getCategoryLabel(ms.pillar, ms.customCategory)} · {formatTargetMonth(ms.date, 'short')}
                            </p>
                          </div>
                        </div>

                        <select
                          value={ms.quarter}
                          onChange={(e) =>
                            void onMoveMilestoneQuarter(ms, e.target.value as Quarter)
                          }
                          aria-label={`Move ${ms.title} to quarter`}
                          className="pl-3 pr-9 py-1.5 min-w-[4.75rem] text-xs font-mono font-medium bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#E2E8F0] transition-colors shrink-0"
                        >
                          {QUARTERS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Edit Quarter Modal */}
      <Modal
        open={editingQuarter !== null}
        onClose={() => setEditingQuarter(null)}
        title={`Edit ${editingQuarter ?? ''} 2027 Plan`}
        description="Customize your theme, guiding philosophy, and quarterly focus."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label htmlFor="q-theme" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Quarter theme
            </label>
            <input
              id="q-theme"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.planThemeMax}
              value={draftTheme}
              onChange={(e) => setDraftTheme(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="q-phil" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Personal philosophy
            </label>
            <textarea
              id="q-phil"
              rows={3}
              maxLength={SCHEMA_LIMITS.planPhilosophyMax}
              value={draftPhilosophy}
              onChange={(e) => setDraftPhilosophy(e.target.value)}
              placeholder="How do you want to show up and make decisions this quarter?"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
            />
          </div>
          <div>
            <label htmlFor="q-summary" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              How milestones connect to EOY goals
            </label>
            <textarea
              id="q-summary"
              rows={3}
              maxLength={SCHEMA_LIMITS.planFocusSummaryMax}
              value={draftSummary}
              onChange={(e) => setDraftSummary(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingQuarter(null)}
              className="px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Quarter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
