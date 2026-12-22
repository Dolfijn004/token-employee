import { describe, expect, it } from 'vitest';
import {
  START_PATIENCE,
  TASK_COUNT,
  buildEvalMessages,
  buildPlanMessages,
  buildReviewMessages,
  buildShareText,
  computeEnding,
  computeOutcome,
  fallbackReview,
  findForbidden,
  findMissing,
  lengthOk,
  moodFor,
  parseJsonLoose,
  positionFor,
  validateEval,
  validatePlan,
  validateReview,
  wordCount,
  type Task,
} from '../src/game';

function makeTask(i: number, overrides: Partial<Task> = {}): Task {
  return {
    id: i,
    title: `TASK ${i}`,
    memo: `Do the thing for task ${i}, in the usual way.`,
    format: 'Write one short paragraph',
    must_include: i % 2 === 0 ? ['synergy'] : [],
    forbidden: ['boring'],
    min_words: 20,
    max_words: 80,
    base_pay: 100 + (i - 1) * 30,
    ...overrides,
  };
}

describe('local text checks', () => {
  it('counts words', () => {
    expect(wordCount('')).toBe(0);
    expect(wordCount('   ')).toBe(0);
    expect(wordCount('one two  three\nfour')).toBe(4);
  });

  it('finds missing required phrases case-insensitively', () => {
    expect(findMissing('We love SYNERGY here', ['synergy'])).toEqual([]);
    expect(findMissing('nothing here', ['synergy', 'circle back'])).toEqual(['synergy', 'circle back']);
  });

  it('finds forbidden words on word boundaries only', () => {
    expect(findForbidden('This is boring.', ['boring'])).toEqual(['boring']);
    expect(findForbidden('A boringness record', ['boring'])).toEqual([]);
    expect(findForbidden('Do not say quick wins', ['quick wins'])).toEqual(['quick wins']);
    expect(findForbidden('Quick wins everywhere', ['quick wins'])).toEqual(['quick wins']);
  });

  it('checks word range', () => {
    expect(lengthOk(20, { min_words: 20, max_words: 80 })).toBe(true);
    expect(lengthOk(19, { min_words: 20, max_words: 80 })).toBe(false);
    expect(lengthOk(81, { min_words: 20, max_words: 80 })).toBe(false);
  });
});

describe('parseJsonLoose', () => {
  it('parses fenced JSON', () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('parses JSON with chatter around it', () => {
    expect(parseJsonLoose('Sure! {"a":{"b":2}} Hope that helps.')).toEqual({ a: { b: 2 } });
  });
  it('tolerates trailing commas', () => {
    expect(parseJsonLoose('{"a":1,}')).toEqual({ a: 1 });
  });
  it('returns null for garbage', () => {
    expect(parseJsonLoose('no json at all')).toBeNull();
    expect(parseJsonLoose('')).toBeNull();
  });
});

describe('validatePlan', () => {
  it('accepts a valid six-task plan and normalizes fields', () => {
    const plan = validatePlan({
      corporate_note: '  hello   worker ',
      tasks: Array.from({ length: 6 }, (_, i) => ({
        title: `task ${i}`,
        memo: 'A memo long enough to be real.',
        format: 'Write three bullets',
        must_include: ['synergy', 'circle', 'extra', 'dropped'],
        forbidden: ['a', 'b', 'c', 'd', 'dropped'],
        min_words: 10,
        max_words: 900,
        base_pay: 150,
      })),
    });
    expect(plan).not.toBeNull();
    expect(plan!.tasks).toHaveLength(TASK_COUNT);
    expect(plan!.corporate_note).toBe('hello worker');
    expect(plan!.tasks[0].title).toBe('TASK 0');
    expect(plan!.tasks[0].must_include).toHaveLength(3);
    expect(plan!.tasks[0].forbidden).toHaveLength(4);
    expect(plan!.tasks[0].max_words).toBeLessThanOrEqual(240);
    expect(plan!.tasks[0].base_pay).toBe(150);
  });

  it('rejects plans with fewer than six usable tasks', () => {
    expect(validatePlan({ tasks: [{ title: 'a', memo: 'short', format: 'x' }] })).toBeNull();
    expect(validatePlan(null)).toBeNull();
    expect(validatePlan({ tasks: 'nope' })).toBeNull();
  });

  it('drops incomplete tasks and clamps numbers', () => {
    const plan = validatePlan({
      tasks: [
        ...Array.from({ length: 5 }, () => ({
          title: 'ok',
          memo: 'This memo is long enough.',
          format: 'Bullets',
          min_words: -5,
          max_words: 5,
          base_pay: 9999,
        })),
        { title: 'x', memo: 'too short' },
      ],
    });
    expect(plan).toBeNull();

    const good = validatePlan({
      tasks: Array.from({ length: 6 }, () => ({
        title: 'ok',
        memo: 'This memo is long enough.',
        format: 'Bullets',
        min_words: -5,
        max_words: 5,
        base_pay: 9999,
      })),
    });
    expect(good).not.toBeNull();
    expect(good!.tasks[0].min_words).toBe(8);
    expect(good!.tasks[0].max_words).toBe(23);
    expect(good!.tasks[0].base_pay).toBe(280);
  });

  it('keeps base pay non-decreasing across tasks', () => {
    const plan = validatePlan({
      tasks: Array.from({ length: 6 }, (_, i) => ({
        title: 'ok',
        memo: 'This memo is long enough.',
        format: 'Bullets',
        base_pay: 200 - i * 20,
      })),
    });
    expect(plan).not.toBeNull();
    for (let i = 1; i < 6; i++) {
      expect(plan!.tasks[i].base_pay).toBeGreaterThanOrEqual(plan!.tasks[i - 1].base_pay);
    }
  });
});

describe('validateEval', () => {
  it('clamps and normalizes a good evaluation', () => {
    const e = validateEval({
      score: 130,
      verdict: 'APPROVED',
      boss_line: '  Fine.  ',
      checks: [
        { label: 'Followed the format', pass: true },
        { label: 'Committed to the bit', pass: false },
      ],
      micromanage: 'Use the word DELIGHTFUL in every sentence',
      highlight: 'synergy is my passion',
    });
    expect(e).not.toBeNull();
    expect(e!.score).toBe(100);
    expect(e!.verdict).toBe('approved');
    expect(e!.boss_line).toBe('Fine.');
    expect(e!.checks).toHaveLength(2);
    expect(e!.micromanage).toContain('DELIGHTFUL');
  });

  it('derives a verdict when the model sends junk and requires a score', () => {
    expect(validateEval({ score: 80, verdict: 'whatever' })!.verdict).toBe('approved');
    expect(validateEval({ score: 50, verdict: 'whatever' })!.verdict).toBe('probation');
    expect(validateEval({ score: 20, verdict: 'whatever' })!.verdict).toBe('rejected');
    expect(validateEval({ verdict: 'approved' })).toBeNull();
    expect(validateEval('nope')).toBeNull();
  });
});

describe('validateReview', () => {
  it('accepts valid review and rejects empty remarks', () => {
    expect(validateReview({ remarks: '', highlights: [], share_line: 'x' })).toBeNull();
    const r = validateReview({
      remarks: 'You did fine. Regrettably.',
      highlights: ['A', 'B', 'C', 'D', 'E'],
      share_line: '',
    });
    expect(r).not.toBeNull();
    expect(r!.highlights).toHaveLength(4);
    expect(r!.share_line.length).toBeGreaterThan(0);
  });
});

describe('moods', () => {
  it('maps patience to mood and multiplier', () => {
    expect(moodFor(100).key).toBe('delighted');
    expect(moodFor(80).multiplier).toBe(1.2);
    expect(moodFor(65).key).toBe('pleased');
    expect(moodFor(50).key).toBe('neutral');
    expect(moodFor(25).key).toBe('suspicious');
    expect(moodFor(0).key).toBe('furious');
    expect(moodFor(-50).key).toBe('furious');
    expect(moodFor(999).key).toBe('delighted');
  });
});

describe('computeOutcome', () => {
  const task = makeTask(1, { base_pay: 100 });

  it('pays base × score × mood × streak', () => {
    const o = computeOutcome({
      task,
      score: 100,
      patienceBefore: 50,
      streakBefore: 0,
      completedBefore: 0,
      avgBefore: 0,
    });
    expect(o.pay).toBe(100);
    expect(o.multiplier).toBe(1);
    expect(o.patienceDelta).toBe(12);
    expect(o.patienceAfter).toBe(62);
    expect(o.streakAfter).toBe(1);
    expect(o.fired).toBe(false);
  });

  it('applies streak and mood multipliers', () => {
    const o = computeOutcome({
      task,
      score: 80,
      patienceBefore: 90,
      streakBefore: 2,
      completedBefore: 3,
      avgBefore: 80,
    });
    // 100 * 0.8 * 1.2 * 1.2 = 115.2 -> 115
    expect(o.pay).toBe(115);
    expect(o.moodMult).toBe(1.2);
    expect(o.streakMult).toBe(1.2);
  });

  it('docks pay below 40 and drains patience', () => {
    const o = computeOutcome({
      task,
      score: 30,
      patienceBefore: 30,
      streakBefore: 2,
      completedBefore: 2,
      avgBefore: 80,
    });
    expect(o.docked).toBe(true);
    expect(o.pay).toBe(0);
    // -22 -5 = -27
    expect(o.patienceDelta).toBe(-27);
    expect(o.patienceAfter).toBe(3);
    expect(o.streakAfter).toBe(0);
  });

  it('fires the worker when patience reaches zero', () => {
    const o = computeOutcome({
      task,
      score: 10,
      patienceBefore: 15,
      streakBefore: 0,
      completedBefore: 1,
      avgBefore: 60,
    });
    expect(o.patienceAfter).toBe(0);
    expect(o.fired).toBe(true);
  });

  it('detects promotions', () => {
    const before = positionFor(0, 0);
    expect(before).toBe('PROBATIONARY PROMPT WRANGLER');
    const o = computeOutcome({
      task,
      score: 95,
      patienceBefore: 50,
      streakBefore: 0,
      completedBefore: 0,
      avgBefore: 0,
    });
    expect(o.positionBefore).toBe('PROBATIONARY PROMPT WRANGLER');
    expect(o.positionAfter).toBe('PROMPT WRANGLER I');
    expect(o.promoted).toBe(true);
  });

  it('never exceeds the patience bounds', () => {
    const o = computeOutcome({
      task,
      score: 95,
      patienceBefore: 95,
      streakBefore: 0,
      completedBefore: 0,
      avgBefore: 0,
    });
    expect(o.patienceAfter).toBe(100);
  });
});

describe('endings', () => {
  it('gives S for an obedient star', () => {
    const e = computeEnding({ fired: false, avg: 92, patience: 80, completed: 6 });
    expect(e.grade).toBe('S');
    expect(e.title).toBe('VP OF OBEDIENCE');
  });

  it('gives F when fired regardless of average', () => {
    const e = computeEnding({ fired: true, avg: 99, patience: 0, completed: 3 });
    expect(e.grade).toBe('F');
    expect(e.fired).toBe(true);
  });

  it('maps the other bands', () => {
    expect(computeEnding({ fired: false, avg: 80, patience: 50, completed: 6 }).grade).toBe('A');
    expect(computeEnding({ fired: false, avg: 65, patience: 50, completed: 6 }).grade).toBe('B');
    expect(computeEnding({ fired: false, avg: 50, patience: 50, completed: 6 }).grade).toBe('C');
    expect(computeEnding({ fired: false, avg: 20, patience: 50, completed: 6 }).grade).toBe('D');
    expect(computeEnding({ fired: false, avg: 90, patience: 40, completed: 6 }).grade).toBe('A');
  });
});

describe('live-response cleanup', () => {
  it('dedupes repeated required phrases and banned words in a plan', () => {
    const plan = validatePlan({
      tasks: Array.from({ length: 6 }, () => ({
        title: 'ok',
        memo: 'This memo is long enough to stand alone.',
        format: 'Bullets',
        must_include: ['Justification:', 'Justification:', 'Priority:'],
        forbidden: ['the', 'THE', 'money'],
      })),
    });
    expect(plan).not.toBeNull();
    expect(plan!.tasks[0].must_include).toEqual(['Justification:', 'Priority:']);
    expect(plan!.tasks[0].forbidden).toEqual(['the', 'money']);
  });

  it('drops or cleans micromanage orders that could fight the next task', () => {
    const base = { score: 70, boss_line: 'Fine.', checks: [] };
    const countRule = validateEval({ ...base, micromanage: 'Next time, keep total words under 80 exactly.' })!;
    expect(countRule.micromanage).toBe('');
    const numeric = validateEval({ ...base, micromanage: 'Use at most 12 words.' })!;
    expect(numeric.micromanage).toBe('');
    const ok = validateEval({ ...base, micromanage: '“Mention the word SYNERGY in every sentence.”' })!;
    expect(ok.micromanage).toBe('Mention the word SYNERGY in every sentence');
  });

  it('strips duplicate quotation marks and clips highlights at a word boundary', () => {
    const quoted = validateEval({ score: 80, boss_line: 'Ok.', checks: [], highlight: '“Mission complete. Staples are found.”' })!;
    expect(quoted.highlight).toBe('Mission complete. Staples are found.');
    const long = validateEval({
      score: 80,
      boss_line: 'Ok.',
      checks: [],
      highlight: 'Justification: This modest allocation of office supplies keeps departmental morale high and photocopying cheerful.',
    })!;
    expect(long.highlight.length).toBeLessThanOrEqual(90);
    expect(long.highlight.endsWith('…')).toBe(true);
    expect(long.highlight).not.toMatch(/\s…$/);
    expect(long.highlight).toContain('high');
  });

  it('widens the word range when the format fixes the total length', () => {
    const haiku = {
      title: 'Haiku',
      memo: 'Write a compact verse for the committee today.',
      format: 'Write exactly three lines. Each line must have exactly 4 words.',
      must_include: [],
      forbidden: [],
      min_words: 25,
      max_words: 60,
    };
    const plan = validatePlan({ tasks: Array.from({ length: 6 }, () => haiku) })!;
    expect(plan.tasks[0].min_words).toBe(12);
    expect(plan.tasks[0].max_words).toBe(60);
  });

  it('keeps long format rules intact and clips only at word boundaries', () => {
    const liveFormat =
      'Write exactly four sections, in this order, each heading followed by one sentence: Summary:, Root Cause:, Immediate Action:, Verification:. In the Summary sentence, include the exact phrase Incident #404: Calm verbatim.';
    const make = (format: string) =>
      validatePlan({ tasks: Array.from({ length: 6 }, () => ({ title: 'ok', memo: 'This memo is long enough to stand.', format, must_include: [], forbidden: [] })) })!;
    expect(make(liveFormat).tasks[0].format).toBe(liveFormat);
    const huge = Array.from({ length: 200 }, (_, i) => `token${i}`).join(' ');
    const clipped = make(huge).tasks[0].format;
    expect(clipped.length).toBeLessThanOrEqual(360);
    expect(clipped.endsWith('…')).toBe(true);
    expect(clipped).toMatch(/token\d+…$/);
  });

  it('cleans review quotes and bounds long remarks at word boundaries', () => {
    const r = validateReview({
      remarks: 'word '.repeat(150),
      highlights: ['“Folder by Vowel” — tidy enough to purr; Compliance hugged', 'Q3 FLAGS READY” stamped, filed'],
      share_line: '“You are hired.”',
    })!;
    expect(r.share_line).toBe('You are hired.');
    expect(r.highlights[0].startsWith('“')).toBe(false);
    expect(r.highlights[1]).toBe('Q3 FLAGS READY stamped, filed');
    expect(r.remarks.length).toBeLessThanOrEqual(480);
    expect(r.remarks.endsWith('…')).toBe(true);
  });
});

describe('prompts', () => {
  it('plan and review prompts guard against live-response pitfalls', () => {
    const plan = buildPlanMessages()[0].content;
    expect(plan).toContain('Never refer to attachments');
    expect(plan).toContain('never list the same phrase twice');
    expect(plan).toContain('Check the math between format and word range');
    expect(plan).toContain('max 220 characters');
    const ev = buildEvalMessages({
      task: makeTask(1),
      answer: 'x',
      micromanage: '',
      moodLabel: 'WATCHING',
      words: 1,
      missing: [],
      forbidden: [],
      taskNumber: 1,
      patience: 50,
    })[0].content;
    expect(ev).toContain('Never mention word counts');
    expect(ev).toContain('without quotation marks');
    expect(buildReviewMessages({
      results: [],
      paycheck: 0,
      patience: 50,
      avg: 0,
      ending: computeEnding({ fired: false, avg: 0, patience: 50, completed: 0 }),
      fired: false,
    })[0].content).toContain('without quotation marks');
  });

  it('plan prompt asks for six JSON tasks', () => {
    const msgs = buildPlanMessages();
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[0].content).toContain('exactly 6');
    expect(msgs[0].content).toContain('"tasks"');
  });

  it('eval prompt carries task, answer, local findings and micromanage order', () => {
    const msgs = buildEvalMessages({
      task: makeTask(1),
      answer: 'My answer text',
      micromanage: 'Never use the letter e',
      moodLabel: 'WATCHING',
      words: 3,
      missing: ['synergy'],
      forbidden: ['boring'],
      taskNumber: 2,
      patience: 50,
    });
    const user = msgs[1].content;
    expect(user).toContain('My answer text');
    expect(user).toContain('Never use the letter e');
    expect(user).toContain('"forbidden_words_found"');
    expect(user).toContain('"required_phrases_missing"');
    expect(msgs[0].content).toContain('"score"');
  });

  it('review prompt includes the shift summary', () => {
    const ending = computeEnding({ fired: false, avg: 80, patience: 70, completed: 6 });
    const msgs = buildReviewMessages({
      results: [{ title: 'TASK 1', score: 80, pay: 100, answer: 'abc', bossLine: 'ok' }],
      paycheck: 100,
      patience: 70,
      avg: 80,
      ending,
      fired: false,
    });
    expect(msgs[1].content).toContain('TASK 1');
    expect(msgs[1].content).toContain('EMPLOYEE OF THE MONTH');
    expect(msgs[0].content).toContain('share_line');
  });
});

describe('fallbackReview and share text', () => {
  it('builds a usable fallback review', () => {
    const ending = computeEnding({ fired: false, avg: 70, patience: 55, completed: 2 });
    const task = makeTask(1);
    const fb = fallbackReview(ending, [
      {
        task,
        answer: 'x',
        evaluation: {
          score: 80,
          verdict: 'approved',
          boss_line: 'ok',
          checks: [],
          micromanage: '',
          highlight: '',
        },
        outcome: computeOutcome({
          task,
          score: 80,
          patienceBefore: START_PATIENCE,
          streakBefore: 0,
          completedBefore: 0,
          avgBefore: 0,
        }),
      },
    ]);
    expect(fb.remarks).toContain('KEPT ON FILE');
    expect(fb.highlights.length).toBeGreaterThan(1);
    expect(fb.share_line.length).toBeGreaterThan(0);
  });

  it('share text includes paycheck, title and url', () => {
    const ending = computeEnding({ fired: false, avg: 90, patience: 80, completed: 6 });
    const text = buildShareText({
      ending,
      paycheck: 912,
      completed: 6,
      tasksTotal: 6,
      shareLine: 'You are promoted.',
      url: 'https://example.com/token-employee/',
    });
    expect(text).toContain('₵912');
    expect(text).toContain('VP OF OBEDIENCE');
    expect(text).toContain('https://example.com/token-employee/');
    expect(text).toContain('"You are promoted."');
  });
});
