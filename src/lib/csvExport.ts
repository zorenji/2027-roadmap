import { strToU8, zipSync } from 'fflate';
import {
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  MetricLog,
  Milestone,
  MonthlyPlan,
  PACE_STATUS_META,
  QuarterlyPlan,
  UserProfile,
  WeeklyCheckin,
  getCategoryLabel,
} from '../types/life';

export interface ExportData {
  profile: UserProfile | null;
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  milestones: Milestone[];
  quarterlyPlans: QuarterlyPlan[];
  monthlyPlans: MonthlyPlan[];
  weeklyCheckins: WeeklyCheckin[];
  journalEntries: JournalEntry[];
  metricLogs: MetricLog[];
}

type Cell = string | number | boolean | null | undefined;

function formatCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  // Spreadsheets run text starting with these characters as a formula, so a note
  // like "- rest more" would show as an error. A leading apostrophe keeps it text.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers: string[], rows: Cell[][]): string {
  // The byte order mark makes Excel read accents and emoji correctly.
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(formatCell).join(',') + '\r\n').join('');
}

function sortedBy<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b)));
}

/** Builds one CSV per section, keyed by file name. */
export function buildCsvFiles(data: ExportData): Record<string, string> {
  const { profile } = data;
  const habitTitles = new Map(data.habits.map((h) => [h.id, h.title]));

  return {
    'profile.csv': toCsv(
      ['Name', 'Email', 'Focus word', 'Intention', 'Focus areas'],
      profile
        ? [[
            profile.displayName,
            profile.email,
            profile.yearFocusWord,
            profile.yearIntention,
            [
              ...(profile.focusCategories ?? []).map((c) => getCategoryLabel(c)),
              ...(profile.customCategories ?? []),
            ].join('; '),
          ]]
        : []
    ),
    'goals.csv': toCsv(
      ['Goal', 'Area', 'Quarter', 'Status', 'Pace', 'Current', 'Target', 'Unit', 'Target date', 'Notes'],
      sortedBy(data.goals, (g) => g.targetDate).map((g) => [
        g.title,
        getCategoryLabel(g.pillar, g.customCategory),
        g.quarter,
        g.status,
        g.paceStatus ? PACE_STATUS_META[g.paceStatus].label : '',
        g.currentValue,
        g.targetValue,
        g.unit,
        g.targetDate,
        g.notes,
      ])
    ),
    'milestones.csv': toCsv(
      ['Milestone', 'Date', 'Quarter', 'Area', 'Completed', 'Note'],
      sortedBy(data.milestones, (m) => m.date).map((m) => [
        m.title,
        m.date,
        m.quarter,
        getCategoryLabel(m.pillar, m.customCategory),
        m.completed,
        m.note,
      ])
    ),
    'habits.csv': toCsv(
      ['Habit', 'Area', 'Days per week', 'Schedule', 'Active'],
      sortedBy(data.habits, (h) => h.title).map((h) => [
        h.title,
        getCategoryLabel(h.pillar, h.customCategory),
        h.targetDaysPerWeek,
        h.scheduleLabel,
        h.active,
      ])
    ),
    'habit-log.csv': toCsv(
      ['Date', 'Habit', 'Completed'],
      sortedBy(data.habitLogs, (l) => l.date).map((l) => [
        l.date,
        habitTitles.get(l.habitId) ?? '(deleted habit)',
        l.completed,
      ])
    ),
    'quarterly-roadmap.csv': toCsv(
      ['Quarter', 'Theme', 'Philosophy', 'Focus'],
      sortedBy(data.quarterlyPlans, (p) => p.quarter).map((p) => [p.quarter, p.theme, p.philosophy, p.focusSummary])
    ),
    'monthly-plans.csv': toCsv(
      ['Month', 'Quarter', 'Theme', 'Focus', 'Action steps'],
      sortedBy(data.monthlyPlans, (p) => p.monthKey).map((p) => [
        p.monthKey,
        p.quarter,
        p.theme,
        p.focusNote,
        p.actionSteps.join('\n'),
      ])
    ),
    'weekly-checkins.csv': toCsv(
      ['Week starting', 'Overall pace', 'Wins', 'Blockers', 'Next week focus', 'Goal summary', 'Adjustment notes'],
      sortedBy(data.weeklyCheckins, (c) => c.weekStart).map((c) => [
        c.weekStart,
        PACE_STATUS_META[c.overallStatus].label,
        c.wins,
        c.blockers,
        c.nextWeekFocus,
        c.goalSnapshot,
        c.aiAdvice,
      ])
    ),
    'journal.csv': toCsv(
      ['Date', 'Mood', 'Energy', 'Sleep hours', 'Highlights', 'Reflection'],
      sortedBy(data.journalEntries, (e) => e.date).map((e) => [
        e.date,
        e.mood,
        e.energy,
        e.sleepHours,
        e.highlights.join('\n'),
        e.reflection,
      ])
    ),
    'metrics.csv': toCsv(
      ['Date', 'Metric', 'Category', 'Value', 'Unit'],
      sortedBy(data.metricLogs, (m) => m.date).map((m) => [m.date, m.label, m.category, m.value, m.unit])
    ),
  };
}

export function buildExportZip(data: ExportData): Uint8Array<ArrayBuffer> {
  const files = Object.entries(buildCsvFiles(data)).map(([name, csv]) => [name, strToU8(csv)]);
  return new Uint8Array(zipSync(Object.fromEntries(files)));
}
