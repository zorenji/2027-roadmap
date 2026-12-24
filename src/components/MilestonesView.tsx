import { useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import {
  FULL_MONTH_LABELS_2027,
  Goal,
  MONTH_KEYS_2027,
  MONTH_LABELS_2027,
  Milestone,
  PILLAR_META,
  PILLARS,
  Pillar,
  QUARTERS,
  Quarter,
  SCHEMA_LIMITS,
  formatTargetMonth,
  getCategoryLabel,
  getMonthEndDate,
  getMonthKeyFromDate,
  getQuarterFromDate,
} from '../types/life';
import { MilestoneInput } from '../lib/dataService';
import { generateMilestonesFromGoals } from '../lib/aiApi';
import { Modal } from './Modal';

interface MilestonesViewProps {
  milestones: Milestone[];
  goals?: Goal[];
  yearFocusWord?: string;
  yearIntention?: string;
  customCategories?: string[];
  onCreate: (input: MilestoneInput) => Promise<void>;
  onCreateBatch?: (items: MilestoneInput[]) => Promise<void>;
  onUpdate: (milestoneId: string, input: Partial<MilestoneInput>) => Promise<void>;
  onToggleComplete: (milestone: Milestone) => Promise<void>;
  onDelete: (milestoneId: string) => Promise<void>;
}

const EMPTY_MILESTONE: MilestoneInput = {
  title: '',
  date: '2027-03-31',
  quarter: 'Q1',
  pillar: 'career',
  completed: false,
  note: '',
};

const CUSTOM_NEW_VALUE = '__custom_new__';

export function MilestonesView({
  milestones,
  goals = [],
  yearFocusWord,
  yearIntention,
  customCategories = [],
  onCreate,
  onCreateBatch,
  onUpdate,
  onToggleComplete,
  onDelete,
}: MilestonesViewProps) {
  const [quarterFilter, setQuarterFilter] = useState<Quarter | 'all'>('all');
  const [monthFilter, setMonthFilter] = useState<number | null>(null);
  const [pillarFilter, setPillarFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [form, setForm] = useState<MilestoneInput>(EMPTY_MILESTONE);
  const [pillarSelect, setPillarSelect] = useState<string>('career');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGeneratingGoalId, setAiGeneratingGoalId] = useState<string | null>(null);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDrafts, setAiDrafts] = useState<Array<MilestoneInput & { tempId: string; goalKey: string }>>([]);

  const availableCustomCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customCategories) {
      const trimmed = c.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
    for (const ms of milestones) {
      if (ms.pillar === 'custom' && ms.customCategory?.trim()) {
        const trimmed = ms.customCategory.trim();
        if (!map.has(trimmed.toLowerCase())) map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values());
  }, [customCategories, milestones]);

  const monthCounts = useMemo(() => {
    const counts = Array(12).fill(0) as number[];
    for (const ms of milestones) {
      if (!ms.date.startsWith('2027-')) continue;
      const monthIdx = Number(ms.date.split('-')[1]) - 1;
      if (monthIdx >= 0 && monthIdx < 12) counts[monthIdx] += 1;
    }
    return counts;
  }, [milestones]);

  const filtered = useMemo(() => {
    return milestones
      .filter((m) => (quarterFilter === 'all' ? true : m.quarter === quarterFilter))
      .filter((m) => {
        if (pillarFilter === 'all') return true;
        if (pillarFilter.startsWith('custom:')) {
          const name = pillarFilter.slice('custom:'.length).toLowerCase();
          return m.pillar === 'custom' && (m.customCategory ?? '').trim().toLowerCase() === name;
        }
        return m.pillar === pillarFilter;
      })
      .filter((m) => {
        if (monthFilter === null) return true;
        const mIdx = Number(m.date.split('-')[1]) - 1;
        return mIdx === monthFilter;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [milestones, quarterFilter, pillarFilter, monthFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_MILESTONE);
    setPillarSelect(EMPTY_MILESTONE.pillar);
    setCustomCategoryInput('');
    setModalOpen(true);
  };

  const openEdit = (ms: Milestone) => {
    setEditing(ms);
    const customLabel = (ms.customCategory ?? '').trim();
    const matchesSaved =
      ms.pillar === 'custom' &&
      availableCustomCategories.some((c) => c.toLowerCase() === customLabel.toLowerCase());
    setForm({
      title: ms.title,
      date: ms.date,
      quarter: ms.quarter,
      pillar: ms.pillar,
      customCategory: ms.customCategory,
      completed: ms.completed,
      note: ms.note,
    });
    setPillarSelect(
      ms.pillar === 'custom' ? (matchesSaved ? `custom:${customLabel}` : CUSTOM_NEW_VALUE) : ms.pillar
    );
    setCustomCategoryInput(ms.pillar === 'custom' ? customLabel : '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    let pillar: Pillar = 'career';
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
    setSaving(true);
    try {
      const derivedQuarter = getQuarterFromDate(form.date);
      const payload: MilestoneInput = { ...form, pillar, customCategory, quarter: derivedQuarter };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const sourceGoalsForAi = useMemo(() => {
    const active = goals.filter((g) => g.status !== 'paused');
    return active.length > 0 ? active : goals;
  }, [goals]);

  const runGenerateFromGoals = async (singleGoal?: Goal) => {
    const targets = singleGoal ? [singleGoal] : sourceGoalsForAi;
    if (targets.length === 0) {
      setAiError('Add at least one goal first to generate milestones.');
      return;
    }
    if (singleGoal) {
      setAiGeneratingGoalId(singleGoal.id);
    } else {
      setAiGenerating(true);
    }
    setAiError(null);
    try {
      const generated = await generateMilestonesFromGoals({
        yearFocusWord,
        yearIntention,
        goals: targets.map((g) => ({
          key: g.id,
          title: g.title,
          pillar: g.pillar,
          customCategory: g.customCategory,
          targetValue: g.targetValue > 0 ? g.targetValue : null,
          unit: g.unit,
          quarter: g.quarter,
          targetDate: g.targetDate,
        })),
      });
      const mapped = generated.map((item, idx) => {
        const pillar = (item.pillar === 'custom' || PILLARS.includes(item.pillar as Pillar)
          ? item.pillar
          : 'custom') as Pillar;
        return {
          tempId: `gen_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          goalKey: item.goalKey,
          title: item.title,
          date: item.date,
          quarter: getQuarterFromDate(item.date),
          pillar,
          ...(pillar === 'custom' && item.customCategory ? { customCategory: item.customCategory } : {}),
          completed: false,
          note: item.note,
        };
      });
      if (singleGoal) {
        setAiDrafts((prev) => [...prev.filter((d) => d.goalKey !== singleGoal.id), ...mapped]);
      } else {
        setAiDrafts(mapped);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate milestones right now.');
    } finally {
      setAiGenerating(false);
      setAiGeneratingGoalId(null);
    }
  };

  const openAiModal = () => {
    setAiModalOpen(true);
    setAiDrafts([]);
    setAiError(null);
    void runGenerateFromGoals();
  };

  const handleSaveAiDrafts = async () => {
    const cleaned: MilestoneInput[] = aiDrafts
      .filter((d) => d.title.trim().length > 0)
      .map(({ tempId: _tempId, goalKey: _goalKey, ...rest }) => ({
        ...rest,
        quarter: getQuarterFromDate(rest.date),
      }));
    if (cleaned.length === 0) {
      setAiModalOpen(false);
      return;
    }
    setAiSaving(true);
    try {
      if (onCreateBatch) {
        await onCreateBatch(cleaned);
      } else {
        for (const item of cleaned) {
          await onCreate(item);
        }
      }
      setAiModalOpen(false);
    } finally {
      setAiSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            2027 Timeline &amp; Milestones
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Map trips, launches, reviews, and AI-drafted checkpoints across the year.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {goals.length > 0 && (
            <button
              type="button"
              onClick={openAiModal}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              Generate from Goals
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Milestone
          </button>
        </div>
      </div>

      {/* 12-Month 2027 Scrubber */}
      <section className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">2027 Month Map</span>
          {monthFilter !== null && (
            <button
              type="button"
              onClick={() => setMonthFilter(null)}
              className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Show all months
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {MONTH_LABELS_2027.map((label, idx) => {
            const count = monthCounts[idx];
            const active = monthFilter === idx;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setMonthFilter(active ? null : idx);
                  setQuarterFilter('all');
                }}
                className={`px-2 py-2.5 rounded-lg border text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] dark:bg-[#F1F5F9] border-[#0F172A] dark:border-[#F1F5F9] text-white dark:text-[#0F172A]'
                    : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] text-[#334155] dark:text-[#CBD5E1] hover:border-[#94A3B8]'
                }`}
              >
                <div className="text-xs font-medium">{label}</div>
                <div className={`font-mono text-[11px] tabular-nums mt-0.5 ${active ? 'opacity-80' : 'text-[#64748B] dark:text-[#94A3B8]'}`}>
                  {count}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setQuarterFilter('all');
              setMonthFilter(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              quarterFilter === 'all' && monthFilter === null
                ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            All Quarters
          </button>
          {QUARTERS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuarterFilter(q);
                setMonthFilter(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                quarterFilter === q
                  ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {q}
            </button>
          ))}
        </div>

        <select
          value={pillarFilter}
          onChange={(e) => setPillarFilter(e.target.value)}
          aria-label="Filter milestones by focus area"
          className="pl-3 pr-9 py-2 text-xs font-medium bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
        >
          <option value="all">All areas</option>
          {PILLARS.map((p) => (
            <option key={p} value={p}>
              {PILLAR_META[p].label}
            </option>
          ))}
          {availableCustomCategories.map((c) => (
            <option key={`custom:${c}`} value={`custom:${c}`}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Milestone List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">No milestones scheduled</p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {milestones.length === 0
              ? 'Anchor your 2027 calendar with key trips, launches, and checkpoints.'
              : 'No milestones match the selected month, quarter, or pillar.'}
          </p>
          {milestones.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Milestone
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
          {filtered.map((ms) => {
            const meta = PILLAR_META[ms.pillar];
            return (
              <div key={ms.id} className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => void onToggleComplete(ms)}
                    aria-label={`Mark ${ms.title} as ${ms.completed ? 'incomplete' : 'complete'}`}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      ms.completed
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] dark:bg-[#3B82F6] dark:border-[#3B82F6] text-white'
                        : 'border-[#CBD5E1] dark:border-[#475569] bg-white dark:bg-transparent'
                    }`}
                  >
                    {ms.completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono tabular-nums">{formatTargetMonth(ms.date, 'long')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ms.quarter}</span>
                      <span aria-hidden="true">·</span>
                      <span className={meta.textClass}>{getCategoryLabel(ms.pillar, ms.customCategory)}</span>
                    </div>
                    <h2
                      className={`mt-1 text-base font-semibold ${
                        ms.completed
                          ? 'line-through text-[#64748B] dark:text-[#64748B]'
                          : 'text-[#0F172A] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {ms.title}
                    </h2>
                    {ms.note && (
                      <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] max-w-[65ch]">
                        {ms.note}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                  {ms.completed && (
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 mr-2 whitespace-nowrap">
                      Done
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(ms)}
                    aria-label={`Edit ${ms.title}`}
                    className="p-2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === ms.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        void onDelete(ms.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#DC2626] rounded-md cursor-pointer"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ms.id)}
                      aria-label={`Delete ${ms.title}`}
                      className="p-2 text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-md hover:bg-[#FEE2E2]/50 dark:hover:bg-[#7F1D1D]/20 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Milestone Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Milestone' : 'Add 2027 Milestone'}
        description="Quarter is assigned automatically from the selected target month."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="ms-title" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Milestone title
            </label>
            <input
              id="ms-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.milestoneTitleMax}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Kyoto autumn trip, Half marathon, Q2 review"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ms-month" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Target month
              </label>
              <select
                id="ms-month"
                value={getMonthKeyFromDate(form.date)}
                onChange={(e) => {
                  const nextDate = getMonthEndDate(e.target.value);
                  setForm({
                    ...form,
                    date: nextDate,
                    quarter: getQuarterFromDate(nextDate),
                  });
                }}
                className="w-full pl-3.5 pr-9 py-2.5 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                {MONTH_KEYS_2027.map((mk, mIdx) => (
                  <option key={mk} value={mk}>
                    {FULL_MONTH_LABELS_2027[mIdx]} 2027
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ms-pillar" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Focus area
              </label>
              <select
                id="ms-pillar"
                value={pillarSelect}
                onChange={(e) => setPillarSelect(e.target.value)}
                className="w-full pl-3.5 pr-9 py-2.5 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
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
          </div>

          {pillarSelect === CUSTOM_NEW_VALUE && (
            <div>
              <label htmlFor="ms-custom-cat" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Custom focus area name
              </label>
              <input
                id="ms-custom-cat"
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
            <label htmlFor="ms-note" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Details / preparation notes
            </label>
            <textarea
              id="ms-note"
              rows={3}
              maxLength={SCHEMA_LIMITS.milestoneNoteMax}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Location, booking details, or prep checklist..."
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] resize-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={form.completed}
              onChange={(e) => setForm({ ...form, completed: e.target.checked })}
              className="rounded border-[#CBD5E1]"
            />
            Completed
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Milestone'}
            </button>
          </div>
        </form>
      </Modal>

      {/* AI Milestone Review Modal */}
      <Modal
        open={aiModalOpen}
        onClose={() => {
          if (!aiSaving) setAiModalOpen(false);
        }}
        title="AI-Generated Milestones"
        description="Edit, remove, or add checkpoints before saving them to your 2027 timeline."
      >
        <div className="space-y-4">
          {aiError && (
            <div
              className="bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#991B1B] rounded-lg px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
              role="alert"
            >
              {aiError}
            </div>
          )}

          {aiGenerating ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-center">
              <Loader2 className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA] animate-spin" />
              <p className="text-sm text-[#334155] dark:text-[#CBD5E1]">
                Drafting individual milestones for each of your {sourceGoalsForAi.length} {sourceGoalsForAi.length === 1 ? 'goal' : 'goals'}...
              </p>
            </div>
          ) : (
            <div className="space-y-5 max-h-[58vh] overflow-y-auto pr-1">
              {sourceGoalsForAi.map((goal) => {
                const goalDrafts = aiDrafts
                  .map((draft, idx) => ({ draft, idx }))
                  .filter((item) => item.draft.goalKey === goal.id);
                const isRegeneratingThis = aiGeneratingGoalId === goal.id;
                return (
                  <div
                    key={goal.id}
                    className="pt-4 first:pt-0 first:border-t-0 border-t border-[#E4E7EC] dark:border-[#1E293B] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`text-[11px] font-medium ${PILLAR_META[goal.pillar].textClass}`}>
                          {getCategoryLabel(goal.pillar, goal.customCategory)}
                          <span className="ml-1.5 font-mono font-normal text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            · {goalDrafts.length} {goalDrafts.length === 1 ? 'checkpoint' : 'checkpoints'}
                          </span>
                        </p>
                        <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          {goal.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => void runGenerateFromGoals(goal)}
                          disabled={aiGenerating || aiGeneratingGoalId !== null || aiSaving}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] disabled:opacity-50 cursor-pointer"
                        >
                          {isRegeneratingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Wand2 className="w-3 h-3" />
                          )}
                          {isRegeneratingThis ? 'Drafting...' : 'Regenerate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAiDrafts((prev) => [
                              ...prev,
                              {
                                tempId: `manual_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                                goalKey: goal.id,
                                title: '',
                                date: '2027-06-30',
                                quarter: 'Q2',
                                pillar: goal.pillar,
                                ...(goal.pillar === 'custom' && goal.customCategory
                                  ? { customCategory: goal.customCategory }
                                  : {}),
                                completed: false,
                                note: '',
                              },
                            ]);
                          }}
                          disabled={aiSaving || isRegeneratingThis}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add
                        </button>
                      </div>
                    </div>

                    {isRegeneratingThis ? (
                      <div className="py-4 flex items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] border border-dashed border-[#CBD5E1] dark:border-[#334155] rounded-lg">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] dark:text-[#60A5FA]" />
                        Updating checkpoints...
                      </div>
                    ) : goalDrafts.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No draft checkpoints for this goal.
                      </p>
                    ) : (
                      goalDrafts.map(({ draft, idx }) => (
                        <div
                          key={draft.tempId}
                          className="p-3 rounded-lg border border-[#E4E7EC] dark:border-[#1E293B] bg-[#F7F8FA] dark:bg-[#0B0F17] space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              maxLength={SCHEMA_LIMITS.milestoneTitleMax}
                              value={draft.title}
                              onChange={(e) => {
                                const next = [...aiDrafts];
                                next[idx] = { ...next[idx], title: e.target.value };
                                setAiDrafts(next);
                              }}
                              placeholder="Milestone title"
                              className="flex-1 min-w-0 px-3 py-2 text-sm font-medium bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                value={getMonthKeyFromDate(draft.date)}
                                onChange={(e) => {
                                  const next = [...aiDrafts];
                                  next[idx] = { ...next[idx], date: getMonthEndDate(e.target.value) };
                                  setAiDrafts(next);
                                }}
                                aria-label="Target month"
                                className="flex-1 sm:flex-none sm:w-44 pl-3 pr-9 py-2 text-sm bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg transition-colors"
                              >
                                {MONTH_KEYS_2027.map((mk, mIdx) => (
                                  <option key={mk} value={mk}>
                                    {FULL_MONTH_LABELS_2027[mIdx]} 2027
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setAiDrafts(aiDrafts.filter((_, i) => i !== idx))}
                                aria-label={`Remove ${draft.title || 'milestone'}`}
                                className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            maxLength={SCHEMA_LIMITS.milestoneNoteMax}
                            value={draft.note}
                            onChange={(e) => {
                              const next = [...aiDrafts];
                              next[idx] = { ...next[idx], note: e.target.value };
                              setAiDrafts(next);
                            }}
                            placeholder="Short note (optional)"
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md resize-y leading-relaxed"
                          />
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E7EC] dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => void runGenerateFromGoals()}
              disabled={aiGenerating || aiGeneratingGoalId !== null || aiSaving}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Regenerate All
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                disabled={aiSaving}
                className="px-3.5 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAiDrafts()}
                disabled={
                  aiGenerating ||
                  aiGeneratingGoalId !== null ||
                  aiSaving ||
                  aiDrafts.filter((d) => d.title.trim()).length === 0
                }
                className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {aiSaving
                  ? 'Saving...'
                  : `Save ${aiDrafts.filter((d) => d.title.trim()).length} Milestones`}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
