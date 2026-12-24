import { useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Activity,
  BookOpen,
  Calendar,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  Target,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  OnboardingGoalDraft,
  OnboardingMilestoneDraft,
  applyGeneratedRoadmap,
  createGoal,
  createHabit,
  createMetricLog,
  createMilestone,
  createMilestonesBatch,
  deleteGoal,
  deleteHabit,
  deleteJournalEntry,
  deleteMetricLog,
  deleteMilestone,
  ensureUserProfile,
  saveJournalEntry,
  saveMonthlyPlan,
  saveOnboardingSetup,
  saveQuarterlyPlan,
  saveWeeklyCheckin,
  toggleGoalStatus,
  toggleHabitLog,
  toggleMilestoneComplete,
  updateGoal,
  updateGoalPaceStatus,
  updateGoalProgress,
  updateHabit,
  updateMilestone,
  updateUserPreferences,
} from './lib/dataService';
import { generateAnnualRoadmap } from './lib/aiApi';
import {
  AppView,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  MetricLog,
  Milestone,
  MonthlyPlan,
  Pillar,
  Quarter,
  QuarterlyPlan,
  ThemeMode,
  UserProfile,
  WeeklyCheckin,
  get2027TemporalStatus,
} from './types/life';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingWizard } from './components/OnboardingWizard';
import { OverviewView } from './components/OverviewView';
import { RoadmapView } from './components/RoadmapView';
import { MonthlyView } from './components/MonthlyView';
import { GoalsView } from './components/GoalsView';
import { HabitsView } from './components/HabitsView';
import { MilestonesView } from './components/MilestonesView';
import { WeeklyCheckinView } from './components/WeeklyCheckinView';
import { JournalView } from './components/JournalView';
import { MetricsView } from './components/MetricsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'roadmap', label: 'Roadmap', icon: Compass },
  { id: 'monthly', label: 'Monthly', icon: CalendarRange },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'habits', label: 'Habits', icon: CheckSquare },
  { id: 'milestones', label: 'Timeline', icon: Calendar },
  { id: 'weekly', label: 'Weekly Check-in', icon: ClipboardCheck },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'metrics', label: 'Metrics', icon: Activity },
];

const VIEW_LABELS: Record<AppView, string> = {
  overview: 'Overview',
  roadmap: 'Quarterly Roadmap',
  monthly: 'Monthly Overview',
  goals: 'Goals & OKRs',
  habits: 'Habits & Streaks',
  milestones: '2027 Timeline',
  weekly: 'Weekly Check-in',
  journal: 'Journal',
  metrics: 'Life Metrics',
};

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('horizon_2027_theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function HorizonWorkspace() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [quarterlyPlans, setQuarterlyPlans] = useState<QuarterlyPlan[]>([]);
  const [monthlyPlans, setMonthlyPlans] = useState<MonthlyPlan[]>([]);
  const [weeklyCheckins, setWeeklyCheckins] = useState<WeeklyCheckin[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [metricLogs, setMetricLogs] = useState<MetricLog[]>([]);

  const [activeView, setActiveView] = useState<AppView>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const temporal = useMemo(() => get2027TemporalStatus(new Date()), []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('horizon_2027_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileLoaded(false);
        setShowOnboarding(false);
        setGoals([]);
        setHabits([]);
        setHabitLogs([]);
        setMilestones([]);
        setQuarterlyPlans([]);
        setMonthlyPlans([]);
        setWeeklyCheckins([]);
        setJournalEntries([]);
        setMetricLogs([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !user || !uid) return;

    let cancelled = false;
    setDataLoading(true);
    setProfileLoaded(false);

    void ensureUserProfile(user, theme)
      .then((loaded) => {
        if (cancelled) return;
        setProfile(loaded);
        setProfileLoaded(true);
        if (loaded.theme === 'dark' || loaded.theme === 'light') {
          setTheme(loaded.theme);
        }
        if (!loaded.onboardingCompleted) {
          setShowOnboarding(true);
        }
      })
      .catch((err) => {
        console.error(err);
        setProfileLoaded(true);
      });

    const unsubscribers: Array<() => void> = [];

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'goals'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setGoals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Goal, 'id'>) })));
          setDataLoading(false);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'goals')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'habits'), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          setHabits(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Habit, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'habits')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'habitLogs'), where('ownerId', '==', uid), limit(1500)),
        (snap) => {
          setHabitLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HabitLog, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'habitLogs')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'milestones'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setMilestones(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Milestone, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'milestones')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'quarterlyPlans'), where('ownerId', '==', uid), limit(12)),
        (snap) => {
          setQuarterlyPlans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuarterlyPlan, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'quarterlyPlans')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'monthlyPlans'), where('ownerId', '==', uid), limit(24)),
        (snap) => {
          setMonthlyPlans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyPlan, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'monthlyPlans')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'weeklyCheckins'), where('ownerId', '==', uid), limit(80)),
        (snap) => {
          setWeeklyCheckins(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WeeklyCheckin, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'weeklyCheckins')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'journalEntries'), where('ownerId', '==', uid), limit(180)),
        (snap) => {
          setJournalEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'journalEntries')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'metricLogs'), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          setMetricLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MetricLog, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'metricLogs')
      )
    );

    return () => {
      cancelled = true;
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [authReady, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in could not be completed. Please try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (uid) {
      void updateUserPreferences(uid, { theme: next }).catch((err) => console.error(err));
    }
  };

  const handleSaveIntention = async (yearFocusWord: string, yearIntention: string) => {
    if (!uid) return;
    await updateUserPreferences(uid, { yearFocusWord, yearIntention });
    setProfile((prev) => (prev ? { ...prev, yearFocusWord, yearIntention } : prev));
  };

  const handleGenerateRoadmapFromLive = async () => {
    if (!uid) return;
    setGeneratingRoadmap(true);
    setGenerationError(null);
    try {
      const generated = await generateAnnualRoadmap({
        yearFocusWord: profile?.yearFocusWord || 'Clarity',
        yearIntention: profile?.yearIntention || '',
        focusCategories: [
          ...(profile?.focusCategories ?? []).filter((c) => c !== 'custom'),
          ...(profile?.customCategories ?? []),
        ],
        goals: goals.map((g) => ({
          id: g.id,
          title: g.title,
          pillar: g.pillar,
          quarter: g.quarter,
          currentValue: g.currentValue,
          targetValue: g.targetValue,
          unit: g.unit,
        })),
        milestones: milestones.map((m) => ({
          id: m.id,
          title: m.title,
          pillar: m.pillar,
          quarter: m.quarter,
          date: m.date,
          note: m.note,
        })),
      });
      await applyGeneratedRoadmap(uid, generated, quarterlyPlans, monthlyPlans, milestones);
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Unable to generate roadmap right now.');
    } finally {
      setGeneratingRoadmap(false);
    }
  };

  const handleCompleteOnboarding = async (
    payload: {
      focusCategories: Pillar[];
      customCategories: string[];
      yearFocusWord: string;
      yearIntention: string;
      goals: OnboardingGoalDraft[];
      milestones: OnboardingMilestoneDraft[];
    },
    generateAi: boolean
  ) => {
    if (!uid) return;
    const { savedGoals, savedMilestones } = await saveOnboardingSetup(uid, payload);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            focusCategories: payload.focusCategories,
            customCategories: payload.customCategories,
            yearFocusWord: payload.yearFocusWord,
            yearIntention: payload.yearIntention,
            onboardingCompleted: true,
            starterSeeded: true,
          }
        : prev
    );

    if (generateAi) {
      setGeneratingRoadmap(true);
      setGenerationError(null);
      try {
        const generated = await generateAnnualRoadmap({
          yearFocusWord: payload.yearFocusWord,
          yearIntention: payload.yearIntention,
          focusCategories: [...payload.focusCategories, ...payload.customCategories],
          goals: [...goals, ...savedGoals].map((g) => ({
            id: g.id,
            title: g.title,
            pillar: g.pillar,
            quarter: g.quarter,
            currentValue: g.currentValue,
            targetValue: g.targetValue,
            unit: g.unit,
          })),
          milestones: [...milestones, ...savedMilestones].map((m) => ({
            id: m.id,
            title: m.title,
            pillar: m.pillar,
            quarter: m.quarter,
            date: m.date,
            note: m.note,
          })),
        });
        await applyGeneratedRoadmap(uid, generated, quarterlyPlans, monthlyPlans, [
          ...milestones,
          ...savedMilestones,
        ]);
        setActiveView('roadmap');
      } catch (err) {
        setGenerationError(err instanceof Error ? err.message : 'Roadmap generation failed.');
        setActiveView('roadmap');
      } finally {
        setGeneratingRoadmap(false);
      }
    } else {
      setActiveView('overview');
    }
    setShowOnboarding(false);
  };

  const handleSkipOnboarding = async () => {
    if (!uid) return;
    await updateUserPreferences(uid, { onboardingCompleted: true });
    setProfile((prev) => (prev ? { ...prev, onboardingCompleted: true } : prev));
    setShowOnboarding(false);
  };

  const handleNavClick = (view: AppView) => {
    setActiveView(view);
    setSidebarOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0F17]">
        <p className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Horizon 2027
        </p>
      </div>
    );
  }

  if (!user || !uid) {
    return (
      <AuthGate
        onSignIn={handleSignIn}
        error={authError}
        loading={authLoading}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (profileLoaded && showOnboarding) {
    return (
      <OnboardingWizard
        initialCategories={profile?.focusCategories}
        initialCustomCategories={profile?.customCategories}
        initialFocusWord={profile?.yearFocusWord}
        initialIntention={profile?.yearIntention}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-4">
      <div className="overflow-y-auto">
        <div className="flex items-center justify-between px-2.5 pt-1 pb-5">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap cursor-pointer"
          >
            Horizon 2027
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="space-y-0.5" aria-label="Workspace navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#60A5FA]'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-3 pt-5 border-t border-[#E4E7EC] dark:border-[#1E293B]">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">Year 2027</span>
            <span className="font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
              {temporal.isBefore2027 ? `T−${temporal.daysUntil2027}d` : `${temporal.percentComplete.toFixed(0)}%`}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#1E293B] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1D4ED8] dark:bg-[#60A5FA] origin-left"
              style={{ transform: `scaleX(${Math.max(0.02, temporal.percentComplete / 100)})` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {temporal.label}
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-[#E4E7EC] dark:border-[#1E293B] space-y-1 shrink-0">
        <PWAInstallButton />
        <button
          type="button"
          onClick={() => {
            setShowOnboarding(true);
            setSidebarOpen(false);
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>2027 Setup Wizard</span>
        </button>

        <button
          type="button"
          onClick={handleToggleTheme}
          className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</span>
        </button>

        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#E4E7EC] dark:border-[#334155]"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {user.displayName || 'Member'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] flex">
      <aside className="hidden lg:block w-[248px] shrink-0 bg-white dark:bg-[#111827] border-r border-[#E4E7EC] dark:border-[#1E293B] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40 dark:bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 w-[264px] max-w-[82vw] h-full bg-white dark:bg-[#111827] border-r border-[#E4E7EC] dark:border-[#1E293B]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-[#F7F8FA]/90 dark:bg-[#0B0F17]/90 backdrop-blur-sm border-b border-[#E4E7EC] dark:border-[#1E293B]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">Horizon 2027</span>
              <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">/</span>
              <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap truncate">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
              {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {dataLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-[220px] rounded-xl bg-[#E2E8F0]/70 dark:bg-[#1E293B]/60" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-[#E2E8F0]/70 dark:bg-[#1E293B]/60" />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-[#E2E8F0]/70 dark:bg-[#1E293B]/60" />
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  profile={profile}
                  goals={goals}
                  habits={habits}
                  habitLogs={habitLogs}
                  milestones={milestones}
                  journalEntries={journalEntries}
                  theme={theme}
                  onNavigate={setActiveView}
                  onToggleHabit={(habit, dateStr, current) =>
                    toggleHabitLog(uid, habit, dateStr, current)
                  }
                  onSeedStarter={async () => {
                    setShowOnboarding(true);
                  }}
                  onSaveIntention={handleSaveIntention}
                  seeding={false}
                />
              )}

              {activeView === 'roadmap' && (
                <RoadmapView
                  quarterlyPlans={quarterlyPlans}
                  goals={goals}
                  milestones={milestones}
                  generating={generatingRoadmap}
                  generationError={generationError}
                  onGenerateRoadmap={handleGenerateRoadmapFromLive}
                  onSaveQuarter={(quarter, input, exists) =>
                    saveQuarterlyPlan(uid, quarter, input, exists)
                  }
                  onMoveMilestoneQuarter={(ms, nextQuarter: Quarter) =>
                    updateMilestone(ms.id, { quarter: nextQuarter })
                  }
                  onToggleMilestone={(ms) => toggleMilestoneComplete(ms)}
                />
              )}

              {activeView === 'monthly' && (
                <MonthlyView
                  monthlyPlans={monthlyPlans}
                  quarterlyPlans={quarterlyPlans}
                  milestones={milestones}
                  generating={generatingRoadmap}
                  generationError={generationError}
                  onGenerateRoadmap={handleGenerateRoadmapFromLive}
                  onSaveMonth={(monthKey, quarter, input, exists) =>
                    saveMonthlyPlan(uid, monthKey, quarter, input, exists)
                  }
                />
              )}

              {activeView === 'goals' && (
                <GoalsView
                  goals={goals}
                  customCategories={profile?.customCategories}
                  onCreate={async (input) => {
                    await createGoal(uid, input);
                  }}
                  onUpdate={(goalId, input) => updateGoal(goalId, input)}
                  onUpdateProgress={(goal, nextVal) => updateGoalProgress(goal, nextVal)}
                  onToggleStatus={(goal) => toggleGoalStatus(goal)}
                  onDelete={(goalId) => deleteGoal(goalId)}
                />
              )}

              {activeView === 'habits' && (
                <HabitsView
                  habits={habits}
                  habitLogs={habitLogs}
                  customCategories={profile?.customCategories}
                  onCreate={(input) => createHabit(uid, input)}
                  onUpdate={(habitId, input) => updateHabit(habitId, input)}
                  onDelete={(habitId) => deleteHabit(habitId)}
                  onToggleLog={(habit, dateStr, current) =>
                    toggleHabitLog(uid, habit, dateStr, current)
                  }
                />
              )}

              {activeView === 'milestones' && (
                <MilestonesView
                  milestones={milestones}
                  goals={goals}
                  yearFocusWord={profile?.yearFocusWord}
                  yearIntention={profile?.yearIntention}
                  customCategories={profile?.customCategories}
                  onCreate={async (input) => {
                    await createMilestone(uid, input);
                  }}
                  onCreateBatch={(items) => createMilestonesBatch(uid, items)}
                  onUpdate={(milestoneId, input) => updateMilestone(milestoneId, input)}
                  onToggleComplete={(ms) => toggleMilestoneComplete(ms)}
                  onDelete={(milestoneId) => deleteMilestone(milestoneId)}
                />
              )}

              {activeView === 'weekly' && (
                <WeeklyCheckinView
                  goals={goals}
                  checkins={weeklyCheckins}
                  onUpdateGoalPace={(goalId, status) => updateGoalPaceStatus(goalId, status)}
                  onSaveCheckin={(input, exists) => saveWeeklyCheckin(uid, input, exists)}
                />
              )}

              {activeView === 'journal' && (
                <JournalView
                  entries={journalEntries}
                  theme={theme}
                  onSave={(input, isExisting) => saveJournalEntry(uid, input, isExisting)}
                  onDelete={(entryId) => deleteJournalEntry(entryId)}
                />
              )}

              {activeView === 'metrics' && (
                <MetricsView
                  logs={metricLogs}
                  theme={theme}
                  onCreate={(input) => createMetricLog(uid, input)}
                  onDelete={(id) => deleteMetricLog(id)}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HorizonWorkspace />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
