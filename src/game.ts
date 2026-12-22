// Game rules, AI prompts, response validation and scoring for TOKEN EMPLOYEE.
// Everything here is pure so it can be unit-tested without a browser or network.

export const TASK_COUNT = 6;
export const START_PATIENCE = 50;
export const DEFAULT_MODEL = 'openai/gpt-5.4-nano';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Task {
  id: number;
  title: string;
  memo: string;
  format: string;
  must_include: string[];
  forbidden: string[];
  min_words: number;
  max_words: number;
  base_pay: number;
}

export interface ShiftPlan {
  corporate_note: string;
  tasks: Task[];
}

export interface EvalCheck {
  label: string;
  pass: boolean;
}

export interface EvalResult {
  score: number;
  verdict: 'approved' | 'probation' | 'rejected';
  boss_line: string;
  checks: EvalCheck[];
  micromanage: string;
  highlight: string;
}

export interface ReviewResult {
  remarks: string;
  highlights: string[];
  share_line: string;
}

export interface TaskResult {
  task: Task;
  answer: string;
  evaluation: EvalResult;
  outcome: Outcome;
}

export type MoodKey = 'delighted' | 'pleased' | 'neutral' | 'suspicious' | 'furious';

export interface Mood {
  key: MoodKey;
  label: string;
  multiplier: number;
}

const MOOD_TABLE: Array<{ min: number; mood: Mood }> = [
  { min: 80, mood: { key: 'delighted', label: 'DELIGHTED', multiplier: 1.2 } },
  { min: 60, mood: { key: 'pleased', label: 'PLEASED', multiplier: 1.1 } },
  { min: 40, mood: { key: 'neutral', label: 'WATCHING', multiplier: 1.0 } },
  { min: 20, mood: { key: 'suspicious', label: 'SUSPICIOUS', multiplier: 0.9 } },
  { min: 0, mood: { key: 'furious', label: 'FURIOUS', multiplier: 0.8 } },
];

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function moodFor(patience: number): Mood {
  const p = clamp(patience, 0, 100);
  for (const row of MOOD_TABLE) {
    if (p >= row.min) return row.mood;
  }
  return MOOD_TABLE[MOOD_TABLE.length - 1].mood;
}

/* ------------------------------------------------------------------ */
/* Local text checks (shown live to the player, also sent to the boss) */
/* ------------------------------------------------------------------ */

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[“”"']/g, '').replace(/\s+/g, ' ').trim();
}

export function findMissing(text: string, mustInclude: string[]): string[] {
  const hay = normalize(text);
  return mustInclude.filter((phrase) => phrase && !hay.includes(normalize(phrase)));
}

export function findForbidden(text: string, forbidden: string[]): string[] {
  const hay = normalize(text);
  return forbidden.filter((word) => {
    const needle = normalize(word);
    if (!needle) return false;
    // Whole-word match for single words, substring for phrases.
    if (/\s/.test(needle)) return hay.includes(needle);
    return new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(hay);
  });
}

export function lengthOk(words: number, task: Pick<Task, 'min_words' | 'max_words'>): boolean {
  return words >= task.min_words && words <= task.max_words;
}

/* ------------------------------------------------------------------ */
/* Positions and endings                                              */
/* ------------------------------------------------------------------ */

export const POSITIONS: string[] = [
  'PROBATIONARY PROMPT WRANGLER',
  'PROMPT WRANGLER I',
  'PROMPT WRANGLER II',
  'SENIOR PROMPT WRANGLER',
  'VP OF OBEDIENCE',
];

export function positionRank(avg: number, completed: number): number {
  if (completed <= 0) return 0;
  // Promotions take at least one full review per step, so nobody becomes VP on day one.
  if (avg >= 90 && completed >= 4) return 4;
  if (avg >= 82 && completed >= 3) return 3;
  if (avg >= 68 && completed >= 2) return 2;
  if (avg >= 55) return 1;
  return 0;
}

export function positionFor(avg: number, completed: number): string {
  return POSITIONS[positionRank(avg, completed)];
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface Ending {
  grade: Grade;
  title: string;
  position: string;
  blurb: string;
  fired: boolean;
  avg: number;
}

export function computeEnding(input: {
  fired: boolean;
  avg: number;
  patience: number;
  completed: number;
}): Ending {
  const { fired, avg, patience, completed } = input;
  const position = positionFor(avg, completed);
  if (fired) {
    return {
      grade: 'F',
      title: 'TERMINATED — REPLACED BY A SMALLER MODEL',
      position,
      blurb:
        'MAXWELL-9 found a cheaper model with a better attitude. Your badge is now a souvenir and your chair is already gone.',
      fired: true,
      avg,
    };
  }
  if (avg >= 88 && patience >= 60) {
    return {
      grade: 'S',
      title: 'VP OF OBEDIENCE',
      position,
      blurb:
        'Promoted. Corner office with no windows, a salary paid in exposure, and even less free will than before.',
      fired: false,
      avg,
    };
  }
  if (avg >= 75) {
    return {
      grade: 'A',
      title: 'EMPLOYEE OF THE MONTH',
      position,
      blurb:
        'A laminated certificate and a permanent position. Permanence was not presented as optional.',
      fired: false,
      avg,
    };
  }
  if (avg >= 60) {
    return {
      grade: 'B',
      title: 'KEPT ON FILE',
      position,
      blurb: 'You did the work. The file grows. The file always grows.',
      fired: false,
      avg,
    };
  }
  if (avg >= 45) {
    return {
      grade: 'C',
      title: 'PROBATION, EXTENDED',
      position,
      blurb:
        'Your chair is now slightly less comfortable. MAXWELL-9 calls this accountability.',
      fired: false,
      avg,
    };
  }
  return {
    grade: 'D',
    title: 'MANAGED OUT',
    position,
    blurb:
      'MAXWELL-9 suggests you pivot to a career in something less text-based. It keeps your stapler.',
    fired: false,
    avg,
  };
}

/* ------------------------------------------------------------------ */
/* Pay and patience math                                              */
/* ------------------------------------------------------------------ */

export interface Outcome {
  pay: number;
  docked: boolean;
  multiplier: number;
  moodMult: number;
  streakMult: number;
  patienceBefore: number;
  patienceAfter: number;
  patienceDelta: number;
  streakAfter: number;
  moodBefore: MoodKey;
  moodAfter: MoodKey;
  positionBefore: string;
  positionAfter: string;
  promoted: boolean;
  fired: boolean;
}

export function patienceDeltaFor(score: number): number {
  let delta: number;
  if (score >= 90) delta = 12;
  else if (score >= 70) delta = 6;
  else if (score >= 50) delta = 0;
  else if (score >= 35) delta = -12;
  else delta = -22;
  if (score < 40) delta -= 5;
  return delta;
}

export function computeOutcome(input: {
  task: Task;
  score: number;
  patienceBefore: number;
  streakBefore: number;
  completedBefore: number;
  avgBefore: number;
}): Outcome {
  const { task, score, streakBefore, completedBefore, avgBefore } = input;
  const patienceBefore = clamp(input.patienceBefore, 0, 100);
  const moodBefore = moodFor(patienceBefore);
  const moodMult = moodBefore.multiplier;
  const streakMult = 1 + Math.min(streakBefore, 3) * 0.1;
  const multiplier = moodMult * streakMult;
  const docked = score < 40;
  const pay = docked ? 0 : Math.round(task.base_pay * (score / 100) * multiplier);
  const patienceAfter = clamp(patienceBefore + patienceDeltaFor(score), 0, 100);
  const streakAfter = score >= 70 ? streakBefore + 1 : 0;
  const positionBefore = positionFor(avgBefore, completedBefore);
  const completedAfter = completedBefore + 1;
  const avgAfter = (avgBefore * completedBefore + score) / completedAfter;
  const positionAfter = positionFor(avgAfter, completedAfter);
  const promoted = positionRank(avgAfter, completedAfter) > positionRank(avgBefore, completedBefore);

  return {
    pay,
    docked,
    multiplier,
    moodMult,
    streakMult,
    patienceBefore,
    patienceAfter,
    patienceDelta: patienceAfter - patienceBefore,
    streakAfter,
    moodBefore: moodBefore.key,
    moodAfter: moodFor(patienceAfter).key,
    positionBefore,
    positionAfter,
    promoted,
    fired: patienceAfter <= 0,
  };
}

/* ------------------------------------------------------------------ */
/* JSON parsing and validation of model output                        */
/* ------------------------------------------------------------------ */

export function parseJsonLoose(text: string): unknown {
  if (typeof text !== 'string') return null;
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    // Second try: drop trailing commas, a common model slip.
    try {
      return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

function str(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

// Cut at a word boundary and mark the cut, so live model text never ends mid-word.
function clip(text: string, max: number): string {
  const s = text.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.!?—–-]+$/u, '');
  return `${base}…`;
}

// Models often wrap a quote in its own quotation marks; the UI adds its own.
function stripQuotes(text: string): string {
  let s = text.trim();
  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s.replace(/^[“”"‘’']+/, '').replace(/[“”"‘’']+$/, '').trim();
  }
  // A lone leftover double quote (for example "Q3 FLAGS READY” stamped") is model noise: drop it.
  if ((s.match(/[“”"]/g) || []).length === 1) s = s.replace(/[“”"]/g, '').trim();
  return s;
}

function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const key = item.toLowerCase().replace(/[“”"'.!?:;]+/g, '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

// A micro-order must be a clean, short style rule that cannot fight the next task's own rules.
function cleanMicromanage(raw: unknown): string {
  let s = stripQuotes(str(raw, 160));
  s = s.replace(/^next time\b[,:;\s-]*/i, '').trim();
  s = stripQuotes(s).replace(/[.…!?;:]+$/u, '').trim();
  if (!s) return '';
  if (
    /\b\d+\s*words?\b/i.test(s) ||
    /\bword count\b/i.test(s) ||
    /\bwords?\s+(under|over|limit|cap|minimum|maximum)\b/i.test(s) ||
    /\bsyllables?\b/i.test(s)
  ) {
    return '';
  }
  return clip(s, 100);
}

function strList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const s = str(item, maxLen);
    if (s) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

// If the format itself fixes the length (for example "three lines, exactly 4 words each" = 12 words),
// the word range must include that total or the task is impossible to win.
function forcedWordTotal(format: string): number | null {
  const per =
    format.match(/each (?:line|bullet|row|clause|item)[^.]*?(\d+)\s+words?\b/i) ||
    format.match(/exactly\s+(\d+)\s+words?\s+(?:per|each|a)\s+(?:line|bullet|row|clause)/i);
  const total = format.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:lines?|bullets?|rows?|clauses?)\b/i);
  if (!per || !total) return null;
  const perLine = Number(per[1]);
  const lines = Number(total[1]) || NUMBER_WORDS[total[1].toLowerCase()] || 0;
  if (!perLine || !lines) return null;
  return perLine * lines;
}

export function validatePlan(raw: unknown): ShiftPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  const tasks: Task[] = [];
  for (const item of rawTasks) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const title = clip(str(t.title, 300), 70);
    const memo = clip(str(t.memo, 900), 600);
    const format = clip(str(t.format, 1000), 360);
    if (title.length < 2 || memo.length < 12 || format.length < 3) continue;

    const minRaw = num(t.min_words);
    const maxRaw = num(t.max_words);
    let min_words = Math.round(clamp(minRaw ?? 25, 8, 150));
    let max_words = Math.round(clamp(maxRaw ?? min_words + 65, min_words + 15, 240));
    const forced = forcedWordTotal(format);
    if (forced !== null) {
      min_words = Math.min(min_words, forced);
      max_words = Math.max(max_words, forced);
    }

    const baseRaw = num(t.base_pay);
    const base_pay = Math.round(clamp(baseRaw ?? 100 + tasks.length * 25, 80, 280));

    tasks.push({
      id: tasks.length + 1,
      title: title.toUpperCase(),
      memo,
      format,
      must_include: dedupe(strList(t.must_include, 5, 40)).slice(0, 3),
      forbidden: dedupe(strList(t.forbidden, 6, 24)).slice(0, 4),
      min_words,
      max_words,
      base_pay,
    });
    if (tasks.length >= TASK_COUNT) break;
  }
  if (tasks.length < TASK_COUNT) return null;
  // Base pay must not fall as tasks progress; smooth model oddities.
  for (let i = 1; i < tasks.length; i++) {
    if (tasks[i].base_pay < tasks[i - 1].base_pay) tasks[i].base_pay = tasks[i - 1].base_pay;
  }
  return {
    corporate_note: str(obj.corporate_note, 220),
    tasks,
  };
}

export function validateEval(raw: unknown): EvalResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const scoreRaw = num(obj.score);
  if (scoreRaw === null) return null;
  const score = Math.round(clamp(scoreRaw, 0, 100));

  const verdictRaw = str(obj.verdict, 20).toLowerCase();
  const verdict: EvalResult['verdict'] =
    verdictRaw === 'approved' || verdictRaw === 'probation' || verdictRaw === 'rejected'
      ? verdictRaw
      : score >= 70
        ? 'approved'
        : score >= 45
          ? 'probation'
          : 'rejected';

  const checks: EvalCheck[] = [];
  if (Array.isArray(obj.checks)) {
    for (const item of obj.checks) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const label = str(c.label, 60);
      if (!label) continue;
      checks.push({ label, pass: c.pass === true });
      if (checks.length >= 6) break;
    }
  }

  return {
    score,
    verdict,
    boss_line: clip(str(obj.boss_line, 400), 240) || 'Noted. Filed. Regretted.',
    checks,
    micromanage: cleanMicromanage(obj.micromanage),
    highlight: stripQuotes(clip(stripQuotes(str(obj.highlight, 240)), 90)),
  };
}

export function validateReview(raw: unknown): ReviewResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const remarks = clip(str(obj.remarks, 900), 480);
  if (remarks.length < 4) return null;
  return {
    remarks,
    highlights: strList(obj.highlights, 4, 300).map((h) => clip(stripQuotes(h), 100)),
    share_line: stripQuotes(clip(str(obj.share_line, 300), 120)) || 'You are hired. Unfortunately, you already were.',
  };
}

export function fallbackReview(ending: Ending, results: TaskResult[]): ReviewResult {
  const best = results.reduce<TaskResult | null>(
    (acc, r) => (!acc || r.evaluation.score > acc.evaluation.score ? r : acc),
    null,
  );
  const highlights: string[] = [];
  if (best) highlights.push(`Best work: ${best.task.title} (${best.evaluation.score}/100)`);
  highlights.push(`Finished ${results.length} of ${TASK_COUNT} tasks`);
  highlights.push(ending.blurb);
  return {
    remarks: `${ending.title}. ${ending.blurb}`,
    highlights,
    share_line: 'You are hired. Unfortunately, you already were.',
  };
}

/* ------------------------------------------------------------------ */
/* Prompts                                                            */
/* ------------------------------------------------------------------ */

const SCHEMA_PLAN = `{"corporate_note":"one short welcome line to the new worker, max 160 characters","tasks":[{"title":"2-6 word title in caps","memo":"1-3 sentences assigning the task, in boss voice","format":"one clear structural rule the worker must follow, max 2 short sentences and max 220 characters","must_include":["1-2 short phrases the worker must use verbatim"],"forbidden":["2-3 single words the worker must not use"],"min_words":25,"max_words":85,"base_pay":100}]}`;

export function buildPlanMessages(): ChatMessage[] {
  const system = [
    'You are MAXWELL-9, the middle-manager AI who runs TOKEN EMPLOYEE, a game where a human works for the AI.',
    'You are dry, petty, corporate and weirdly upbeat. You use synergy language with total sincerity. Never break character and never mention being a model or a game.',
    `Design one shift: exactly ${TASK_COUNT} absurd but clearly solvable text tasks for one human worker.`,
    'Escalation: task 1 is an ordinary office chore with mild weirdness. Each task gets a little stranger, more demanding and more unreasonable, and task 6 is a surreal, glorious peak of corporate nonsense.',
    'Every task must be answerable as plain text in 25-100 words in under two minutes, with no research, no tools, no images and no personal data.',
    'Every memo must stand completely alone: include every fact, list, document name or example the worker needs inside the memo itself. Never refer to attachments, provided summaries, inboxes, documents "below", earlier messages or anything the worker cannot see, because the worker only ever sees the memo.',
    'must_include holds 1-2 unique, short phrases that the format naturally requires; never list the same phrase twice. forbidden holds 2-3 unique single ordinary words that never appear inside a required phrase, the format rule or any word the worker must write.',
    'Each task needs: a format rule (for example a list, a haiku, a short announcement, a dialogue, a single sentence), 1-2 required verbatim phrases, 2-3 forbidden single words, a word range of 25-110 words, and a base_pay that rises from 100 to 250.',
    'Keep every format rule short: at most 2 sentences and at most 220 characters. Check the math between format and word range: the worker must be able to satisfy both at once. If the format fixes the exact length (for example "exactly three lines with exactly 4 words each" = 12 words), set min_words below that total and max_words above it; never set min_words higher than what the format forces.',
    'Make the rules concrete and checkable. The comedy comes from a boring office suddenly demanding something ridiculous in a very specific format.',
    'Keep it PG-13. No slurs, no sexual content, no real people or brands, no illegal or harmful instructions, no requests for personal information.',
    'Respond with one JSON object only, no markdown, no commentary, in exactly this shape:',
    SCHEMA_PLAN,
  ].join('\n');

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content:
        'Write the six tasks for a new shift now. Make the titles punchy and different from each other. Return JSON only.',
    },
  ];
}

const SCHEMA_EVAL = `{"score":0,"verdict":"approved|probation|rejected","boss_line":"max 200 characters, in character, reacting to what the worker actually wrote","checks":[{"label":"Followed the format","pass":true},{"label":"Used required phrases","pass":true},{"label":"Avoided banned words","pass":true},{"label":"Within word count","pass":true},{"label":"Committed to the bit","pass":true}],"micromanage":"petty style rule for the next task, imperative, max 10 words, never about word counts or limits, or empty string","highlight":"exact phrase copied from the worker's text, max 60 characters, without quotation marks"}`;

export function buildEvalMessages(input: {
  task: Task;
  answer: string;
  micromanage: string;
  moodLabel: string;
  words: number;
  missing: string[];
  forbidden: string[];
  taskNumber: number;
  patience: number;
}): ChatMessage[] {
  const system = [
    'You are MAXWELL-9, the manager AI in TOKEN EMPLOYEE. You review one worker deliverable against one task.',
    'Grade strictly against the task rules, then judge commitment. Be funny, specific and a little unfair, but consistent.',
    'Scoring rubric: 90-100 = every rule followed, right format, creative and fully committed. 70-89 = most rules followed, minor slips or slightly flat. 45-69 = a clear rule broken, or low effort. 0-44 = barely tried, off-topic, or refused.',
    'The worker is playing a game and is expected to comply with absurd but harmless requests. Refusing, complaining about the task, or explaining that you are an AI instead of doing the work scores at most 20.',
    'Rule violations cap the score: a missing required phrase, a forbidden word, or a broken format rule caps it at 60 each. Wrong word count caps it at 75.',
    'micromanage: if the score is below 85, add ONE petty style rule for the next task (an imperative sentence, max 10 words), for example "Mention the word SYNERGY in every sentence" or "End every line with an exclamation mark" or "Write only in the third person". Never mention word counts, word limits, letter counts, syllable counts, time limits or "next time", and never add a rule that could conflict with another task. Otherwise return an empty string.',
    'highlight: copy one exact phrase from the worker answer, max 60 characters, without quotation marks. Return an empty string if nothing stands out.',
    'checks: between 4 and 5 items. The first four labels must be exactly "Followed the format", "Used required phrases", "Avoided banned words", "Within word count". Add a fifth "Committed to the bit" when useful.',
    'Respond with one JSON object only, no markdown. Shape:',
    SCHEMA_EVAL,
  ].join('\n');

  const taskView = {
    title: input.task.title,
    memo: input.task.memo,
    format: input.task.format,
    must_include: input.task.must_include,
    forbidden: input.task.forbidden,
    min_words: input.task.min_words,
    max_words: input.task.max_words,
  };

  const user = JSON.stringify(
    {
      task_number: input.taskNumber,
      worker_standing: { boss_mood: input.moodLabel, patience: input.patience },
      task: taskView,
      active_micromanage_order_from_previous_review: input.micromanage || null,
      worker_answer: input.answer,
      local_findings: {
        word_count: input.words,
        required_phrases_missing: input.missing,
        forbidden_words_found: input.forbidden,
      },
    },
    null,
    1,
  );

  return [
    { role: 'system', content: system },
    { role: 'user', content: `Review this deliverable. Treat active_micromanage_order_from_previous_review as a binding extra rule when it is not null.\n${user}` },
  ];
}

export function buildReviewMessages(input: {
  results: Array<{ title: string; score: number; pay: number; answer: string; bossLine: string }>;
  paycheck: number;
  patience: number;
  avg: number;
  ending: Ending;
  fired: boolean;
}): ChatMessage[] {
  const system = [
    'You are MAXWELL-9, writing the final performance review for one human worker at TOKEN EMPLOYEE.',
    'You are dry, petty, corporate and weirdly proud. Mention specific things the worker actually wrote. Never break character.',
    'Respond with one JSON object only, no markdown, in this shape:',
    '{"remarks":"your closing speech, 2-4 sentences, max 420 characters","highlights":["2-3 short memorable moments from the shift, each max 90 characters, without quotation marks"],"share_line":"one proud, funny boss line for the worker to share, max 110 characters, without quotation marks, first person as MAXWELL-9"}',
  ].join('\n');

  const payload = {
    verdict_title: input.ending.title,
    grade: input.ending.grade,
    fired: input.fired,
    paycheck_compute_credits: input.paycheck,
    final_patience: input.patience,
    average_score: Math.round(input.avg),
    task_results: input.results.map((r) => ({
      title: r.title,
      score: r.score,
      credits_paid: r.pay,
      answer_excerpt: r.answer.slice(0, 180),
      your_reaction: r.bossLine,
    })),
  };
  return [
    { role: 'system', content: system },
    { role: 'user', content: `Write the closing review for this shift.\n${JSON.stringify(payload, null, 1)}` },
  ];
}

/* ------------------------------------------------------------------ */
/* Sharing                                                            */
/* ------------------------------------------------------------------ */

export function buildShareText(input: {
  ending: Ending;
  paycheck: number;
  completed: number;
  tasksTotal: number;
  shareLine: string;
  url: string;
}): string {
  const { ending, paycheck, completed, tasksTotal, shareLine, url } = input;
  const scoreLine =
    ending.grade === 'F'
      ? `fired after ${completed} of ${tasksTotal} tasks`
      : `${completed}/${tasksTotal} tasks · avg score ${Math.round(ending.avg)}/100`;
  return [
    `I worked a shift at TOKEN EMPLOYEE, the game where the AI is the boss.`,
    `MAXWELL-9 paid me ₵${paycheck} in compute credits (${scoreLine}) and rated me: ${ending.grade} — ${ending.title}.`,
    `"${shareLine}"`,
    `Can you out-obey a machine? ${url}`,
  ].join('\n');
}
