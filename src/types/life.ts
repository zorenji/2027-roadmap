export type Pillar =
  | 'health'
  | 'career'
  | 'finance'
  | 'learning'
  | 'creativity'
  | 'home'
  | 'relationships'
  | 'fun'
  | 'custom';

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type GoalQuarter = Quarter | 'Annual';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type PaceStatus = 'ahead' | 'on_track' | 'off_track';
export type MetricCategory = 'savings' | 'fitness' | 'reading' | 'focus' | 'custom';
export type ThemeMode = 'light' | 'dark';
export type AppView =
  | 'overview'
  | 'roadmap'
  | 'monthly'
  | 'goals'
  | 'habits'
  | 'milestones'
  | 'weekly'
  | 'journal'
  | 'metrics';

// Validation constants synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  monthKeyPattern: /^[0-9]{4}-[0-9]{2}$/,
  displayNameMax: 120,
  emailMax: 200,
  photoUrlMax: 500,
  yearFocusWordMax: 48,
  yearIntentionMax: 300,
  focusCategoriesMax: 8,
  customCategoriesMax: 8,
  customCategoryLenMax: 48,
  goalTitleMax: 140,
  goalUnitMax: 32,
  goalNotesMax: 600,
  habitTitleMax: 100,
  habitScheduleMax: 60,
  milestoneTitleMax: 140,
  milestoneNoteMax: 400,
  planThemeMax: 120,
  planPhilosophyMax: 500,
  planFocusSummaryMax: 1000,
  monthFocusNoteMax: 700,
  monthActionStepsMax: 8,
  monthActionStepLenMax: 180,
  weeklyTextMax: 1000,
  weeklySnapshotMax: 1200,
  weeklyAdviceMax: 2000,
  highlightMaxItems: 5,
  highlightItemMax: 160,
  reflectionMax: 3000,
  metricLabelMax: 80,
  metricUnitMax: 24,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  yearFocusWord: string;
  yearIntention: string;
  theme: ThemeMode;
  starterSeeded: boolean;
  onboardingCompleted?: boolean;
  focusCategories?: Pillar[];
  customCategories?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Goal {
  id: string;
  ownerId: string;
  title: string;
  pillar: Pillar;
  customCategory?: string;
  quarter: GoalQuarter;
  status: GoalStatus;
  paceStatus?: PaceStatus;
  isQuantified?: boolean;
  currentValue: number;
  targetValue: number;
  unit: string;
  targetDate: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  ownerId: string;
  title: string;
  pillar: Pillar;
  customCategory?: string;
  targetDaysPerWeek: number;
  scheduleLabel: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HabitLog {
  id: string;
  ownerId: string;
  habitId: string;
  date: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Milestone {
  id: string;
  ownerId: string;
  title: string;
  date: string;
  quarter: Quarter;
  pillar: Pillar;
  customCategory?: string;
  completed: boolean;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuarterlyPlan {
  id: string;
  ownerId: string;
  quarter: Quarter;
  theme: string;
  philosophy: string;
  focusSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonthlyPlan {
  id: string;
  ownerId: string;
  monthKey: string; // YYYY-MM
  quarter: Quarter;
  theme: string;
  focusNote: string;
  actionSteps: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeeklyCheckin {
  id: string;
  ownerId: string;
  weekStart: string; // YYYY-MM-DD (Monday)
  overallStatus: PaceStatus;
  wins: string;
  blockers: string;
  nextWeekFocus: string;
  goalSnapshot: string;
  aiAdvice: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  ownerId: string;
  date: string;
  mood: number;
  energy: number;
  sleepHours: number;
  highlights: string[];
  reflection: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MetricLog {
  id: string;
  ownerId: string;
  category: MetricCategory;
  label: string;
  value: number;
  unit: string;
  date: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const PILLAR_META: Record<
  Pillar,
  {
    label: string;
    shortLabel: string;
    description: string;
    color: string;
    darkColor: string;
    dotClass: string;
    textClass: string;
    suggestedGoal: { title: string; targetValue: number; unit: string };
    suggestedMilestone: { title: string; date: string; note: string };
  }
> = {
  career: {
    label: 'Career & Craft',
    shortLabel: 'Career',
    description: 'Work mastery, leadership, promotions, or meaningful launches.',
    color: '#1D4ED8',
    darkColor: '#60A5FA',
    dotClass: 'bg-blue-700 dark:bg-blue-400',
    textClass: 'text-blue-700 dark:text-blue-400',
    suggestedGoal: { title: 'Ship 4 meaningful career milestones or portfolio projects', targetValue: 4, unit: 'projects' },
    suggestedMilestone: { title: 'Complete first major career deliverable', date: '2027-03-31', note: 'Share outcomes and gather feedback.' },
  },
  finance: {
    label: 'Money & Finance',
    shortLabel: 'Money',
    description: 'Savings, debt reduction, investing, and financial freedom.',
    color: '#B45309',
    darkColor: '#FBBF24',
    dotClass: 'bg-amber-700 dark:bg-amber-400',
    textClass: 'text-amber-700 dark:text-amber-400',
    suggestedGoal: { title: 'Build a 2027 savings & investment reserve', targetValue: 12000, unit: 'USD' },
    suggestedMilestone: { title: 'Q1 budget audit & automated savings check', date: '2027-02-28', note: 'Review recurring expenses and transfer pace.' },
  },
  health: {
    label: 'Health & Energy',
    shortLabel: 'Health',
    description: 'Fitness, nutrition, sleep, endurance, and mental clarity.',
    color: '#059669',
    darkColor: '#34D399',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    suggestedGoal: { title: 'Complete 150 intentional workouts across 2027', targetValue: 150, unit: 'sessions' },
    suggestedMilestone: { title: 'Hit 50-session spring fitness checkpoint', date: '2027-05-15', note: 'Reassess strength, energy, and recovery.' },
  },
  learning: {
    label: 'Learning & Growth',
    shortLabel: 'Learning',
    description: 'Reading, new languages, courses, certifications, and curiosity.',
    color: '#6D28D9',
    darkColor: '#A78BFA',
    dotClass: 'bg-violet-700 dark:bg-violet-400',
    textClass: 'text-violet-700 dark:text-violet-400',
    suggestedGoal: { title: 'Read 18 carefully chosen books in 2027', targetValue: 18, unit: 'books' },
    suggestedMilestone: { title: 'Finish first 6 books & write short takeaways', date: '2027-04-30', note: 'Capture ideas you want to apply.' },
  },
  creativity: {
    label: 'Creativity & Projects',
    shortLabel: 'Creativity',
    description: 'Writing, music, design, art, photography, or side projects.',
    color: '#0F766E',
    darkColor: '#2DD4BF',
    dotClass: 'bg-teal-700 dark:bg-teal-400',
    textClass: 'text-teal-700 dark:text-teal-400',
    suggestedGoal: { title: 'Publish or complete 12 creative pieces', targetValue: 12, unit: 'pieces' },
    suggestedMilestone: { title: 'Finish and share first quarterly creative piece', date: '2027-06-30', note: 'Focus on finishing rather than perfecting.' },
  },
  home: {
    label: 'Home & Environment',
    shortLabel: 'Home',
    description: 'Living space upgrades, decluttering, organization, and calm.',
    color: '#475569',
    darkColor: '#CBD5E1',
    dotClass: 'bg-slate-600 dark:bg-slate-300',
    textClass: 'text-slate-700 dark:text-slate-300',
    suggestedGoal: { title: 'Complete 6 home reset & improvement projects', targetValue: 6, unit: 'projects' },
    suggestedMilestone: { title: 'Declutter workspace and streamline storage', date: '2027-03-15', note: 'Make room for focused daily routines.' },
  },
  relationships: {
    label: 'Relationships & Family',
    shortLabel: 'Relationships',
    description: 'Family bonds, friendships, community, and quality time.',
    color: '#BE185D',
    darkColor: '#F472B6',
    dotClass: 'bg-pink-700 dark:bg-pink-400',
    textClass: 'text-pink-700 dark:text-pink-400',
    suggestedGoal: { title: 'Host or plan 12 dedicated gatherings or dinners', targetValue: 12, unit: 'moments' },
    suggestedMilestone: { title: 'Schedule mid-year family & friends retreat', date: '2027-07-18', note: 'Book dates early so everyone can protect the time.' },
  },
  fun: {
    label: 'Travel, Joy & Rest',
    shortLabel: 'Joy & Rest',
    description: 'Adventures, hobbies, unplugged time, and celebration.',
    color: '#C2410C',
    darkColor: '#FB923C',
    dotClass: 'bg-orange-700 dark:bg-orange-400',
    textClass: 'text-orange-700 dark:text-orange-400',
    suggestedGoal: { title: 'Take 20 genuinely unplugged rest or travel days', targetValue: 20, unit: 'days' },
    suggestedMilestone: { title: 'Plan and book autumn restorative getaway', date: '2027-09-20', note: 'Set boundaries away from screens.' },
  },
  custom: {
    label: 'Custom Focus Area',
    shortLabel: 'Custom',
    description: 'A personal focus area defined by you.',
    color: '#334155',
    darkColor: '#CBD5E1',
    dotClass: 'bg-slate-700 dark:bg-slate-300',
    textClass: 'text-slate-700 dark:text-slate-300',
    suggestedGoal: { title: 'Make meaningful progress this year', targetValue: 0, unit: '' },
    suggestedMilestone: { title: 'Complete first milestone check-in', date: '2027-03-31', note: 'Reflect and adjust as needed.' },
  },
};

export function getCategoryLabel(pillar: Pillar, customCategory?: string): string {
  if (pillar === 'custom' && customCategory && customCategory.trim().length > 0) {
    return customCategory.trim();
  }
  return PILLAR_META[pillar]?.shortLabel ?? 'Custom';
}

export function isGoalQuantified(goal: Pick<Goal, 'isQuantified' | 'targetValue'>): boolean {
  if (goal.isQuantified === false) return false;
  return goal.targetValue > 0;
}

export const PILLARS: Pillar[] = [
  'career',
  'finance',
  'health',
  'learning',
  'creativity',
  'home',
  'relationships',
  'fun',
];

export const QUARTERS: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
export const GOAL_QUARTERS: GoalQuarter[] = ['Annual', 'Q1', 'Q2', 'Q3', 'Q4'];

export const PACE_STATUS_META: Record<
  PaceStatus,
  { label: string; activeClass: string; textClass: string }
> = {
  ahead: {
    label: 'Ahead',
    activeClass: 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-500 dark:border-emerald-500 dark:text-[#0B0F17]',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  on_track: {
    label: 'On track',
    activeClass: 'bg-[#1D4ED8] border-[#1D4ED8] text-white dark:bg-[#3B82F6] dark:border-[#3B82F6]',
    textClass: 'text-blue-700 dark:text-blue-400',
  },
  off_track: {
    label: 'Off track',
    activeClass: 'bg-amber-700 border-amber-700 text-white dark:bg-amber-500 dark:border-amber-500 dark:text-[#0B0F17]',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
};

export const METRIC_CATEGORY_META: Record<MetricCategory, { label: string; color: string; darkColor: string; defaultUnit: string }> = {
  savings: { label: 'Savings', color: '#B45309', darkColor: '#FBBF24', defaultUnit: 'USD' },
  fitness: { label: 'Fitness', color: '#059669', darkColor: '#34D399', defaultUnit: 'km' },
  reading: { label: 'Reading', color: '#6D28D9', darkColor: '#A78BFA', defaultUnit: 'pages' },
  focus: { label: 'Deep Work', color: '#1D4ED8', darkColor: '#60A5FA', defaultUnit: 'hrs' },
  custom: { label: 'Custom', color: '#475569', darkColor: '#94A3B8', defaultUnit: 'pts' },
};

export const MOOD_LABELS: Record<number, string> = {
  1: 'Low',
  2: 'Tired',
  3: 'Steady',
  4: 'Good',
  5: 'Peak',
};

export const ENERGY_LABELS: Record<number, string> = {
  1: 'Drained',
  2: 'Subdued',
  3: 'Balanced',
  4: 'Focused',
  5: 'Charged',
};

export const MONTH_LABELS_2027 = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const FULL_MONTH_LABELS_2027 = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTH_KEYS_2027 = [
  '2027-01', '2027-02', '2027-03',
  '2027-04', '2027-05', '2027-06',
  '2027-07', '2027-08', '2027-09',
  '2027-10', '2027-11', '2027-12',
];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  return formatIsoDate(new Date());
}

export function getWeekStartIso(anchor: Date = new Date()): string {
  const copy = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return formatIsoDate(copy);
}

export function getQuarterFromMonthKey(monthKey: string): Quarter {
  const month = Number(monthKey.split('-')[1] ?? 1);
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

export function get2027TemporalStatus(now: Date = new Date()): {
  isBefore2027: boolean;
  isAfter2027: boolean;
  daysUntil2027: number;
  dayOfYear: number;
  totalDays: number;
  percentComplete: number;
  currentQuarter: Quarter;
  label: string;
  sublabel: string;
} {
  const start2027 = new Date(2027, 0, 1);
  const end2027 = new Date(2027, 11, 31);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 86_400_000;

  if (todayMidnight < start2027) {
    const daysUntil2027 = Math.ceil((start2027.getTime() - todayMidnight.getTime()) / msPerDay);
    return {
      isBefore2027: true,
      isAfter2027: false,
      daysUntil2027,
      dayOfYear: 0,
      totalDays: 365,
      percentComplete: 0,
      currentQuarter: 'Q1',
      label: `${daysUntil2027} ${daysUntil2027 === 1 ? 'day' : 'days'} until 2027`,
      sublabel: 'Pre-year planning window',
    };
  }

  if (todayMidnight > end2027) {
    return {
      isBefore2027: false,
      isAfter2027: true,
      daysUntil2027: 0,
      dayOfYear: 365,
      totalDays: 365,
      percentComplete: 100,
      currentQuarter: 'Q4',
      label: '2027 complete',
      sublabel: 'Annual archive & review',
    };
  }

  const dayOfYear = Math.floor((todayMidnight.getTime() - start2027.getTime()) / msPerDay) + 1;
  const percentComplete = Math.round((dayOfYear / 365) * 1000) / 10;
  const month = todayMidnight.getMonth();
  const currentQuarter: Quarter = month < 3 ? 'Q1' : month < 6 ? 'Q2' : month < 9 ? 'Q3' : 'Q4';

  return {
    isBefore2027: false,
    isAfter2027: false,
    daysUntil2027: 0,
    dayOfYear,
    totalDays: 365,
    percentComplete,
    currentQuarter,
    label: `Day ${dayOfYear} of 365`,
    sublabel: `${currentQuarter} 2027 · ${percentComplete.toFixed(1)}% elapsed`,
  };
}

export function getQuarterFromDate(dateStr: string): Quarter {
  const parts = dateStr.split('-');
  const month = Number(parts[1] ?? 1);
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

export function computeGoalProgress(goal: Goal): number {
  if (!isGoalQuantified(goal)) {
    return goal.status === 'completed' ? 100 : 0;
  }
  return Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
}

export function computeHabitStreak(habitId: string, logsByKey: Map<string, boolean>, anchorDate: Date = new Date()): number {
  let streak = 0;
  const cursor = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  const todayIso = formatIsoDate(cursor);
  if (!logsByKey.get(`${habitId}_${todayIso}`)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 400; i += 1) {
    const key = `${habitId}_${formatIsoDate(cursor)}`;
    if (logsByKey.get(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function getDaysDifferenceLabel(targetIso: string): string {
  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = targetIso.split('-').map(Number);
  if (!y || !m || !d) return targetIso;
  const targetMid = new Date(y, m - 1, d);
  const diff = Math.round((targetMid.getTime() - todayMid.getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 0) return `In ${diff}d`;
  return `${Math.abs(diff)}d ago`;
}

export function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getMonthKeyFromDate(iso: string): string {
  const match = /^([0-9]{4})-([0-9]{2})/.exec(iso);
  if (match) return `${match[1]}-${match[2]}`;
  return '2027-06';
}

export function getMonthEndDate(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return '2027-06-30';
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function formatTargetMonth(iso: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = iso.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return iso;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-US', { month: style, year: 'numeric' });
}
