import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Trash2, Wand2, X } from 'lucide-react';
import {
  FULL_MONTH_LABELS_2027,
  MONTH_KEYS_2027,
  PILLAR_META,
  PILLARS,
  Pillar,
  SCHEMA_LIMITS,
  getCategoryLabel,
  getMonthEndDate,
  getMonthKeyFromDate,
} from '../types/life';
import { OnboardingGoalDraft, OnboardingMilestoneDraft } from '../lib/dataService';
import { generateMilestonesFromGoals } from '../lib/aiApi';

interface OnboardingWizardProps {
  initialCategories?: Pillar[];
  initialCustomCategories?: string[];
  initialFocusWord?: string;
  initialIntention?: string;
  onComplete: (
    payload: {
      focusCategories: Pillar[];
      customCategories: string[];
      yearFocusWord: string;
      yearIntention: string;
      goals: OnboardingGoalDraft[];
      milestones: OnboardingMilestoneDraft[];
    },
    generateAi: boolean
  ) => Promise<void>;
  onSkip: () => Promise<void>;
}

interface FocusAreaEntry {
  key: string;
  pillar: Pillar;
  customCategory?: string;
  label: string;
  textClass: string;
}

const STEPS = ['Focus Areas', 'Goals', 'Milestones', 'Theme & Roadmap'];

function makeAreaKey(pillar: Pillar, customCategory?: string): string {
  return pillar === 'custom' ? `custom:${(customCategory ?? '').trim()}` : pillar;
}

function makeDraftGoalId(prefix = 'g'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function OnboardingWizard({
  initialCategories,
  initialCustomCategories,
  initialFocusWord = 'Clarity',
  initialIntention = 'Build steady momentum across the areas that matter most in 2027.',
  onComplete,
  onSkip,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [selectedCategories, setSelectedCategories] = useState<Pillar[]>(() => {
    const cleaned = (initialCategories ?? []).filter((c) => c !== 'custom');
    if (cleaned.length > 0 || (initialCustomCategories && initialCustomCategories.length > 0)) {
      return cleaned;
    }
    return ['career', 'finance', 'health', 'learning'];
  });
  const [customCategories, setCustomCategories] = useState<string[]>(
    () => (initialCustomCategories ?? []).filter((c) => c.trim().length > 0).slice(0, SCHEMA_LIMITS.customCategoriesMax)
  );
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const [goals, setGoals] = useState<OnboardingGoalDraft[]>([]);
  const [milestones, setMilestones] = useState<OnboardingMilestoneDraft[]>([]);
  const [generatingMilestones, setGeneratingMilestones] = useState(false);
  const [generatingGoalKey, setGeneratingGoalKey] = useState<string | null>(null);
  const [milestonesError, setMilestonesError] = useState<string | null>(null);
  const [milestonesGeneratedOnce, setMilestonesGeneratedOnce] = useState(false);

  const [focusWord, setFocusWord] = useState(initialFocusWord);
  const [intention, setIntention] = useState(initialIntention);
  const [submittingMode, setSubmittingMode] = useState<'save' | 'ai' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const focusAreaEntries = useMemo<FocusAreaEntry[]>(() => {
    return [
      ...selectedCategories.map((p) => ({
        key: makeAreaKey(p),
        pillar: p,
        label: PILLAR_META[p].label,
        textClass: PILLAR_META[p].textClass,
      })),
      ...customCategories.map((name) => ({
        key: makeAreaKey('custom', name),
        pillar: 'custom' as Pillar,
        customCategory: name,
        label: name,
        textClass: PILLAR_META.custom.textClass,
      })),
    ];
  }, [selectedCategories, customCategories]);

  const titledGoals = useMemo(
    () => goals.filter((g) => g.title.trim().length > 0 && Boolean(g.draftId)),
    [goals]
  );

  const toggleCategory = (pillar: Pillar) => {
    setSelectedCategories((prev) =>
      prev.includes(pillar) ? prev.filter((p) => p !== pillar) : [...prev, pillar]
    );
  };

  const addCustomCategory = () => {
    setCategoryError(null);
    const trimmed = newCategoryInput.trim().slice(0, SCHEMA_LIMITS.customCategoryLenMax);
    if (!trimmed) return;

    if (customCategories.length >= SCHEMA_LIMITS.customCategoriesMax) {
      setCategoryError(`You can add up to ${SCHEMA_LIMITS.customCategoriesMax} custom focus areas.`);
      return;
    }

    const lower = trimmed.toLowerCase();
    const matchesPreset = PILLARS.some(
      (p) =>
        p.toLowerCase() === lower ||
        PILLAR_META[p].label.toLowerCase() === lower ||
        PILLAR_META[p].shortLabel.toLowerCase() === lower
    );
    if (matchesPreset) {
      setCategoryError(`"${trimmed}" is already available as one of the presets above.`);
      return;
    }

    const duplicateCustom = customCategories.some((c) => c.toLowerCase() === lower);
    if (duplicateCustom) {
      setCategoryError(`"${trimmed}" has already been added.`);
      return;
    }

    setCustomCategories((prev) => [...prev, trimmed]);
    setNewCategoryInput('');
  };

  const removeCustomCategory = (name: string) => {
    setCustomCategories((prev) => prev.filter((c) => c !== name));
    setCategoryError(null);
  };

  const ensureGoalDraftsForCategories = () => {
    const validKeys = new Set(focusAreaEntries.map((entry) => entry.key));

    setGoals((prev) => {
      const kept = prev
        .filter((g) => validKeys.has(makeAreaKey(g.pillar, g.customCategory)))
        .map((g) => (g.draftId ? g : { ...g, draftId: makeDraftGoalId(g.pillar) }));
      const existingKeys = new Set(kept.map((g) => makeAreaKey(g.pillar, g.customCategory)));
      const added: OnboardingGoalDraft[] = [];
      for (const entry of focusAreaEntries) {
        if (!existingKeys.has(entry.key)) {
          if (entry.pillar === 'custom') {
            added.push({
              draftId: makeDraftGoalId('custom'),
              pillar: 'custom',
              customCategory: entry.customCategory,
              title: '',
              targetValue: null,
              unit: '',
              quarter: 'Annual',
              targetDate: '2027-12-31',
            });
          } else {
            const meta = PILLAR_META[entry.pillar];
            added.push({
              draftId: makeDraftGoalId(entry.pillar),
              pillar: entry.pillar,
              title: meta.suggestedGoal.title,
              targetValue: meta.suggestedGoal.targetValue,
              unit: meta.suggestedGoal.unit,
              quarter: 'Annual',
              targetDate: '2027-12-31',
            });
          }
        }
      }
      return [...kept, ...added];
    });

    setMilestones((prev) => prev.filter((m) => validKeys.has(makeAreaKey(m.pillar, m.customCategory))));
  };

  const runAiMilestoneGeneration = async (targetGoals?: OnboardingGoalDraft[], singleGoalKey?: string) => {
    const sourceGoals = (targetGoals ?? goals).filter((g) => g.title.trim().length > 0);
    if (sourceGoals.length === 0) {
      setMilestonesError('Add at least one goal on the previous step to generate milestones.');
      return;
    }

    if (singleGoalKey) {
      setGeneratingGoalKey(singleGoalKey);
    } else {
      setGeneratingMilestones(true);
    }
    setMilestonesError(null);

    try {
      const normalized = sourceGoals.map((g) => ({
        ...g,
        draftId: g.draftId || makeDraftGoalId(g.pillar),
      }));

      const generated = await generateMilestonesFromGoals({
        yearFocusWord: focusWord.trim() || 'Clarity',
        yearIntention: intention.trim(),
        goals: normalized.map((g) => ({
          key: g.draftId,
          title: g.title.trim(),
          pillar: g.pillar,
          customCategory: g.pillar === 'custom' ? g.customCategory : undefined,
          targetValue: g.targetValue,
          unit: g.unit.trim(),
          quarter: g.quarter,
          targetDate: g.targetDate,
        })),
      });

      const mapped: OnboardingMilestoneDraft[] = generated.map((item, i) => ({
        id: `ai_ms_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        goalKey: item.goalKey,
        pillar: (item.pillar === 'custom' || PILLARS.includes(item.pillar as Pillar)
          ? item.pillar
          : 'custom') as Pillar,
        ...(item.pillar === 'custom' && item.customCategory
          ? { customCategory: item.customCategory }
          : {}),
        title: item.title,
        date: item.date,
        note: item.note,
      }));

      if (singleGoalKey) {
        setMilestones((prev) => [
          ...prev.filter((m) => m.goalKey !== singleGoalKey),
          ...mapped,
        ]);
      } else {
        setMilestones(mapped);
        setMilestonesGeneratedOnce(true);
      }
    } catch (err) {
      setMilestonesError(
        err instanceof Error ? err.message : 'Unable to generate milestones from your goals right now.'
      );
    } finally {
      setGeneratingMilestones(false);
      setGeneratingGoalKey(null);
    }
  };

  const goNext = () => {
    setError(null);
    if (step === 0) {
      if (focusAreaEntries.length === 0) {
        setError('Please select or add at least one focus area for 2027.');
        return;
      }
      ensureGoalDraftsForCategories();
      setStep(1);
      return;
    }
    if (step === 1) {
      const normalizedGoals = goals.map((g) =>
        g.draftId ? g : { ...g, draftId: makeDraftGoalId(g.pillar) }
      );
      setGoals(normalizedGoals);
      setStep(2);
      const validTitled = normalizedGoals.filter((g) => g.title.trim().length > 0);
      if (validTitled.length > 0 && !milestonesGeneratedOnce && milestones.length === 0) {
        void runAiMilestoneGeneration(validTitled);
      }
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const addGoalForArea = (entry: FocusAreaEntry) => {
    setGoals((prev) => [
      ...prev,
      {
        draftId: makeDraftGoalId(entry.pillar),
        pillar: entry.pillar,
        ...(entry.customCategory ? { customCategory: entry.customCategory } : {}),
        title: '',
        targetValue: null,
        unit: '',
        quarter: 'Annual',
        targetDate: '2027-12-31',
      },
    ]);
  };

  const addMilestoneForGoal = (goal: OnboardingGoalDraft) => {
    const goalKey = goal.draftId || makeDraftGoalId(goal.pillar);
    setMilestones((prev) => [
      ...prev,
      {
        id: `draft_${goal.pillar}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        goalKey,
        pillar: goal.pillar,
        ...(goal.pillar === 'custom' && goal.customCategory
          ? { customCategory: goal.customCategory }
          : {}),
        title: '',
        date: '2027-06-30',
        note: '',
      },
    ]);
  };

  const handleFinish = async (generateAi: boolean) => {
    setError(null);
    const cleanedGoals = goals
      .filter((g) => g.title.trim().length > 0)
      .map((g) => ({
        ...g,
        targetValue:
          g.targetValue !== null && g.targetValue !== undefined && Number(g.targetValue) > 0
            ? Number(g.targetValue)
            : null,
        unit: g.unit.trim(),
      }));
    const cleanedMilestones = milestones.filter((m) => m.title.trim().length > 0);
    setSubmittingMode(generateAi ? 'ai' : 'save');
    try {
      await onComplete(
        {
          focusCategories: selectedCategories,
          customCategories,
          yearFocusWord: focusWord.trim() || 'Clarity',
          yearIntention: intention.trim(),
          goals: cleanedGoals,
          milestones: cleanedMilestones,
        },
        generateAi
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong saving your 2027 plan.');
    } finally {
      setSubmittingMode(null);
    }
  };

  const formatGoalSummary = (g: OnboardingGoalDraft): string => {
    const parts: string[] = [getCategoryLabel(g.pillar, g.customCategory)];
    if (g.targetValue && g.targetValue > 0) {
      parts.push(`Target: ${g.targetValue.toLocaleString()}${g.unit ? ` ${g.unit}` : ''}`);
    } else if (g.unit.trim()) {
      parts.push(g.unit.trim());
    }
    return parts.join(' · ');
  };

  const busy = generatingMilestones || generatingGoalKey !== null;

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] py-8 px-4 sm:px-6 flex flex-col items-center">
      <div className="w-full max-w-5xl">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#E4E7EC] dark:border-[#1E293B]">
          <div>
            <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
              Horizon 2027 · Setup questionnaire
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
              Design your year ahead
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void onSkip()}
            disabled={submittingMode !== null}
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9] whitespace-nowrap cursor-pointer"
          >
            Skip for now
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-4 gap-2 py-6">
          {STEPS.map((label, idx) => {
            const active = idx === step;
            const done = idx < step;
            return (
              <div key={label} className="space-y-2">
                <div
                  className={`h-1 rounded-full transition-colors ${
                    active || done
                      ? 'bg-[#1D4ED8] dark:bg-[#60A5FA]'
                      : 'bg-[#E2E8F0] dark:bg-[#1E293B]'
                  }`}
                />
                <p
                  className={`text-xs truncate ${
                    active
                      ? 'font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                      : done
                      ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {idx + 1}. {label}
                </p>
              </div>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] rounded-xl p-6 sm:p-8">
          {step === 0 && (
            <div>
              <h2 className="font-display text-xl font-semibold">
                Which areas do you want to focus on in 2027?
              </h2>
              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                Check all that apply, or add your own custom focus areas below. You can adjust categories and add goals anytime later.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PILLARS.map((pillar) => {
                  const meta = PILLAR_META[pillar];
                  const checked = selectedCategories.includes(pillar);
                  return (
                    <button
                      key={pillar}
                      type="button"
                      onClick={() => toggleCategory(pillar)}
                      aria-pressed={checked}
                      className={`text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer ${
                        checked
                          ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border-[#1D4ED8] dark:border-[#60A5FA]'
                          : 'bg-[#F7F8FA] dark:bg-[#0B0F17] border-[#E4E7EC] dark:border-[#1E293B] hover:border-[#94A3B8]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#1D4ED8] border-[#1D4ED8] dark:bg-[#3B82F6] dark:border-[#3B82F6] text-white'
                            : 'border-[#CBD5E1] dark:border-[#475569] bg-white dark:bg-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          {meta.label}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                          {meta.description}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {customCategories.map((name) => (
                  <div
                    key={`custom-${name}`}
                    className="p-4 rounded-xl border bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border-[#1D4ED8] dark:border-[#60A5FA] flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className="mt-0.5 w-5 h-5 rounded-md border bg-[#1D4ED8] border-[#1D4ED8] dark:bg-[#3B82F6] dark:border-[#3B82F6] text-white flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          {name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          Custom focus area
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCustomCategory(name)}
                      aria-label={`Remove ${name}`}
                      className="p-1 text-[#64748B] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:text-[#F87171] rounded-md shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add custom focus area */}
              <div className="mt-6 pt-5 border-t border-[#E4E7EC] dark:border-[#1E293B]">
                <label
                  htmlFor="custom-focus-input"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-2"
                >
                  Don&apos;t see what you&apos;re looking for? Add your own focus area
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="custom-focus-input"
                    type="text"
                    maxLength={SCHEMA_LIMITS.customCategoryLenMax}
                    value={newCategoryInput}
                    onChange={(e) => {
                      setNewCategoryInput(e.target.value);
                      if (categoryError) setCategoryError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomCategory();
                      }
                    }}
                    placeholder="e.g., Spirituality, Parenting, Side Business, Community"
                    disabled={customCategories.length >= SCHEMA_LIMITS.customCategoriesMax}
                    className="flex-1 px-3.5 py-2 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={addCustomCategory}
                    disabled={
                      !newCategoryInput.trim() ||
                      customCategories.length >= SCHEMA_LIMITS.customCategoriesMax
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-[#F1F5F9] dark:bg-[#1E293B] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Area
                  </button>
                </div>
                {categoryError && (
                  <p className="mt-2 text-xs text-[#B91C1C] dark:text-[#F87171]" role="alert">
                    {categoryError}
                  </p>
                )}
                {customCategories.length >= SCHEMA_LIMITS.customCategoriesMax && (
                  <p className="mt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Maximum of {SCHEMA_LIMITS.customCategoriesMax} custom focus areas reached.
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-semibold">
                  Confirm your 2027 goals
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                  Edit goals for each area or add your own. Amount and unit are optional. Next, we&apos;ll generate individual milestone checkpoints for each goal.
                </p>
              </div>

              <div className="space-y-6">
                {focusAreaEntries.map((entry) => {
                  const catGoals = goals
                    .map((g, idx) => ({ g, idx }))
                    .filter((item) => makeAreaKey(item.g.pillar, item.g.customCategory) === entry.key);
                  return (
                    <div
                      key={entry.key}
                      className="pt-5 first:pt-0 first:border-t-0 border-t border-[#E4E7EC] dark:border-[#1E293B]"
                    >
                      <div className="flex items-center justify-between gap-4 mb-3">
                        <h3 className={`text-sm font-semibold ${entry.textClass}`}>
                          {entry.label}
                        </h3>
                        <button
                          type="button"
                          onClick={() => addGoalForArea(entry)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add goal
                        </button>
                      </div>

                      <div className="space-y-3">
                        {catGoals.length > 0 && (
                          <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 px-0.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                            <span className="sm:col-span-6">Goal</span>
                            <span className="sm:col-span-2">Amount (opt.)</span>
                            <span className="sm:col-span-3">Unit (opt.)</span>
                          </div>
                        )}
                        {catGoals.map(({ g, idx }) => (
                          <div key={g.draftId ?? `${entry.key}-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                            <input
                              type="text"
                              maxLength={SCHEMA_LIMITS.goalTitleMax}
                              value={g.title}
                              onChange={(e) => {
                                const next = [...goals];
                                next[idx] = { ...next[idx], title: e.target.value };
                                setGoals(next);
                              }}
                              placeholder="Goal title..."
                              className="sm:col-span-6 px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                            />
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={g.targetValue === null || g.targetValue === undefined ? '' : g.targetValue}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const next = [...goals];
                                next[idx] = {
                                  ...next[idx],
                                  targetValue: raw === '' ? null : Number(raw),
                                };
                                setGoals(next);
                              }}
                              placeholder="Amount (opt.)"
                              aria-label="Target amount (optional)"
                              className="sm:col-span-2 px-3 py-2.5 text-sm font-mono tabular-nums bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                            />
                            <input
                              type="text"
                              maxLength={SCHEMA_LIMITS.goalUnitMax}
                              value={g.unit}
                              onChange={(e) => {
                                const next = [...goals];
                                next[idx] = { ...next[idx], unit: e.target.value };
                                setGoals(next);
                              }}
                              placeholder="Unit (opt.)"
                              aria-label="Unit (optional)"
                              className="sm:col-span-3 px-3 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const removedId = goals[idx]?.draftId;
                                setGoals(goals.filter((_, i) => i !== idx));
                                if (removedId) {
                                  setMilestones((prev) => prev.filter((m) => m.goalKey !== removedId));
                                }
                              }}
                              aria-label="Remove goal"
                              className="sm:col-span-1 justify-self-end p-2 text-[#64748B] hover:text-[#DC2626] rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold">
                    Milestones for each goal
                  </h2>
                  <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                    Each goal has its own set of checkpoints sized to what it takes to reach it. Edit, add, remove, or regenerate any individual goal below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void runAiMilestoneGeneration()}
                  disabled={busy || titledGoals.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {generatingMilestones ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {generatingMilestones ? 'Generating all...' : 'Regenerate All'}
                </button>
              </div>

              {milestonesError && (
                <div
                  className="bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#991B1B] rounded-lg px-4 py-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
                  role="alert"
                >
                  {milestonesError}
                </div>
              )}

              {generatingMilestones ? (
                <div className="py-12 flex flex-col items-center justify-center text-center gap-3 border border-dashed border-[#CBD5E1] dark:border-[#334155] rounded-xl bg-[#F7F8FA] dark:bg-[#0B0F17]">
                  <Loader2 className="w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA] animate-spin" />
                  <div>
                    <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Drafting individual milestones for each of your {titledGoals.length} {titledGoals.length === 1 ? 'goal' : 'goals'}...
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Sizing the number of checkpoints to match each goal.
                    </p>
                  </div>
                </div>
              ) : titledGoals.length === 0 ? (
                <p className="text-sm text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
                  No goals entered yet. Go back to Step 2 to add goals, then generate milestones for each one.
                </p>
              ) : (
                <div className="space-y-8">
                  {titledGoals.map((goal) => {
                    const goalKey = goal.draftId!;
                    const meta = PILLAR_META[goal.pillar];
                    const goalMs = milestones
                      .map((m, idx) => ({ m, idx }))
                      .filter((item) => item.m.goalKey === goalKey);
                    const isRegeneratingThis = generatingGoalKey === goalKey;

                    return (
                      <section
                        key={goalKey}
                        className="pt-6 first:pt-0 first:border-t-0 border-t border-[#E4E7EC] dark:border-[#1E293B] space-y-3.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className={`text-xs font-medium ${meta.textClass}`}>
                              {formatGoalSummary(goal)}
                              <span className="text-[#64748B] dark:text-[#94A3B8] font-mono font-normal tabular-nums ml-2">
                                · {goalMs.length} {goalMs.length === 1 ? 'checkpoint' : 'checkpoints'}
                              </span>
                            </p>
                            <h3 className="mt-0.5 text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {goal.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => void runAiMilestoneGeneration([goal], goalKey)}
                              disabled={busy}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              {isRegeneratingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Wand2 className="w-3.5 h-3.5" />
                              )}
                              {isRegeneratingThis ? 'Drafting...' : goalMs.length > 0 ? 'Regenerate' : 'Generate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => addMilestoneForGoal(goal)}
                              disabled={isRegeneratingThis}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add milestone
                            </button>
                          </div>
                        </div>

                        {isRegeneratingThis ? (
                          <div className="py-6 flex items-center justify-center gap-2.5 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F7F8FA] dark:bg-[#0B0F17] text-xs text-[#475569] dark:text-[#94A3B8]">
                            <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8] dark:text-[#60A5FA]" />
                            Updating checkpoints for this goal...
                          </div>
                        ) : goalMs.length === 0 ? (
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-2">
                            No checkpoints for this goal yet. Click &ldquo;Generate&rdquo; or &ldquo;Add milestone&rdquo;.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {goalMs.map(({ m, idx }) => (
                              <div
                                key={m.id}
                                className="rounded-lg border border-[#E4E7EC] dark:border-[#1E293B] bg-[#F7F8FA] dark:bg-[#0B0F17] p-3.5 space-y-2.5"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                  <input
                                    type="text"
                                    maxLength={SCHEMA_LIMITS.milestoneTitleMax}
                                    value={m.title}
                                    onChange={(e) => {
                                      const next = [...milestones];
                                      next[idx] = { ...next[idx], title: e.target.value };
                                      setMilestones(next);
                                    }}
                                    placeholder="Milestone checkpoint..."
                                    aria-label="Milestone title"
                                    className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-medium bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                                  />
                                  <div className="flex items-center gap-2 shrink-0">
                                    <select
                                      value={getMonthKeyFromDate(m.date)}
                                      onChange={(e) => {
                                        const next = [...milestones];
                                        next[idx] = { ...next[idx], date: getMonthEndDate(e.target.value) };
                                        setMilestones(next);
                                      }}
                                      aria-label="Target month"
                                      className="flex-1 sm:flex-none sm:w-48 pl-3.5 pr-9 py-2.5 text-sm bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] rounded-lg transition-colors"
                                    >
                                      {MONTH_KEYS_2027.map((mk, mIdx) => (
                                        <option key={mk} value={mk}>
                                          {FULL_MONTH_LABELS_2027[mIdx]} 2027
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => setMilestones(milestones.filter((_, i) => i !== idx))}
                                      aria-label="Remove milestone"
                                      className="p-2 text-[#64748B] hover:text-[#DC2626] rounded-md cursor-pointer shrink-0"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={SCHEMA_LIMITS.milestoneNoteMax}
                                  value={m.note}
                                  onChange={(e) => {
                                    const next = [...milestones];
                                    next[idx] = { ...next[idx], note: e.target.value };
                                    setMilestones(next);
                                  }}
                                  placeholder="Short note or guidance (optional)"
                                  aria-label="Milestone note"
                                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-y leading-relaxed"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-semibold">
                  Set your 2027 theme and generate your roadmap
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                  We can turn your confirmed goals and milestones into a complete quarterly roadmap (with themes and personal philosophy) and a 12-month action breakdown. Everything remains editable.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-word" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                    2027 Focus Word
                  </label>
                  <input
                    id="onb-word"
                    type="text"
                    maxLength={SCHEMA_LIMITS.yearFocusWordMax}
                    value={focusWord}
                    onChange={(e) => setFocusWord(e.target.value)}
                    placeholder="e.g., Clarity, Consistency, Boldness"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                  />
                </div>
                <div className="bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#E4E7EC] dark:border-[#1E293B] rounded-lg px-4 py-3 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Plan summary</span>
                  <span>
                    {focusAreaEntries.length} areas · {goals.filter((g) => g.title.trim()).length} goals · {milestones.filter((m) => m.title.trim()).length} milestones
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="onb-intention" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  Personal intention for 2027
                </label>
                <textarea
                  id="onb-intention"
                  rows={3}
                  maxLength={SCHEMA_LIMITS.yearIntentionMax}
                  value={intention}
                  onChange={(e) => setIntention(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F8FA] dark:bg-[#0B0F17] border border-[#CBD5E1] dark:border-[#334155] rounded-lg resize-none"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="mt-5 text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
              {error}
            </p>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-5 border-t border-[#E4E7EC] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0 || submittingMode !== null || busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={goNext}
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {step === 1 ? 'Generate Milestones' : 'Continue'}
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleFinish(false)}
                  disabled={submittingMode !== null}
                  className="px-4 py-2.5 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] bg-[#F1F5F9] dark:bg-[#1E293B] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {submittingMode === 'save' ? 'Saving...' : 'Save Plan Only'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleFinish(true)}
                  disabled={submittingMode !== null}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  {submittingMode === 'ai' ? 'Generating Roadmap...' : 'Save & Generate 2027 Roadmap'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
