import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  GOAL_QUARTERS,
  Goal,
  GoalQuarter,
  GoalStatus,
  PACE_STATUS_META,
  PILLAR_META,
  PILLARS,
  PaceStatus,
  Pillar,
  SCHEMA_LIMITS,
  computeGoalProgress,
  formatReadableDate,
  getCategoryLabel,
  isGoalQuantified,
} from '../types/life';
import { GoalInput } from '../lib/dataService';
import { Modal } from './Modal';

interface GoalsViewProps {
  goals: Goal[];
  customCategories?: string[];
  onCreate: (input: GoalInput) => Promise<void>;
  onUpdate: (goalId: string, input: Partial<GoalInput>) => Promise<void>;
  onUpdateProgress: (goal: Goal, nextValue: number) => Promise<void>;
  onToggleStatus: (goal: Goal) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
}

const CUSTOM_NEW_VALUE = '__custom_new__';

interface GoalFormState {
  title: string;
  pillarSelect: string;
  customCategoryInput: string;
  quarter: GoalQuarter;
  status: GoalStatus;
  paceStatus: PaceStatus;
  currentInput: string;
  targetInput: string;
  unit: string;
  targetDate: string;
  notes: string;
}

const EMPTY_FORM: GoalFormState = {
  title: '',
  pillarSelect: 'career',
  customCategoryInput: '',
  quarter: 'Annual',
  status: 'active',
  paceStatus: 'on_track',
  currentInput: '',
  targetInput: '',
  unit: '',
  targetDate: '2027-12-31',
  notes: '',
};

export function GoalsView({
  goals,
  customCategories = [],
  onCreate,
  onUpdate,
  onUpdateProgress,
  onToggleStatus,
  onDelete,
}: GoalsViewProps) {
  const [pillarFilter, setPillarFilter] = useState<string>('all');
  const [quarterFilter, setQuarterFilter] = useState<GoalQuarter | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<GoalStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [form, setForm] = useState<GoalFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const availableCustomCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customCategories) {
      const trimmed = c.trim();
      if (trimmed) map.set(trimmed.toLowerCase(), trimmed);
    }
    for (const g of goals) {
      if (g.pillar === 'custom' && g.customCategory?.trim()) {
        const trimmed = g.customCategory.trim();
        if (!map.has(trimmed.toLowerCase())) map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values());
  }, [customCategories, goals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return goals
      .filter((g) => {
        if (pillarFilter === 'all') return true;
        if (pillarFilter.startsWith('custom:')) {
          const name = pillarFilter.slice('custom:'.length).toLowerCase();
          return g.pillar === 'custom' && (g.customCategory ?? '').trim().toLowerCase() === name;
        }
        return g.pillar === pillarFilter;
      })
      .filter((g) => (quarterFilter === 'all' ? true : g.quarter === quarterFilter))
      .filter((g) => (statusFilter === 'all' ? true : g.status === statusFilter))
      .filter((g) =>
        q
          ? g.title.toLowerCase().includes(q) ||
            g.notes.toLowerCase().includes(q) ||
            g.unit.toLowerCase().includes(q) ||
            (g.customCategory ?? '').toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => {
        if (a.status !== b.status) {
          if (a.status === 'active') return -1;
          if (b.status === 'active') return 1;
        }
        return a.targetDate.localeCompare(b.targetDate);
      });
  }, [goals, pillarFilter, quarterFilter, statusFilter, search]);

  const openCreate = () => {
    setEditingGoal(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingGoal(goal);
    const quantified = isGoalQuantified(goal);
    const customLabel = (goal.customCategory ?? '').trim();
    const matchesSavedCustom =
      goal.pillar === 'custom' &&
      availableCustomCategories.some((c) => c.toLowerCase() === customLabel.toLowerCase());

    setForm({
      title: goal.title,
      pillarSelect:
        goal.pillar === 'custom'
          ? matchesSavedCustom
            ? `custom:${customLabel}`
            : CUSTOM_NEW_VALUE
          : goal.pillar,
      customCategoryInput: goal.pillar === 'custom' ? customLabel : '',
      quarter: goal.quarter,
      status: goal.status,
      paceStatus: goal.paceStatus ?? 'on_track',
      currentInput: quantified ? String(goal.currentValue) : '',
      targetInput: quantified ? String(goal.targetValue) : '',
      unit: goal.unit,
      targetDate: goal.targetDate,
      notes: goal.notes,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    let pillar: Pillar = 'career';
    let customCategory: string | undefined;
    if (form.pillarSelect === CUSTOM_NEW_VALUE) {
      pillar = 'custom';
      customCategory = form.customCategoryInput.trim().slice(0, SCHEMA_LIMITS.customCategoryLenMax) || 'Custom';
    } else if (form.pillarSelect.startsWith('custom:')) {
      pillar = 'custom';
      customCategory = form.pillarSelect.slice('custom:'.length);
    } else {
      pillar = form.pillarSelect as Pillar;
    }

    const targetTrimmed = form.targetInput.trim();
    const parsedTarget = targetTrimmed === '' ? null : Number(targetTrimmed);
    const hasTarget = parsedTarget !== null && !Number.isNaN(parsedTarget) && parsedTarget > 0;
    const currentTrimmed = form.currentInput.trim();
    const parsedCurrent = currentTrimmed === '' ? 0 : Math.max(0, Number(currentTrimmed) || 0);

    const payload: GoalInput = {
      title: form.title,
      pillar,
      customCategory,
      quarter: form.quarter,
      status: form.status,
      paceStatus: form.paceStatus,
      isQuantified: hasTarget,
      currentValue: hasTarget ? parsedCurrent : 0,
      targetValue: hasTarget ? parsedTarget : null,
      unit: form.unit.trim(),
      targetDate: form.targetDate,
      notes: form.notes,
    };

    setSaving(true);
    try {
      if (editingGoal) {
        await onUpdate(editingGoal.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const getStepAmount = (goal: Goal): number => {
    if (goal.targetValue >= 5000) return 500;
    if (goal.targetValue >= 500) return 25;
    if (goal.targetValue >= 100) return 10;
    if (goal.targetValue >= 30) return 5;
    return 1;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            2027 Goals &amp; OKRs
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Track measurable targets and qualitative objectives across every life area.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Goal
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => setQuarterFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              quarterFilter === 'all'
                ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
            }`}
          >
            All Horizons
          </button>
          {GOAL_QUARTERS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setQuarterFilter(q)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                quarterFilter === q
                  ? 'bg-[#0F172A] text-white dark:bg-[#F1F5F9] dark:text-[#0F172A]'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
              }`}
            >
              {q}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search goals..."
              aria-label="Search goals"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>
          <select
            value={pillarFilter}
            onChange={(e) => setPillarFilter(e.target.value)}
            aria-label="Filter by focus area"
            className="pl-3 pr-9 py-2 text-xs font-medium bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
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
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as GoalStatus | 'all')}
            aria-label="Filter by status"
            className="pl-3 pr-9 py-2 text-xs font-medium bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="paused">Paused</option>
          </select>
        </div>
      </div>

      {/* Goals Table / List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">No matching goals found</p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {goals.length === 0
              ? 'Define your first objective for 2027.'
              : 'Try adjusting your search or filter selection.'}
          </p>
          {goals.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Goal
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl divide-y divide-[#E4E7EC] dark:divide-[#1E293B]">
          {filtered.map((goal) => {
            const quantified = isGoalQuantified(goal);
            const pct = computeGoalProgress(goal);
            const meta = PILLAR_META[goal.pillar];
            const categoryLabel = getCategoryLabel(goal.pillar, goal.customCategory);
            const step = getStepAmount(goal);
            const isCompleted = goal.status === 'completed';

            return (
              <div key={goal.id} className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-5">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                    <span className={`font-medium ${meta.textClass}`}>{categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{goal.quarter}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{goal.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className={PACE_STATUS_META[goal.paceStatus ?? 'on_track'].textClass}>
                      {PACE_STATUS_META[goal.paceStatus ?? 'on_track'].label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Due {formatReadableDate(goal.targetDate)}</span>
                  </div>
                  <h2
                    className={`text-base font-semibold ${
                      isCompleted && !quantified
                        ? 'line-through text-[#64748B] dark:text-[#64748B]'
                        : 'text-[#0F172A] dark:text-[#F1F5F9]'
                    }`}
                  >
                    {goal.title}
                  </h2>
                  {goal.notes && (
                    <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-2 max-w-[68ch]">
                      {goal.notes}
                    </p>
                  )}

                  {quantified ? (
                    <div className="mt-3.5 max-w-md">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                        <span className="text-[#334155] dark:text-[#CBD5E1]">
                          {goal.currentValue.toLocaleString()} / {goal.targetValue.toLocaleString()}
                          {goal.unit ? ` ${goal.unit}` : ''}
                        </span>
                        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E2E8F0] dark:bg-[#1E293B] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[transform] duration-200 origin-left"
                          style={{
                            backgroundColor: meta.color,
                            transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Qualitative goal{goal.unit ? ` · ${goal.unit}` : ''} · {isCompleted ? 'Completed' : 'In progress'}
                    </p>
                  )}
                </div>

                {/* Inline Progress & Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {quantified ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onUpdateProgress(goal, Math.max(0, goal.currentValue - step))}
                        className="px-2.5 py-1.5 text-xs font-mono font-medium text-[#475569] dark:text-[#CBD5E1] bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#94A3B8] rounded-md transition-colors tabular-nums cursor-pointer"
                      >
                        −{step}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateProgress(goal, goal.currentValue + step)}
                        className="px-2.5 py-1.5 text-xs font-mono font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 rounded-md transition-colors tabular-nums cursor-pointer"
                      >
                        +{step}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onToggleStatus(goal)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        isCompleted
                          ? 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-600'
                          : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#CBD5E1] dark:border-[#334155] text-[#0F172A] dark:text-[#F1F5F9] hover:border-[#1D4ED8]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isCompleted ? 'Completed' : 'Mark Complete'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(goal)}
                    aria-label={`Edit ${goal.title}`}
                    className="p-2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === goal.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        void onDelete(goal.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-md whitespace-nowrap cursor-pointer"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(goal.id)}
                      aria-label={`Delete ${goal.title}`}
                      className="p-2 text-[#64748B] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:text-[#F87171] rounded-md hover:bg-[#FEE2E2]/50 dark:hover:bg-[#7F1D1D]/20 transition-colors cursor-pointer"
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

      {/* Goal Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Goal' : 'New 2027 Goal'}
        description="Set a goal for any life area. Target amount and unit are optional."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="goal-title" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Goal title
            </label>
            <input
              id="goal-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.goalTitleMax}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Launch my side project or Run 1,000 km"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="goal-pillar" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Focus area
              </label>
              <select
                id="goal-pillar"
                value={form.pillarSelect}
                onChange={(e) => setForm({ ...form, pillarSelect: e.target.value })}
                className="w-full pl-3 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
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
              <label htmlFor="goal-quarter" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Horizon
              </label>
              <select
                id="goal-quarter"
                value={form.quarter}
                onChange={(e) => setForm({ ...form, quarter: e.target.value as GoalQuarter })}
                className="w-full pl-3 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                {GOAL_QUARTERS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="goal-status" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Status
              </label>
              <select
                id="goal-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as GoalStatus })}
                className="w-full pl-3 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {form.pillarSelect === CUSTOM_NEW_VALUE && (
            <div>
              <label htmlFor="goal-custom-cat" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Custom focus area name
              </label>
              <input
                id="goal-custom-cat"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.customCategoryLenMax}
                value={form.customCategoryInput}
                onChange={(e) => setForm({ ...form, customCategoryInput: e.target.value })}
                placeholder="e.g., Spirituality, Parenting, Volunteering"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          )}

          <div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="goal-current" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  Current <span className="text-[#64748B] font-normal">(opt.)</span>
                </label>
                <input
                  id="goal-current"
                  type="number"
                  min={0}
                  step="any"
                  value={form.currentInput}
                  onChange={(e) => setForm({ ...form, currentInput: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label htmlFor="goal-target" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  Target <span className="text-[#64748B] font-normal">(opt.)</span>
                </label>
                <input
                  id="goal-target"
                  type="number"
                  min={0}
                  step="any"
                  value={form.targetInput}
                  onChange={(e) => setForm({ ...form, targetInput: e.target.value })}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label htmlFor="goal-unit" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  Unit <span className="text-[#64748B] font-normal">(opt.)</span>
                </label>
                <input
                  id="goal-unit"
                  type="text"
                  maxLength={SCHEMA_LIMITS.goalUnitMax}
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="km, books, USD"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
                />
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Leave amount and unit blank for a qualitative (mark-complete) goal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="goal-pace" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Current pace
              </label>
              <select
                id="goal-pace"
                value={form.paceStatus}
                onChange={(e) => setForm({ ...form, paceStatus: e.target.value as PaceStatus })}
                className="w-full pl-3 pr-9 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                <option value="ahead">Ahead</option>
                <option value="on_track">On track</option>
                <option value="off_track">Off track</option>
              </select>
            </div>
            <div>
              <label htmlFor="goal-date" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                Target date
              </label>
              <input
                id="goal-date"
                type="date"
                required
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="goal-notes" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              Notes &amp; strategy
            </label>
            <textarea
              id="goal-notes"
              rows={3}
              maxLength={SCHEMA_LIMITS.goalNotesMax}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Key approach or weekly cadence..."
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F1F5F9] resize-none"
            />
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
              {saving ? 'Saving...' : editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
