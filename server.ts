import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const CLAUDE_MODEL = 'claude-opus-5-6';

// Resolves credentials from ANTHROPIC_API_KEY, or from an `ant auth login` profile.
const anthropic = new Anthropic();

/** An AI failure whose message is safe to show in the app. */
class AiResponseError extends Error {}

/** Asks Claude for a reply matching `schema` and returns the parsed JSON. */
async function generateJson<T>(options: {
  system: string;
  prompt: string;
  effort: 'low' | 'medium' | 'high';
  schema: Record<string, unknown>;
}): Promise<T> {
  const response = await anthropic.beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    system: options.system,
    messages: [{ role: 'user', content: options.prompt }],
    output_config: {
      effort: options.effort,
      format: { type: 'json_schema', schema: options.schema },
    },
    // If a safety classifier declines the request, retry it on another Claude model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });

  if (response.stop_reason === 'refusal') {
    throw new AiResponseError('Claude could not help with this request. Try rewording your entries.');
  }
  // Any other stop reason (e.g. max_tokens, schema_enforcement_failed) means the JSON is unusable.
  const text = response.content.findLast((block) => block.type === 'text')?.text;
  if (response.stop_reason !== 'end_turn' || !text) {
    console.error(`Claude returned no usable output (stop_reason: ${response.stop_reason})`);
    throw new AiResponseError('Claude returned an incomplete response. Please try again.');
  }
  return JSON.parse(text) as T;
}

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const VALID_QUARTERS = new Set(['Q1', 'Q2', 'Q3', 'Q4']);
const VALID_MONTH_KEYS = [
  '2027-01', '2027-02', '2027-03',
  '2027-04', '2027-05', '2027-06',
  '2027-07', '2027-08', '2027-09',
  '2027-10', '2027-11', '2027-12',
];

function quarterForMonthKey(monthKey: string): string {
  const m = Number(monthKey.split('-')[1] || 1);
  if (m <= 3) return 'Q1';
  if (m <= 6) return 'Q2';
  if (m <= 9) return 'Q3';
  return 'Q4';
}

function extractErrorMessage(error: unknown): { status: number; message: string } {
  if (error instanceof AiResponseError) {
    return { status: 502, message: error.message };
  }
  if (error instanceof Anthropic.CredentialsError) {
    return {
      status: 503,
      message: 'Claude is not set up yet. Add ANTHROPIC_API_KEY to the .env file on the server and restart it.',
    };
  }
  // Details go to the server log only; the browser gets a readable summary.
  console.error('Claude request failed:', error);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return {
      status: 503,
      message: 'Claude API credentials were rejected. Check ANTHROPIC_API_KEY on the server.',
    };
  }
  if (error instanceof Anthropic.RateLimitError) {
    return { status: 429, message: 'Claude API rate limit reached. Please try again shortly.' };
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return { status: 502, message: 'Could not reach the Claude API. Please try again.' };
  }
  return { status: 500, message: 'Unable to generate a response right now. Please try again.' };
}

const app = express();
app.use(express.json({ limit: '256kb' }));

app.post('/api/roadmap/generate', async (req, res) => {
  const body = (req.body ?? {}) as {
    yearFocusWord?: string;
    yearIntention?: string;
    focusCategories?: string[];
    goals?: Array<{
      id?: string;
      title?: string;
      pillar?: string;
      quarter?: string;
      currentValue?: number;
      targetValue?: number;
      unit?: string;
    }>;
    milestones?: Array<{
      id?: string;
      title?: string;
      pillar?: string;
      quarter?: string;
      date?: string;
      note?: string;
    }>;
  };

  const goals = Array.isArray(body.goals) ? body.goals.slice(0, 30) : [];
  const milestones = Array.isArray(body.milestones) ? body.milestones.slice(0, 40) : [];
  const categories = Array.isArray(body.focusCategories) ? body.focusCategories.slice(0, 16) : [];

  const prompt = [
    `Create an inspiring, grounded, practical 2027 annual roadmap for a personal life tracker.`,
    `Annual Focus Word: ${clampStr(body.yearFocusWord, 48) || 'Clarity'}`,
    `Annual Intention: ${clampStr(body.yearIntention, 300) || 'Build steady progress across key life areas.'}`,
    `Focus Categories: ${categories.join(', ') || 'health, career, finance, learning, relationships'}`,
    ``,
    `User Goals:`,
    goals.length > 0
      ? goals
          .map((g, i) => {
            const target = Number(g.targetValue ?? 0);
            const unit = clampStr(g.unit, 32);
            const targetDesc =
              target > 0
                ? `Target: ${target}${unit ? ` ${unit}` : ''}, Current: ${g.currentValue ?? 0}`
                : 'Qualitative goal';
            return `${i + 1}. [${g.pillar || 'general'}] ${clampStr(g.title, 140)} (${targetDesc}, Horizon: ${g.quarter || 'Annual'})`;
          })
          .join('\n')
      : 'None specified yet — craft balanced themes supporting the selected focus categories.',
    ``,
    `User Milestones (with exact IDs to preserve and distribute sensibly across Q1-Q4 2027):`,
    milestones.length > 0
      ? milestones
          .map(
            (m) =>
              `- id="${clampStr(m.id, 128)}" | [${m.pillar || 'general'}] ${clampStr(m.title, 140)} | currentDate=${clampStr(m.date, 10) || '2027-03-31'} | note=${clampStr(m.note, 200)}`
          )
          .join('\n')
      : 'No explicit milestones provided yet.',
    ``,
    `Instructions:`,
    `1. Create exactly 4 quarters (Q1, Q2, Q3, Q4) with a crisp 2-5 word theme, a warm 1-2 sentence personal philosophy, and a concise focusSummary explaining how the quarter's milestones build toward end-of-year goals.`,
    `2. In milestoneAssignments, include each provided milestone ID exactly once, assigning it to Q1, Q2, Q3, or Q4 and a realistic YYYY-MM-DD date in 2027 that balances workload across the year.`,
    `3. Create all 12 months of 2027 (2027-01 through 2027-12). For each month, provide a crisp theme, a brief focusNote tying back to that quarter's milestones, and 3 to 5 concrete, editable actionSteps.`,
  ].join('\n');

  try {
    const parsed = await generateJson<{
      quarters?: Array<{ quarter?: string; theme?: string; philosophy?: string; focusSummary?: string }>;
      milestoneAssignments?: Array<{ milestoneId?: string; quarter?: string; suggestedDate?: string }>;
      months?: Array<{
        monthKey?: string;
        quarter?: string;
        theme?: string;
        focusNote?: string;
        actionSteps?: string[];
      }>;
    }>({
      system:
        'You are a thoughtful, practical life planning coach. Write in clear, calm, natural human prose — no hype, no corporate buzzwords, no emojis. Keep themes concise and philosophies grounded and actionable.',
      prompt,
      effort: 'medium',
      schema: {
        type: 'object',
        properties: {
          quarters: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                quarter: { type: 'string', enum: ['Q1', 'Q2', 'Q3', 'Q4'] },
                theme: { type: 'string' },
                philosophy: { type: 'string' },
                focusSummary: { type: 'string' },
              },
              required: ['quarter', 'theme', 'philosophy', 'focusSummary'],
              additionalProperties: false,
            },
          },
          milestoneAssignments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                milestoneId: { type: 'string' },
                quarter: { type: 'string', enum: ['Q1', 'Q2', 'Q3', 'Q4'] },
                suggestedDate: { type: 'string' },
              },
              required: ['milestoneId', 'quarter', 'suggestedDate'],
              additionalProperties: false,
            },
          },
          months: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                monthKey: { type: 'string' },
                quarter: { type: 'string', enum: ['Q1', 'Q2', 'Q3', 'Q4'] },
                theme: { type: 'string' },
                focusNote: { type: 'string' },
                actionSteps: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['monthKey', 'quarter', 'theme', 'focusNote', 'actionSteps'],
              additionalProperties: false,
            },
          },
        },
        required: ['quarters', 'milestoneAssignments', 'months'],
        additionalProperties: false,
      },
    });

    const sanitizedQuarters = ['Q1', 'Q2', 'Q3', 'Q4'].map((q) => {
      const found = (parsed.quarters ?? []).find((item) => item.quarter === q);
      return {
        quarter: q,
        theme: clampStr(found?.theme, 120) || `${q} Focus`,
        philosophy: clampStr(found?.philosophy, 500),
        focusSummary: clampStr(found?.focusSummary, 1000),
      };
    });

    const sanitizedMonths = VALID_MONTH_KEYS.map((mk) => {
      const found = (parsed.months ?? []).find((item) => item.monthKey === mk);
      const q = VALID_QUARTERS.has(String(found?.quarter)) ? String(found?.quarter) : quarterForMonthKey(mk);
      const steps = Array.isArray(found?.actionSteps)
        ? found.actionSteps
            .map((s) => clampStr(s, 180))
            .filter((s) => s.length > 0)
            .slice(0, 8)
        : [];
      return {
        monthKey: mk,
        quarter: q,
        theme: clampStr(found?.theme, 120) || `Month ${mk}`,
        focusNote: clampStr(found?.focusNote, 700),
        actionSteps: steps,
      };
    });

    const validMilestoneIds = new Set(milestones.map((m) => clampStr(m.id, 128)).filter(Boolean));
    const dateRegex = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
    const sanitizedAssignments = (parsed.milestoneAssignments ?? [])
      .filter((a) => a.milestoneId && validMilestoneIds.has(a.milestoneId))
      .map((a) => ({
        milestoneId: clampStr(a.milestoneId, 128),
        quarter: VALID_QUARTERS.has(String(a.quarter)) ? String(a.quarter) : 'Q1',
        suggestedDate: dateRegex.test(String(a.suggestedDate)) ? String(a.suggestedDate) : '2027-03-31',
      }));

    res.json({
      quarters: sanitizedQuarters,
      milestoneAssignments: sanitizedAssignments,
      months: sanitizedMonths,
    });
  } catch (error) {
    const info = extractErrorMessage(error);
    res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/milestones/generate', async (req, res) => {
  const body = (req.body ?? {}) as {
    yearFocusWord?: string;
    yearIntention?: string;
    goals?: Array<{
      key?: string;
      title?: string;
      pillar?: string;
      customCategory?: string;
      targetValue?: number | null;
      unit?: string;
      quarter?: string;
      targetDate?: string;
    }>;
  };

  const rawGoals = Array.isArray(body.goals) ? body.goals.slice(0, 24) : [];
  const goals = rawGoals
    .map((g, idx) => ({
      key: clampStr(g.key, 128) || `goal_${idx}`,
      title: clampStr(g.title, 140),
      pillar: clampStr(g.pillar, 32) || 'custom',
      customCategory: clampStr(g.customCategory, 48),
      targetValue: g.targetValue !== null && g.targetValue !== undefined ? Number(g.targetValue) : 0,
      unit: clampStr(g.unit, 32),
      quarter: clampStr(g.quarter, 12) || 'Annual',
      targetDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(g.targetDate))
        ? String(g.targetDate)
        : '2027-12-31',
    }))
    .filter((g) => g.title.length > 0);

  if (goals.length === 0) {
    res.status(400).json({ error: 'Please add at least one goal before generating milestones.' });
    return;
  }

  const prompt = [
    `Create realistic, editable 2027 milestone checkpoints based strictly on the user's goals below.`,
    `Annual Focus Word: ${clampStr(body.yearFocusWord, 48) || 'Clarity'}`,
    `Annual Intention: ${clampStr(body.yearIntention, 300) || 'Build steady momentum in 2027.'}`,
    ``,
    `Goals:`,
    goals
      .map((g, i) => {
        const category = g.pillar === 'custom' && g.customCategory ? g.customCategory : g.pillar;
        const targetDesc =
          g.targetValue > 0 && !Number.isNaN(g.targetValue)
            ? `Target: ${g.targetValue}${g.unit ? ` ${g.unit}` : ''}`
            : 'Qualitative goal';
        return `${i + 1}. key="${g.key}" | [${category}] ${g.title} (${targetDesc}, Horizon: ${g.quarter}, TargetDate: ${g.targetDate})`;
      })
      .join('\n'),
    ``,
    `Instructions:`,
    `- Ensure every goal listed above receives at least 1 tailored milestone checkpoint so no goal is left blank.`,
    `- Generate as many or as few checkpoints as genuinely needed to achieve each specific goal. Simple goals may need just 1 or 2 checkpoints; ambitious year-long goals may benefit from 3 to 5 progressive checkpoints.`,
    `- Do NOT force the same number of milestones per goal. Choose the count that makes practical sense for each goal.`,
    `- Preserve the exact goalKey string from the list above on every milestone.`,
    `- Every date MUST be a valid YYYY-MM-DD date in 2027 that respects the goal's Horizon (Q1: Jan-Mar, Q2: Apr-Jun, Q3: Jul-Sep, Q4: Oct-Dec, Annual: paced thoughtfully across 2027 up to the targetDate).`,
    `- Keep each title crisp and action-oriented (under 90 chars). Keep each note concise (1 short sentence of practical guidance, no fluff).`,
    `- No hype, no corporate jargon, no emojis.`,
  ].join('\n');

  try {
    const parsed = await generateJson<{
      milestones?: Array<{ goalKey?: string; title?: string; date?: string; note?: string }>;
    }>({
      system:
        'You are a practical personal planning coach. Break each goal into only the natural checkpoints needed to reach it — concise, grounded, realistic, and sequenced across 2027.',
      prompt,
      effort: 'medium',
      schema: {
        type: 'object',
        properties: {
          milestones: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                goalKey: { type: 'string' },
                title: { type: 'string' },
                date: { type: 'string' },
                note: { type: 'string' },
              },
              required: ['goalKey', 'title', 'date', 'note'],
              additionalProperties: false,
            },
          },
        },
        required: ['milestones'],
        additionalProperties: false,
      },
    });

    const goalByKey = new Map(goals.map((g) => [g.key, g]));
    const dateRegex = /^2027-[0-9]{2}-[0-9]{2}$/;
    const sanitized = (Array.isArray(parsed.milestones) ? parsed.milestones : [])
      .map((m) => {
        const key = clampStr(m.goalKey, 128);
        const goal = goalByKey.get(key);
        const title = clampStr(m.title, 140);
        if (!goal || !title) return null;
        const rawDate = clampStr(m.date, 10);
        const date = dateRegex.test(rawDate)
          ? rawDate
          : goal.targetDate.startsWith('2027-')
          ? goal.targetDate
          : '2027-06-30';
        return {
          goalKey: goal.key,
          pillar: goal.pillar,
          customCategory: goal.pillar === 'custom' ? goal.customCategory : '',
          title,
          date,
          note: clampStr(m.note, 400),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, 60);

    res.json({ milestones: sanitized });
  } catch (error) {
    const info = extractErrorMessage(error);
    res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/weekly/review', async (req, res) => {
  const body = (req.body ?? {}) as {
    weekStart?: string;
    overallStatus?: string;
    goals?: Array<{ title?: string; paceStatus?: string; progressPct?: number }>;
    wins?: string;
    blockers?: string;
    nextWeekFocus?: string;
  };

  const goalsList = Array.isArray(body.goals) ? body.goals.slice(0, 25) : [];
  const prompt = [
    `Review this user's weekly 2027 check-in and give concise, practical, encouraging adjustments.`,
    `Week of: ${clampStr(body.weekStart, 10) || 'current week'}`,
    `Overall Status: ${clampStr(body.overallStatus, 20) || 'on_track'}`,
    `Goal Pace Summary:`,
    goalsList.length > 0
      ? goalsList.map((g) => `- ${clampStr(g.title, 120)}: ${g.paceStatus || 'on_track'} (${g.progressPct ?? 0}%)`).join('\n')
      : 'No active goals provided.',
    `Wins this week: ${clampStr(body.wins, 1000) || 'Not provided'}`,
    `Blockers: ${clampStr(body.blockers, 1000) || 'None noted'}`,
    `Planned next week focus: ${clampStr(body.nextWeekFocus, 1000) || 'Not provided'}`,
    ``,
    `Return practical advice in 2-4 clear sentences plus one single sharp priority suggestion for next week. No hype or emojis.`,
  ].join('\n');

  try {
    const parsed = await generateJson<{ advice?: string; prioritySuggestion?: string }>({
      system:
        'You are a grounded personal planning partner. Give calm, direct, realistic adjustments tailored to the user’s actual pace status.',
      prompt,
      effort: 'medium',
      schema: {
        type: 'object',
        properties: {
          advice: { type: 'string' },
          prioritySuggestion: { type: 'string' },
        },
        required: ['advice', 'prioritySuggestion'],
        additionalProperties: false,
      },
    });
    const advice = clampStr(parsed.advice, 1500);
    const priority = clampStr(parsed.prioritySuggestion, 400);
    const combined = priority ? `${advice}\n\nNext-week focus: ${priority}` : advice;

    res.json({ advice: combined.slice(0, 2000) });
  } catch (error) {
    const info = extractErrorMessage(error);
    res.status(info.status).json({ error: info.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Horizon 2027 server listening on http://localhost:${PORT}`);
  });
}

void startServer();
