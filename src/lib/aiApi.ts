import { Goal, Milestone, PaceStatus } from '../types/life';

export interface GeneratedRoadmapResponse {
  quarters: Array<{
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    theme: string;
    philosophy: string;
    focusSummary: string;
  }>;
  milestoneAssignments: Array<{
    milestoneId: string;
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    suggestedDate: string;
  }>;
  months: Array<{
    monthKey: string;
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    theme: string;
    focusNote: string;
    actionSteps: string[];
  }>;
}

function assertOnline(action: string): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(`You're offline. Reconnect to the internet to ${action}.`);
  }
}

export async function generateAnnualRoadmap(payload: {
  yearFocusWord: string;
  yearIntention: string;
  focusCategories: string[];
  goals: Array<Pick<Goal, 'id' | 'title' | 'pillar' | 'quarter' | 'currentValue' | 'targetValue' | 'unit'>>;
  milestones: Array<Pick<Milestone, 'id' | 'title' | 'pillar' | 'quarter' | 'date' | 'note'>>;
}): Promise<GeneratedRoadmapResponse> {
  assertOnline('generate your 2027 roadmap');
  const response = await fetch('/api/roadmap/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as GeneratedRoadmapResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Could not generate your 2027 roadmap. Please try again.');
  }
  return data;
}

export interface GeneratedMilestoneSuggestion {
  goalKey: string;
  pillar: string;
  customCategory?: string;
  title: string;
  date: string;
  note: string;
}

export async function generateMilestonesFromGoals(payload: {
  yearFocusWord?: string;
  yearIntention?: string;
  goals: Array<{
    key: string;
    title: string;
    pillar: string;
    customCategory?: string;
    targetValue?: number | null;
    unit?: string;
    quarter?: string;
    targetDate?: string;
  }>;
}): Promise<GeneratedMilestoneSuggestion[]> {
  assertOnline('generate milestones from your goals');
  const response = await fetch('/api/milestones/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    milestones?: GeneratedMilestoneSuggestion[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || 'Could not generate milestones from your goals. Please try again.');
  }
  return Array.isArray(data.milestones) ? data.milestones : [];
}

export async function generateWeeklyReview(payload: {
  weekStart: string;
  overallStatus: PaceStatus;
  goals: Array<{ title: string; paceStatus: PaceStatus; progressPct: number }>;
  wins: string;
  blockers: string;
  nextWeekFocus: string;
}): Promise<string> {
  assertOnline('generate weekly adjustments');
  const response = await fetch('/api/weekly/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as { advice?: string; error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Could not generate weekly adjustments. Please try again.');
  }
  return data.advice ?? '';
}
