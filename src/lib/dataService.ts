import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Goal,
  GoalQuarter,
  GoalStatus,
  Habit,
  MetricCategory,
  Milestone,
  PaceStatus,
  Pillar,
  Quarter,
  SCHEMA_LIMITS,
  ThemeMode,
  UserProfile,
  WeeklyCheckin,
  getQuarterFromDate,
} from '../types/life';
import type { ExportData } from './csvExport';
import { db, handleFirestoreError, OperationType } from './firebase';

export function makeSafeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`.slice(0, SCHEMA_LIMITS.idMaxLength);
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function assertValidDate(date: string, fallback = '2027-01-01'): string {
  return SCHEMA_LIMITS.datePattern.test(date) ? date : fallback;
}

// ---- Users ----
export async function ensureUserProfile(user: User, preferredTheme: ThemeMode): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return {
        ...data,
        onboardingCompleted: data.onboardingCompleted ?? false,
        focusCategories: data.focusCategories ?? [],
        customCategories: data.customCategories ?? [],
      };
    }
    const profile: UserProfile = {
      uid: user.uid,
      displayName: clampString(user.displayName || 'Horizon Member', SCHEMA_LIMITS.displayNameMax),
      email: clampString(user.email || '', SCHEMA_LIMITS.emailMax),
      photoURL: clampString(user.photoURL || '', SCHEMA_LIMITS.photoUrlMax),
      yearFocusWord: 'Clarity',
      yearIntention: 'Build steady momentum across health, meaningful work, and restorative time.',
      theme: preferredTheme,
      starterSeeded: false,
      onboardingCompleted: false,
      focusCategories: [],
      customCategories: [],
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'yearFocusWord' | 'yearIntention' | 'theme' | 'onboardingCompleted' | 'focusCategories' | 'customCategories'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.yearFocusWord !== undefined) {
    payload.yearFocusWord = clampString(updates.yearFocusWord, SCHEMA_LIMITS.yearFocusWordMax);
  }
  if (updates.yearIntention !== undefined) {
    payload.yearIntention = clampString(updates.yearIntention, SCHEMA_LIMITS.yearIntentionMax);
  }
  if (updates.theme !== undefined) {
    payload.theme = updates.theme;
  }
  if (updates.onboardingCompleted !== undefined) {
    payload.onboardingCompleted = Boolean(updates.onboardingCompleted);
  }
  if (updates.focusCategories !== undefined) {
    payload.focusCategories = updates.focusCategories.slice(0, SCHEMA_LIMITS.focusCategoriesMax);
  }
  if (updates.customCategories !== undefined) {
    payload.customCategories = updates.customCategories
      .map((c) => clampString(c, SCHEMA_LIMITS.customCategoryLenMax))
      .filter(Boolean)
      .slice(0, SCHEMA_LIMITS.customCategoriesMax);
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Goals ----
export interface GoalInput {
  title: string;
  pillar: Pillar;
  customCategory?: string;
  quarter: GoalQuarter;
  status: GoalStatus;
  paceStatus?: PaceStatus;
  isQuantified?: boolean;
  currentValue?: number | null;
  targetValue?: number | null;
  unit?: string;
  targetDate: string;
  notes: string;
}

export async function createGoal(uid: string, input: GoalInput, customId?: string): Promise<string> {
  const id = customId ? customId.slice(0, SCHEMA_LIMITS.idMaxLength) : makeSafeId('goal');
  const path = `goals/${id}`;
  const rawTarget = input.targetValue === null || input.targetValue === undefined || Number.isNaN(Number(input.targetValue))
    ? 0
    : Math.max(0, Math.min(1_000_000_000, Number(input.targetValue)));
  const isQuantified = input.isQuantified !== undefined ? input.isQuantified && rawTarget > 0 : rawTarget > 0;
  const target = isQuantified ? rawTarget : 0;
  const current = isQuantified
    ? Math.max(0, Math.min(1_000_000_000, Number(input.currentValue) || 0))
    : 0;
  const customCategory =
    input.pillar === 'custom' ? clampString(input.customCategory ?? '', SCHEMA_LIMITS.customCategoryLenMax) : '';

  try {
    await setDoc(doc(db, 'goals', id), {
      ownerId: uid,
      title: clampString(input.title, SCHEMA_LIMITS.goalTitleMax) || 'Untitled goal',
      pillar: input.pillar,
      ...(customCategory ? { customCategory } : {}),
      quarter: input.quarter,
      status: input.status,
      paceStatus: input.paceStatus ?? 'on_track',
      isQuantified,
      currentValue: current,
      targetValue: target,
      unit: clampString(input.unit ?? '', SCHEMA_LIMITS.goalUnitMax),
      targetDate: assertValidDate(input.targetDate, '2027-12-31'),
      notes: clampString(input.notes, SCHEMA_LIMITS.goalNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGoal(goalId: string, input: Partial<GoalInput>): Promise<void> {
  const path = `goals/${goalId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (input.title !== undefined) payload.title = clampString(input.title, SCHEMA_LIMITS.goalTitleMax) || 'Untitled goal';
  if (input.pillar !== undefined) {
    payload.pillar = input.pillar;
    if (input.pillar === 'custom' && input.customCategory !== undefined) {
      payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
    } else if (input.pillar !== 'custom') {
      payload.customCategory = '';
    }
  } else if (input.customCategory !== undefined) {
    payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
  }
  if (input.quarter !== undefined) payload.quarter = input.quarter;
  if (input.status !== undefined) payload.status = input.status;
  if (input.paceStatus !== undefined) payload.paceStatus = input.paceStatus;
  if (input.targetValue !== undefined) {
    const rawTarget = input.targetValue === null || Number.isNaN(Number(input.targetValue))
      ? 0
      : Math.max(0, Math.min(1_000_000_000, Number(input.targetValue)));
    const quantified = input.isQuantified !== undefined ? input.isQuantified && rawTarget > 0 : rawTarget > 0;
    payload.targetValue = quantified ? rawTarget : 0;
    payload.isQuantified = quantified;
  } else if (input.isQuantified !== undefined) {
    payload.isQuantified = Boolean(input.isQuantified);
  }
  if (input.currentValue !== undefined) {
    payload.currentValue =
      input.currentValue === null || Number.isNaN(Number(input.currentValue))
        ? 0
        : Math.max(0, Math.min(1_000_000_000, Number(input.currentValue)));
  }
  if (input.unit !== undefined) payload.unit = clampString(input.unit, SCHEMA_LIMITS.goalUnitMax);
  if (input.targetDate !== undefined) payload.targetDate = assertValidDate(input.targetDate, '2027-12-31');
  if (input.notes !== undefined) payload.notes = clampString(input.notes, SCHEMA_LIMITS.goalNotesMax);

  try {
    await updateDoc(doc(db, 'goals', goalId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGoalProgress(goal: Goal, nextValue: number): Promise<void> {
  const clamped = Math.max(0, Math.min(1_000_000_000, nextValue));
  const nextStatus: GoalStatus =
    goal.targetValue > 0 && clamped >= goal.targetValue
      ? 'completed'
      : goal.status === 'completed'
      ? 'active'
      : goal.status;
  await updateGoal(goal.id, { currentValue: clamped, status: nextStatus });
}

export async function toggleGoalStatus(goal: Goal): Promise<void> {
  const nextStatus: GoalStatus = goal.status === 'completed' ? 'active' : 'completed';
  await updateGoal(goal.id, { status: nextStatus });
}

export async function updateGoalPaceStatus(goalId: string, paceStatus: PaceStatus): Promise<void> {
  await updateGoal(goalId, { paceStatus });
}

export async function deleteGoal(goalId: string): Promise<void> {
  const path = `goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Habits & Logs ----
export interface HabitInput {
  title: string;
  pillar: Pillar;
  customCategory?: string;
  targetDaysPerWeek: number;
  scheduleLabel: string;
  active: boolean;
}

export async function createHabit(uid: string, input: HabitInput): Promise<void> {
  const id = makeSafeId('habit');
  const path = `habits/${id}`;
  const customCategory =
    input.pillar === 'custom' ? clampString(input.customCategory ?? '', SCHEMA_LIMITS.customCategoryLenMax) : '';
  try {
    await setDoc(doc(db, 'habits', id), {
      ownerId: uid,
      title: clampString(input.title, SCHEMA_LIMITS.habitTitleMax) || 'Daily habit',
      pillar: input.pillar,
      ...(customCategory ? { customCategory } : {}),
      targetDaysPerWeek: Math.max(1, Math.min(7, Math.round(Number(input.targetDaysPerWeek) || 5))),
      scheduleLabel: clampString(input.scheduleLabel, SCHEMA_LIMITS.habitScheduleMax),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHabit(habitId: string, input: Partial<HabitInput>): Promise<void> {
  const path = `habits/${habitId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (input.title !== undefined) payload.title = clampString(input.title, SCHEMA_LIMITS.habitTitleMax) || 'Daily habit';
  if (input.pillar !== undefined) {
    payload.pillar = input.pillar;
    if (input.pillar === 'custom' && input.customCategory !== undefined) {
      payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
    } else if (input.pillar !== 'custom') {
      payload.customCategory = '';
    }
  } else if (input.customCategory !== undefined) {
    payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
  }
  if (input.targetDaysPerWeek !== undefined) {
    payload.targetDaysPerWeek = Math.max(1, Math.min(7, Math.round(Number(input.targetDaysPerWeek) || 5)));
  }
  if (input.scheduleLabel !== undefined) payload.scheduleLabel = clampString(input.scheduleLabel, SCHEMA_LIMITS.habitScheduleMax);
  if (input.active !== undefined) payload.active = Boolean(input.active);
  try {
    await updateDoc(doc(db, 'habits', habitId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabit(habitId: string): Promise<void> {
  const path = `habits/${habitId}`;
  try {
    await deleteDoc(doc(db, 'habits', habitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleHabitLog(
  uid: string,
  habit: Habit,
  dateStr: string,
  existingCompleted: boolean | undefined
): Promise<void> {
  const safeDate = assertValidDate(dateStr);
  const logId = `${habit.id}_${safeDate}`.slice(0, SCHEMA_LIMITS.idMaxLength);
  const path = `habitLogs/${logId}`;
  const ref = doc(db, 'habitLogs', logId);
  try {
    if (existingCompleted === undefined) {
      await setDoc(ref, {
        ownerId: uid,
        habitId: habit.id,
        date: safeDate,
        completed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        completed: !existingCompleted,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Milestones ----
export interface MilestoneInput {
  title: string;
  date: string;
  quarter: Quarter;
  pillar: Pillar;
  customCategory?: string;
  completed: boolean;
  note: string;
}

export async function createMilestone(uid: string, input: MilestoneInput, customId?: string): Promise<string> {
  const id = customId ? customId.slice(0, SCHEMA_LIMITS.idMaxLength) : makeSafeId('ms');
  const path = `milestones/${id}`;
  const customCategory =
    input.pillar === 'custom' ? clampString(input.customCategory ?? '', SCHEMA_LIMITS.customCategoryLenMax) : '';
  try {
    await setDoc(doc(db, 'milestones', id), {
      ownerId: uid,
      title: clampString(input.title, SCHEMA_LIMITS.milestoneTitleMax) || 'Milestone',
      date: assertValidDate(input.date, '2027-03-31'),
      quarter: input.quarter,
      pillar: input.pillar,
      ...(customCategory ? { customCategory } : {}),
      completed: Boolean(input.completed),
      note: clampString(input.note, SCHEMA_LIMITS.milestoneNoteMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMilestone(milestoneId: string, input: Partial<MilestoneInput>): Promise<void> {
  const path = `milestones/${milestoneId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (input.title !== undefined) payload.title = clampString(input.title, SCHEMA_LIMITS.milestoneTitleMax) || 'Milestone';
  if (input.date !== undefined) payload.date = assertValidDate(input.date, '2027-03-31');
  if (input.quarter !== undefined) payload.quarter = input.quarter;
  if (input.pillar !== undefined) {
    payload.pillar = input.pillar;
    if (input.pillar === 'custom' && input.customCategory !== undefined) {
      payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
    } else if (input.pillar !== 'custom') {
      payload.customCategory = '';
    }
  } else if (input.customCategory !== undefined) {
    payload.customCategory = clampString(input.customCategory, SCHEMA_LIMITS.customCategoryLenMax);
  }
  if (input.completed !== undefined) payload.completed = Boolean(input.completed);
  if (input.note !== undefined) payload.note = clampString(input.note, SCHEMA_LIMITS.milestoneNoteMax);
  try {
    await updateDoc(doc(db, 'milestones', milestoneId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleMilestoneComplete(milestone: Milestone): Promise<void> {
  await updateMilestone(milestone.id, { completed: !milestone.completed });
}

export async function deleteMilestone(milestoneId: string): Promise<void> {
  const path = `milestones/${milestoneId}`;
  try {
    await deleteDoc(doc(db, 'milestones', milestoneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Onboarding Batch Save ----
export interface OnboardingGoalDraft {
  draftId?: string;
  pillar: Pillar;
  customCategory?: string;
  title: string;
  targetValue: number | null;
  unit: string;
  quarter: GoalQuarter;
  targetDate: string;
}

export interface OnboardingMilestoneDraft {
  id: string;
  goalKey?: string;
  pillar: Pillar;
  customCategory?: string;
  title: string;
  date: string;
  note: string;
}

export async function saveOnboardingSetup(
  uid: string,
  payload: {
    focusCategories: Pillar[];
    customCategories: string[];
    yearFocusWord: string;
    yearIntention: string;
    goals: OnboardingGoalDraft[];
    milestones: OnboardingMilestoneDraft[];
  }
): Promise<void> {
  const batch = writeBatch(db);

  for (const g of payload.goals.slice(0, 24)) {
    const title = clampString(g.title, SCHEMA_LIMITS.goalTitleMax);
    if (!title) continue;
    const id = makeSafeId('goal');
    const rawTarget =
      g.targetValue === null || g.targetValue === undefined || Number.isNaN(Number(g.targetValue))
        ? 0
        : Math.max(0, Math.min(1_000_000_000, Number(g.targetValue)));
    const isQuantified = rawTarget > 0;
    const unit = clampString(g.unit, SCHEMA_LIMITS.goalUnitMax);
    const targetDate = assertValidDate(g.targetDate, '2027-12-31');
    const customCategory =
      g.pillar === 'custom' ? clampString(g.customCategory ?? '', SCHEMA_LIMITS.customCategoryLenMax) : '';
    batch.set(doc(db, 'goals', id), {
      ownerId: uid,
      title,
      pillar: g.pillar,
      ...(customCategory ? { customCategory } : {}),
      quarter: g.quarter,
      status: 'active',
      paceStatus: 'on_track',
      isQuantified,
      currentValue: 0,
      targetValue: isQuantified ? rawTarget : 0,
      unit,
      targetDate,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const m of payload.milestones.slice(0, 60)) {
    const title = clampString(m.title, SCHEMA_LIMITS.milestoneTitleMax);
    if (!title) continue;
    const id = makeSafeId('ms');
    const date = assertValidDate(m.date, '2027-03-31');
    const quarter = getQuarterFromDate(date);
    const note = clampString(m.note, SCHEMA_LIMITS.milestoneNoteMax);
    const customCategory =
      m.pillar === 'custom' ? clampString(m.customCategory ?? '', SCHEMA_LIMITS.customCategoryLenMax) : '';
    batch.set(doc(db, 'milestones', id), {
      ownerId: uid,
      title,
      date,
      quarter,
      pillar: m.pillar,
      ...(customCategory ? { customCategory } : {}),
      completed: false,
      note,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const cleanCustomCats = payload.customCategories
    .map((c) => clampString(c, SCHEMA_LIMITS.customCategoryLenMax))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.customCategoriesMax);

  batch.update(doc(db, 'users', uid), {
    focusCategories: payload.focusCategories.filter((c) => c !== 'custom').slice(0, SCHEMA_LIMITS.focusCategoriesMax),
    customCategories: cleanCustomCats,
    yearFocusWord: clampString(payload.yearFocusWord, SCHEMA_LIMITS.yearFocusWordMax) || 'Clarity',
    yearIntention: clampString(payload.yearIntention, SCHEMA_LIMITS.yearIntentionMax),
    onboardingCompleted: true,
    starterSeeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/onboarding`);
  }
}

// ---- Quarterly & Monthly Roadmap Persistence ----
export async function saveQuarterlyPlan(
  uid: string,
  quarter: Quarter,
  input: { theme: string; philosophy: string; focusSummary: string },
  isExisting: boolean
): Promise<void> {
  const id = `${uid}_${quarter}`.slice(0, SCHEMA_LIMITS.idMaxLength);
  const path = `quarterlyPlans/${id}`;
  const theme = clampString(input.theme, SCHEMA_LIMITS.planThemeMax) || `${quarter} Focus`;
  const philosophy = clampString(input.philosophy, SCHEMA_LIMITS.planPhilosophyMax);
  const focusSummary = clampString(input.focusSummary, SCHEMA_LIMITS.planFocusSummaryMax);
  try {
    const ref = doc(db, 'quarterlyPlans', id);
    if (isExisting) {
      await updateDoc(ref, { theme, philosophy, focusSummary, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        quarter,
        theme,
        philosophy,
        focusSummary,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMonthlyPlan(
  uid: string,
  monthKey: string,
  quarter: Quarter,
  input: { theme: string; focusNote: string; actionSteps: string[] },
  isExisting: boolean
): Promise<void> {
  const id = `${uid}_${monthKey}`.slice(0, SCHEMA_LIMITS.idMaxLength);
  const path = `monthlyPlans/${id}`;
  const theme = clampString(input.theme, SCHEMA_LIMITS.planThemeMax) || monthKey;
  const focusNote = clampString(input.focusNote, SCHEMA_LIMITS.monthFocusNoteMax);
  const actionSteps = input.actionSteps
    .map((s) => clampString(s, SCHEMA_LIMITS.monthActionStepLenMax))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.monthActionStepsMax);
  try {
    const ref = doc(db, 'monthlyPlans', id);
    if (isExisting) {
      await updateDoc(ref, { theme, focusNote, actionSteps, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        monthKey,
        quarter,
        theme,
        focusNote,
        actionSteps,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Weekly Check-ins ----
export async function saveWeeklyCheckin(
  uid: string,
  input: Omit<WeeklyCheckin, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<void> {
  const safeWeek = assertValidDate(input.weekStart);
  const id = `${uid}_${safeWeek}`.slice(0, SCHEMA_LIMITS.idMaxLength);
  const path = `weeklyCheckins/${id}`;
  const payload = {
    overallStatus: input.overallStatus,
    wins: clampString(input.wins, SCHEMA_LIMITS.weeklyTextMax),
    blockers: clampString(input.blockers, SCHEMA_LIMITS.weeklyTextMax),
    nextWeekFocus: clampString(input.nextWeekFocus, SCHEMA_LIMITS.weeklyTextMax),
    goalSnapshot: clampString(input.goalSnapshot, SCHEMA_LIMITS.weeklySnapshotMax),
    aiAdvice: clampString(input.aiAdvice, SCHEMA_LIMITS.weeklyAdviceMax),
  };
  try {
    const ref = doc(db, 'weeklyCheckins', id);
    if (isExisting) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        weekStart: safeWeek,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Journal Entries ----
export interface JournalInput {
  date: string;
  mood: number;
  energy: number;
  sleepHours: number;
  highlights: string[];
  reflection: string;
}

export async function saveJournalEntry(uid: string, input: JournalInput, isExisting: boolean): Promise<void> {
  const safeDate = assertValidDate(input.date);
  const entryId = `${uid}_${safeDate}`.slice(0, SCHEMA_LIMITS.idMaxLength);
  const path = `journalEntries/${entryId}`;
  const cleanHighlights = input.highlights
    .map((item) => clampString(item, SCHEMA_LIMITS.highlightItemMax))
    .filter((item) => item.length > 0)
    .slice(0, SCHEMA_LIMITS.highlightMaxItems);

  const mood = Math.max(1, Math.min(5, Math.round(Number(input.mood) || 3)));
  const energy = Math.max(1, Math.min(5, Math.round(Number(input.energy) || 3)));
  const sleepHours = Math.max(0, Math.min(24, Number(input.sleepHours) || 0));
  const reflection = clampString(input.reflection, SCHEMA_LIMITS.reflectionMax);

  try {
    const ref = doc(db, 'journalEntries', entryId);
    if (isExisting) {
      await updateDoc(ref, {
        mood,
        energy,
        sleepHours,
        highlights: cleanHighlights,
        reflection,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        date: safeDate,
        mood,
        energy,
        sleepHours,
        highlights: cleanHighlights,
        reflection,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteJournalEntry(entryId: string): Promise<void> {
  const path = `journalEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'journalEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Metric Logs ----
export interface MetricLogInput {
  category: MetricCategory;
  label: string;
  value: number;
  unit: string;
  date: string;
}

export async function createMetricLog(uid: string, input: MetricLogInput): Promise<void> {
  const id = makeSafeId('metric');
  const path = `metricLogs/${id}`;
  const value = Math.max(-1_000_000_000, Math.min(1_000_000_000, Number(input.value) || 0));
  try {
    await setDoc(doc(db, 'metricLogs', id), {
      ownerId: uid,
      category: input.category,
      label: clampString(input.label, SCHEMA_LIMITS.metricLabelMax) || 'Metric',
      value,
      unit: clampString(input.unit, SCHEMA_LIMITS.metricUnitMax),
      date: assertValidDate(input.date),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMetricLog(metricLogId: string): Promise<void> {
  const path = `metricLogs/${metricLogId}`;
  try {
    await deleteDoc(doc(db, 'metricLogs', metricLogId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Export ----
/**
 * Loads every document the user owns. Reads from the server without a limit, so it
 * fails when offline instead of quietly exporting only what this browser has cached.
 */
export async function fetchExportData(uid: string): Promise<ExportData> {
  const loadOwned = async <T>(name: string): Promise<T[]> => {
    const snap = await getDocsFromServer(query(collection(db, name), where('ownerId', '==', uid)));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
  };

  const [
    profileSnap,
    goals,
    habits,
    habitLogs,
    milestones,
    quarterlyPlans,
    monthlyPlans,
    weeklyCheckins,
    journalEntries,
    metricLogs,
  ] = await Promise.all([
    getDocFromServer(doc(db, 'users', uid)),
    loadOwned<ExportData['goals'][number]>('goals'),
    loadOwned<ExportData['habits'][number]>('habits'),
    loadOwned<ExportData['habitLogs'][number]>('habitLogs'),
    loadOwned<ExportData['milestones'][number]>('milestones'),
    loadOwned<ExportData['quarterlyPlans'][number]>('quarterlyPlans'),
    loadOwned<ExportData['monthlyPlans'][number]>('monthlyPlans'),
    loadOwned<ExportData['weeklyCheckins'][number]>('weeklyCheckins'),
    loadOwned<ExportData['journalEntries'][number]>('journalEntries'),
    loadOwned<ExportData['metricLogs'][number]>('metricLogs'),
  ]);

  return {
    profile: profileSnap.exists() ? (profileSnap.data() as UserProfile) : null,
    goals,
    habits,
    habitLogs,
    milestones,
    quarterlyPlans,
    monthlyPlans,
    weeklyCheckins,
    journalEntries,
    metricLogs,
  };
}
