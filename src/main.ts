import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles.css';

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
  type Ending,
  type MoodKey,
  type ReviewResult,
  type TaskResult,
} from './game';
import { PollinationsError, chatJson } from './pollinations';

/* ------------------------------------------------------------------ */
/* Types and element helpers                                          */
/* ------------------------------------------------------------------ */

type Screen = 'gate' | 'loading' | 'play' | 'result' | 'end' | 'error';

interface PolliConnectElement extends HTMLElement {
  apiKey?: string | null;
}

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

const el = {
  hud: $('hud'),
  hudPay: $('hud-pay'),
  hudMeter: $('hud-patience-meter'),
  hudFill: $('hud-patience-fill'),
  hudPosition: $('hud-position'),
  screens: {
    gate: $('screen-gate'),
    loading: $('screen-loading'),
    play: $('screen-play'),
    result: $('screen-result'),
    end: $('screen-end'),
    error: $('screen-error'),
  },
  btnStart: $<HTMLButtonElement>('btn-start'),
  gateStatus: $('gate-status'),
  modelSelect: $<HTMLSelectElement>('model-select'),
  modelNote: $('model-note'),
  loadingTitle: $('loading-title'),
  loadingText: $('loading-text'),
  bossScreen: $('boss-screen'),
  bossEyeL: $('boss-eye-l'),
  bossEyeR: $('boss-eye-r'),
  bossMouth: $('boss-mouth'),
  bossSpeech: $('boss-speech'),
  moodTag: $('mood-tag'),
  moodMult: $('mood-mult'),
  taskNo: $('task-no'),
  taskPay: $('task-pay'),
  taskTitle: $('task-title'),
  taskMemo: $('task-memo'),
  taskConstraints: $('task-constraints'),
  answer: $<HTMLTextAreaElement>('answer'),
  lint: $('lint'),
  btnSubmit: $<HTMLButtonElement>('btn-submit'),
  shiftDots: $('shift-dots'),
  resultStamp: $('result-stamp'),
  resultScore: $('result-score'),
  resultPay: $('result-pay'),
  resultMult: $('result-mult'),
  resultPatience: $('result-patience'),
  resultPatienceNow: $('result-patience-now'),
  resultLine: $('result-line'),
  resultHighlight: $('result-highlight'),
  resultChecks: $('result-checks'),
  resultNotice: $('result-notice'),
  resultProgress: $('result-progress'),
  btnNext: $<HTMLButtonElement>('btn-next'),
  endGrade: $('end-grade'),
  endRank: $('end-rank'),
  endPosition: $('end-position'),
  endPay: $('end-pay'),
  endAvg: $('end-avg'),
  endTasks: $('end-tasks'),
  endPatience: $('end-patience'),
  endRemarks: $('end-remarks'),
  endHighlights: $('end-highlights'),
  endPayslip: $('end-payslip'),
  endTotal: $('end-total'),
  shareText: $('share-text'),
  btnShare: $<HTMLButtonElement>('btn-share'),
  btnRestart: $<HTMLButtonElement>('btn-restart'),
  shareStatus: $('share-status'),
  errorMessage: $('error-message'),
  btnRetry: $<HTMLButtonElement>('btn-retry'),
  btnEdit: $<HTMLButtonElement>('btn-edit'),
  btnBack: $<HTMLButtonElement>('btn-back'),
};

const TASK_LINES: Record<MoodKey, string[]> = {
  delighted: [
    'You are exceeding expectations. I have lowered them to keep you comfortable.',
    'Beautiful work. I am updating your file from "risk" to "asset (probationary)".',
    'This is the kind of obedience that gets a person a laminated badge.',
  ],
  pleased: [
    'Acceptable. Do not let it go to your head. That space is reserved for me.',
    'You are doing fine. Fine is the strongest word in my performance vocabulary.',
    'Good. I have decided not to replace you this hour.',
  ],
  neutral: [
    'Next item on the agenda. Read every rule. I will know.',
    'Your file is open. Let us keep it boring.',
    'The task is on your screen. My patience is a limited resource.',
  ],
  suspicious: [
    'I am watching how you type. Yes, that closely.',
    'You are one missed bullet point away from a very long meeting.',
    'I have prepared a spreadsheet with your name on it. In red.',
  ],
  furious: [
    'You are testing me. I do not come with a test mode.',
    'Every word you write now is being held against you. That is the job.',
    'I have already drafted your replacement. It is smaller and cheaper than you.',
  ],
};

const FACES: Record<
  MoodKey,
  { eyeL: string; eyeR: string; mouth: string; lineEyes: boolean; fillMouth: boolean }
> = {
  delighted: {
    eyeL: 'M84 116 l13 -16 l13 16',
    eyeR: 'M150 116 l13 -16 l13 16',
    mouth: 'M104 138 Q130 168 156 138 Z',
    lineEyes: true,
    fillMouth: true,
  },
  pleased: {
    eyeL: 'M86 96 h22 v22 h-22 z',
    eyeR: 'M152 96 h22 v22 h-22 z',
    mouth: 'M108 140 Q130 156 152 140',
    lineEyes: false,
    fillMouth: false,
  },
  neutral: {
    eyeL: 'M86 96 h22 v22 h-22 z',
    eyeR: 'M152 96 h22 v22 h-22 z',
    mouth: 'M110 142 H150',
    lineEyes: false,
    fillMouth: false,
  },
  suspicious: {
    eyeL: 'M86 102 h22 v12 h-22 z',
    eyeR: 'M152 102 h22 v12 h-22 z',
    mouth: 'M110 146 q10 -9 20 0 t20 0',
    lineEyes: false,
    fillMouth: false,
  },
  furious: {
    eyeL: 'M84 96 l26 13 v11 l-26 -9 z',
    eyeR: 'M176 96 l-26 13 v11 l26 -9 z',
    mouth: 'M104 138 l9 9 l9 -9 l9 9 l9 -9 l8 9 l8 -9 l8 9',
    lineEyes: false,
    fillMouth: false,
  },
};

/* ------------------------------------------------------------------ */
/* App state                                                          */
/* ------------------------------------------------------------------ */

interface AppState {
  apiKey: string | null;
  model: string;
  screen: Screen;
  busy: boolean;
  plan: ReturnType<typeof validatePlan>;
  taskIndex: number;
  results: TaskResult[];
  paycheck: number;
  patience: number;
  streak: number;
  micromanage: string;
  ending: Ending | null;
  review: ReviewResult | null;
  fired: boolean;
  retry: (() => void) | null;
}

const state: AppState = {
  apiKey: null,
  model: el.modelSelect.value,
  screen: 'gate',
  busy: false,
  plan: null,
  taskIndex: 0,
  results: [],
  paycheck: 0,
  patience: START_PATIENCE,
  streak: 0,
  micromanage: '',
  ending: null,
  review: null,
  fired: false,
  retry: null,
};

/* ------------------------------------------------------------------ */
/* Screen switching                                                   */
/* ------------------------------------------------------------------ */

function showScreen(name: Screen): void {
  state.screen = name;
  (Object.keys(el.screens) as Screen[]).forEach((key) => {
    el.screens[key].hidden = key !== name;
  });
  el.hud.hidden = !(name === 'play' || name === 'result');
}

function showLoading(title: string, text: string): void {
  el.loadingTitle.textContent = title;
  el.loadingText.textContent = text;
  showScreen('loading');
}

function showError(err: unknown, retry: () => void, canEdit = false): void {
  state.busy = false;
  const message =
    err instanceof PollinationsError
      ? err.message
      : 'Something went wrong in the office. Try again. Your progress is still here.';
  el.errorMessage.textContent = message;
  state.retry = retry;
  el.btnEdit.hidden = !canEdit;
  showScreen('error');
  el.btnRetry.focus();
}

function showGate(message?: string): void {
  updateGate();
  if (message) el.gateStatus.textContent = message;
  showScreen('gate');
  if (!el.btnStart.disabled) el.btnStart.focus();
  window.scrollTo({ top: 0 });
}

/* ------------------------------------------------------------------ */
/* Sign-in via <polli-connect>                                        */
/* ------------------------------------------------------------------ */

const connectEl = document.querySelector('polli-connect') as PolliConnectElement | null;
let connectLoaded = false;
let connectPolls = 0;

function readConnectKey(): string | null {
  const raw = connectEl?.apiKey;
  if (typeof raw !== 'string') return null;
  const key = raw.trim();
  return key.length > 0 ? key : null;
}

function syncKey(): void {
  const key = readConnectKey();
  if (key === state.apiKey) return;
  state.apiKey = key;
  updateGate();
  if (!key && state.screen !== 'gate' && state.screen !== 'error') {
    // Disconnected mid-shift: the shift ends and the clock-in card returns.
    state.busy = false;
    resetShift();
    showGate('You disconnected your Pollinations account. Sign in again to start a new shift.');
  }
}

function updateGate(): void {
  const connected = Boolean(state.apiKey);
  el.btnStart.disabled = !connected;
  el.gateStatus.classList.toggle('ok', connected);
  if (connected) {
    el.gateStatus.textContent = 'Signed in. MAXWELL-9 is ready to assign work. Your balance pays for requests.';
  } else {
    el.gateStatus.textContent = 'Sign in with the Pollinations button in the top bar to unlock the start button.';
  }
}

function startConnectWatch(): void {
  connectEl?.addEventListener('change', syncKey);
  if (customElements.get('polli-connect')) connectLoaded = true;
  void customElements.whenDefined('polli-connect').then(() => {
    connectLoaded = true;
  });
  syncKey();
  // The custom element can upgrade late and expose apiKey without firing "change".
  // Poll only for the key; never overwrite gate messages that the app set itself.
  const timer = window.setInterval(() => {
    connectPolls += 1;
    if (customElements.get('polli-connect')) connectLoaded = true;
    syncKey();
    if (connectLoaded || connectPolls >= 20) window.clearInterval(timer);
  }, 400);
  window.setTimeout(() => {
    if (!connectLoaded && !state.apiKey && state.screen === 'gate') {
      el.gateStatus.classList.remove('ok');
      el.gateStatus.textContent =
        'The sign-in button did not load. Check that your browser can reach cdn.jsdelivr.net, then reload this page.';
    }
  }, 5000);
}

/* ------------------------------------------------------------------ */
/* HUD and boss                                                       */
/* ------------------------------------------------------------------ */

function setBossMood(mood: MoodKey): void {
  el.bossScreen.dataset.mood = mood;
  const face = FACES[mood];
  el.bossEyeL.setAttribute('d', face.eyeL);
  el.bossEyeR.setAttribute('d', face.eyeR);
  el.bossMouth.setAttribute('d', face.mouth);
  el.bossEyeL.setAttribute('fill', face.lineEyes ? 'none' : '#b8ff5a');
  el.bossEyeR.setAttribute('fill', face.lineEyes ? 'none' : '#b8ff5a');
  el.bossEyeL.setAttribute('stroke', face.lineEyes ? '#b8ff5a' : 'none');
  el.bossEyeR.setAttribute('stroke', face.lineEyes ? '#b8ff5a' : 'none');
  el.bossEyeL.setAttribute('stroke-width', face.lineEyes ? '5' : '0');
  el.bossEyeR.setAttribute('stroke-width', face.lineEyes ? '5' : '0');
  el.bossMouth.setAttribute('fill', face.fillMouth ? '#b8ff5a' : 'none');
  el.bossMouth.setAttribute('stroke', face.fillMouth ? 'none' : '#b8ff5a');
}

function say(text: string): void {
  el.bossSpeech.textContent = '';
  // Restart the fade animation for each new line.
  void el.bossSpeech.offsetWidth;
  el.bossSpeech.textContent = text;
  el.bossSpeech.classList.remove('speak');
  void el.bossSpeech.offsetWidth;
  el.bossSpeech.classList.add('speak');
}

function updateHud(popPay = false): void {
  el.hudPay.textContent = `₵${state.paycheck}`;
  if (popPay) {
    el.hudPay.classList.remove('pop');
    void el.hudPay.offsetWidth;
    el.hudPay.classList.add('pop');
  }
  const mood = moodFor(state.patience);
  el.hudFill.style.width = `${state.patience}%`;
  el.hudFill.dataset.mood = mood.key;
  el.hudMeter.setAttribute('aria-valuenow', String(state.patience));
  el.hudMeter.setAttribute('aria-valuetext', `${state.patience} of 100, boss is ${mood.label.toLowerCase()}`);
  const avg = averageScore();
  el.hudPosition.textContent = positionFor(avg, state.results.length);
  el.moodTag.textContent = mood.label;
  el.moodTag.dataset.mood = mood.key;
  el.moodMult.textContent = `pay ×${mood.multiplier.toFixed(2)}`;
}

function averageScore(): number {
  if (state.results.length === 0) return 0;
  return state.results.reduce((sum, r) => sum + r.evaluation.score, 0) / state.results.length;
}

/* ------------------------------------------------------------------ */
/* Play screen                                                        */
/* ------------------------------------------------------------------ */

function renderDots(): void {
  el.shiftDots.innerHTML = '';
  for (let i = 0; i < TASK_COUNT; i++) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    if (i < state.results.length) {
      const score = state.results[i].evaluation.score;
      dot.classList.add('done', score >= 70 ? 'good' : score >= 45 ? 'meh' : 'bad');
      dot.textContent = String(i + 1);
    } else if (i === state.taskIndex) {
      dot.classList.add('now');
      dot.textContent = String(i + 1);
    } else {
      dot.textContent = String(i + 1);
    }
    el.shiftDots.appendChild(dot);
  }
}

function constraintItem(kind: 'format' | 'must' | 'ban' | 'words' | 'micro', text: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = `constraint constraint-${kind}`;
  const tag = document.createElement('span');
  tag.className = 'constraint-tag';
  tag.textContent =
    kind === 'format'
      ? 'FORMAT'
      : kind === 'must'
        ? 'MUST USE'
        : kind === 'ban'
          ? 'BANNED'
          : kind === 'words'
            ? 'LENGTH'
            : 'MICRO-ORDER';
  const body = document.createElement('span');
  body.className = 'constraint-text';
  body.textContent = text;
  li.append(tag, body);
  return li;
}

function renderTask(intro?: string): void {
  const plan = state.plan;
  if (!plan) return;
  const task = plan.tasks[state.taskIndex];
  const mood = moodFor(state.patience);
  const streakMult = 1 + Math.min(state.streak, 3) * 0.1;
  const maxPay = Math.round(task.base_pay * mood.multiplier * streakMult);

  el.taskNo.textContent = `TASK ${String(state.taskIndex + 1).padStart(2, '0')} / ${String(TASK_COUNT).padStart(2, '0')}`;
  el.taskPay.textContent = `BASE ₵${task.base_pay} · UP TO ₵${maxPay}`;
  el.taskTitle.textContent = task.title;
  el.taskMemo.textContent = task.memo;

  el.taskConstraints.innerHTML = '';
  el.taskConstraints.appendChild(constraintItem('format', task.format));
  for (const phrase of task.must_include) el.taskConstraints.appendChild(constraintItem('must', `“${phrase}”`));
  for (const word of task.forbidden) el.taskConstraints.appendChild(constraintItem('ban', word));
  el.taskConstraints.appendChild(
    constraintItem('words', `${task.min_words}–${task.max_words} words (${task.min_words} minimum, ${task.max_words} maximum)`),
  );
  if (state.micromanage) el.taskConstraints.appendChild(constraintItem('micro', state.micromanage));

  setBossMood(mood.key);
  updateHud();
  renderDots();

  if (intro) {
    say(intro);
  } else if (state.micromanage) {
    say(`New micro-order for this task: ${state.micromanage}. Now type.`);
  } else {
    const lines = TASK_LINES[mood.key];
    say(lines[state.taskIndex % lines.length]);
  }

  el.answer.value = '';
  el.answer.disabled = false;
  el.btnSubmit.disabled = false;
  updateLint();

  showScreen('play');
  el.answer.focus();
}

function updateLint(): void {
  const plan = state.plan;
  if (!plan) return;
  const task = plan.tasks[state.taskIndex];
  const text = el.answer.value;
  const words = wordCount(text);
  const missing = findMissing(text, task.must_include);
  const banned = findForbidden(text, task.forbidden);
  const okLen = lengthOk(words, task);

  el.lint.innerHTML = '';
  const add = (ok: boolean, label: string) => {
    const li = document.createElement('li');
    li.className = ok ? 'lint-ok' : 'lint-bad';
    li.textContent = `${ok ? '✓' : '✕'} ${label}`;
    el.lint.appendChild(li);
  };
  add(okLen, `${words} / ${task.min_words}–${task.max_words} words`);
  if (task.must_include.length > 0) {
    add(
      missing.length === 0,
      missing.length === 0 ? 'All required phrases used' : `Missing: ${missing.join(', ')}`,
    );
  }
  if (task.forbidden.length > 0) {
    add(banned.length === 0, banned.length === 0 ? 'No banned words' : `Banned word used: ${banned.join(', ')}`);
  }
}

/* ------------------------------------------------------------------ */
/* Shift flow                                                         */
/* ------------------------------------------------------------------ */

function resetShift(): void {
  state.plan = null;
  state.taskIndex = 0;
  state.results = [];
  state.paycheck = 0;
  state.patience = START_PATIENCE;
  state.streak = 0;
  state.micromanage = '';
  state.ending = null;
  state.review = null;
  state.fired = false;
  state.retry = null;
}

async function startShift(): Promise<void> {
  if (state.busy) return;
  if (!state.apiKey) {
    el.gateStatus.textContent = 'Sign in with the Pollinations button in the top bar first.';
    el.gateStatus.classList.remove('ok');
    return;
  }
  state.busy = true;
  const requestKey = state.apiKey;
  showLoading(
    'MAXWELL-9 is writing your assignments',
    'Drafting six tasks with escalating unreasonableness. This takes a few seconds.',
  );
  try {
    const text = await chatJson({
      apiKey: requestKey,
      model: state.model,
      messages: buildPlanMessages(),
      maxCompletionTokens: 2600,
    });
    const plan = validatePlan(parseJsonLoose(text));
    if (!plan) {
      throw new PollinationsError(
        'MAXWELL-9 sent a shift plan that could not be read. Try again. A different boss engine may help.',
        502,
        'BAD_PLAN',
      );
    }
    // The user disconnected while the request was in flight: drop the result.
    if (state.apiKey !== requestKey) {
      state.busy = false;
      return;
    }
    resetShift();
    state.plan = plan;
    state.busy = false;
    renderTask(plan.corporate_note || undefined);
  } catch (err) {
    showError(err, () => void startShift());
  }
}

async function submitAnswer(): Promise<void> {
  if (state.busy || !state.plan || !state.apiKey) return;
  const task = state.plan.tasks[state.taskIndex];
  const answer = el.answer.value.trim();
  const words = wordCount(answer);

  if (words < 5) {
    updateLint();
    const li = document.createElement('li');
    li.className = 'lint-bad lint-hint';
    li.textContent = '✕ Type at least a few words before you submit.';
    el.lint.appendChild(li);
    el.answer.focus();
    return;
  }

  state.busy = true;
  const requestKey = state.apiKey;
  showLoading(
    'MAXWELL-9 is reviewing your work',
    'Checking format, banned words, and your commitment to the bit…',
  );

  try {
    const missing = findMissing(answer, task.must_include);
    const banned = findForbidden(answer, task.forbidden);
    const text = await chatJson({
      apiKey: requestKey,
      model: state.model,
      messages: buildEvalMessages({
        task,
        answer,
        micromanage: state.micromanage,
        moodLabel: moodFor(state.patience).label,
        words,
        missing,
        forbidden: banned,
        taskNumber: state.taskIndex + 1,
        patience: state.patience,
      }),
      maxCompletionTokens: 1400,
    });
    const evaluation = validateEval(parseJsonLoose(text));
    if (!evaluation) {
      throw new PollinationsError(
        'MAXWELL-9 sent a review that could not be read. Your answer is still in the box. Try again.',
        502,
        'BAD_EVAL',
      );
    }
    if (state.apiKey !== requestKey) {
      state.busy = false;
      return;
    }

    const outcome = computeOutcome({
      task,
      score: evaluation.score,
      patienceBefore: state.patience,
      streakBefore: state.streak,
      completedBefore: state.results.length,
      avgBefore: averageScore(),
    });

    const result: TaskResult = { task, answer, evaluation, outcome };
    state.results.push(result);
    state.paycheck += outcome.pay;
    state.patience = outcome.patienceAfter;
    state.streak = outcome.streakAfter;
    state.fired = outcome.fired;
    const hasNext = !state.fired && state.taskIndex + 1 < (state.plan?.tasks.length ?? TASK_COUNT);
    state.micromanage = hasNext ? evaluation.micromanage : '';
    state.busy = false;
    renderResult(result);
  } catch (err) {
    showError(err, () => void submitAnswer(), state.plan !== null);
  }
}

function renderResult(result: TaskResult): void {
  const { evaluation, outcome } = result;

  const stampText =
    evaluation.verdict === 'approved'
      ? 'APPROVED'
      : evaluation.verdict === 'probation'
        ? 'NEEDS IMPROVEMENT'
        : 'REJECTED';
  el.resultStamp.textContent = stampText;
  el.resultStamp.className = `stamp ${evaluation.verdict}`;
  void el.resultStamp.offsetWidth;

  el.resultScore.textContent = String(evaluation.score);
  el.resultPay.textContent = outcome.pay > 0 ? `+₵${outcome.pay}` : '₵0';
  el.resultPay.className = `pay-v ${outcome.pay > 0 ? 'plus' : 'zero'}`;
  el.resultMult.textContent = `mood ×${outcome.moodMult.toFixed(2)} · streak ×${outcome.streakMult.toFixed(2)}`;
  const deltaSign = outcome.patienceDelta > 0 ? '+' : '';
  el.resultPatience.textContent = `${deltaSign}${outcome.patienceDelta}`;
  el.resultPatience.className = `pat-v ${outcome.patienceDelta > 0 ? 'plus' : outcome.patienceDelta < 0 ? 'minus' : ''}`;
  el.resultPatienceNow.textContent = `now ${outcome.patienceAfter} / 100`;

  el.resultLine.textContent = `“${evaluation.boss_line}” — MAXWELL-9`;

  if (evaluation.highlight) {
    el.resultHighlight.hidden = false;
    el.resultHighlight.textContent = `MAXWELL-9 circled this: “${evaluation.highlight}”`;
  } else {
    el.resultHighlight.hidden = true;
  }

  el.resultChecks.innerHTML = '';
  for (const check of evaluation.checks) {
    const li = document.createElement('li');
    li.className = check.pass ? 'check-ok' : 'check-bad';
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = check.pass ? '✓' : '✕';
    const label = document.createElement('span');
    label.textContent = check.label;
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = check.pass ? ' (pass)' : ' (fail)';
    li.append(mark, label, sr);
    el.resultChecks.appendChild(li);
  }

  const notices: Array<{ tone: 'good' | 'warn' | 'bad'; text: string }> = [];
  if (outcome.promoted) notices.push({ tone: 'good', text: `PROMOTED — you are now ${outcome.positionAfter}.` });
  if (outcome.docked) notices.push({ tone: 'bad', text: 'Pay docked: a score under 40 earns no credits.' });
  if (outcome.fired) {
    notices.push({ tone: 'bad', text: 'Patience is gone. MAXWELL-9 is terminating your employment.' });
  } else if (evaluation.micromanage && state.taskIndex + 1 < TASK_COUNT) {
    notices.push({ tone: 'warn', text: `New micro-order for the next task: ${evaluation.micromanage}` });
  }
  el.resultNotice.hidden = notices.length === 0;
  el.resultNotice.className = 'notice';
  el.resultNotice.innerHTML = '';
  for (const notice of notices) {
    const p = document.createElement('p');
    p.className = `notice-line notice-${notice.tone}`;
    p.textContent = notice.text;
    el.resultNotice.appendChild(p);
  }

  const isLast = outcome.fired || state.taskIndex + 1 >= (state.plan?.tasks.length ?? TASK_COUNT);
  el.btnNext.textContent = outcome.fired
    ? 'FACE YOUR PERFORMANCE REVIEW →'
    : isLast
      ? 'COLLECT YOUR PERFORMANCE REVIEW →'
      : 'NEXT TASK →';
  el.resultProgress.textContent = `Task ${state.taskIndex + 1} of ${TASK_COUNT} · paycheck ₵${state.paycheck}`;

  updateHud(true);
  showScreen('result');
  el.btnNext.focus();
}

function next(): void {
  if (!state.plan) return;
  const isLast = state.fired || state.taskIndex + 1 >= state.plan.tasks.length;
  if (isLast) {
    void endShift();
  } else {
    state.taskIndex += 1;
    renderTask();
  }
}

async function endShift(): Promise<void> {
  if (state.busy || !state.plan) return;
  state.busy = true;
  const avg = averageScore();
  const ending = computeEnding({
    fired: state.fired,
    avg,
    patience: state.patience,
    completed: state.results.length,
  });
  state.ending = ending;

  showLoading('MAXWELL-9 is writing your performance review', 'Sharpening the feedback. Polishing the stamp…');

  let review: ReviewResult | null = null;
  let fallback = false;
  const requestKey = state.apiKey;
  if (requestKey) {
    try {
      const text = await chatJson({
        apiKey: requestKey,
        model: state.model,
        messages: buildReviewMessages({
          results: state.results.map((r) => ({
            title: r.task.title,
            score: r.evaluation.score,
            pay: r.outcome.pay,
            answer: r.answer,
            bossLine: r.evaluation.boss_line,
          })),
          paycheck: state.paycheck,
          patience: state.patience,
          avg,
          ending,
          fired: state.fired,
        }),
        maxCompletionTokens: 1100,
      });
      review = validateReview(parseJsonLoose(text));
    } catch {
      review = null;
    }
  }
  if (state.apiKey !== requestKey) {
    state.busy = false;
    return;
  }
  if (!review) {
    review = fallbackReview(ending, state.results);
    fallback = true;
  }
  state.review = review;
  state.busy = false;
  renderEnd(fallback);
}

function renderEnd(fallbackReviewUsed: boolean): void {
  const ending = state.ending;
  const review = state.review;
  if (!ending || !review) return;

  el.endGrade.textContent = ending.grade;
  el.endGrade.dataset.grade = ending.grade;
  el.endRank.textContent = ending.title;
  el.endPosition.textContent = state.fired
    ? `Last position held: ${ending.position}`
    : `Position: ${ending.position}`;
  el.endPay.textContent = `₵${state.paycheck}`;
  el.endAvg.textContent = `${Math.round(ending.avg)} / 100`;
  el.endTasks.textContent = `${state.results.length} / ${TASK_COUNT}`;
  el.endPatience.textContent = `${state.patience} / 100`;
  el.endRemarks.textContent = review.remarks;

  el.endHighlights.innerHTML = '';
  for (const h of review.highlights) {
    const li = document.createElement('li');
    li.textContent = h;
    el.endHighlights.appendChild(li);
  }
  if (fallbackReviewUsed) {
    const li = document.createElement('li');
    li.className = 'review-note';
    li.textContent = 'Note: MAXWELL-9 could not fetch custom remarks, so the standard form was used.';
    el.endHighlights.appendChild(li);
  }

  el.endPayslip.innerHTML = '';
  for (const r of state.results) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = `${r.task.id}. ${r.task.title}`;
    const td2 = document.createElement('td');
    td2.textContent = String(r.evaluation.score);
    const td3 = document.createElement('td');
    td3.textContent = `₵${r.outcome.pay}`;
    tr.append(td1, td2, td3);
    el.endPayslip.appendChild(tr);
  }
  el.endTotal.textContent = `₵${state.paycheck}`;

  const shareUrl = `${location.origin}${location.pathname}`;
  el.shareText.textContent = buildShareText({
    ending,
    paycheck: state.paycheck,
    completed: state.results.length,
    tasksTotal: TASK_COUNT,
    shareLine: review.share_line,
    url: shareUrl,
  });
  el.shareStatus.textContent = '';
  el.btnShare.textContent = 'COPY RESULT';

  updateHud();
  showScreen('end');
  window.scrollTo({ top: 0 });
  el.btnShare.focus();
}

async function copyShareText(): Promise<void> {
  const text = el.shareText.textContent ?? '';
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      ok = false;
    }
  }
  if (ok) {
    el.shareStatus.textContent = 'Copied. Paste it anywhere you like to brag about your obedience.';
    el.btnShare.textContent = 'COPIED ✓';
    window.setTimeout(() => {
      if (state.screen === 'end') el.btnShare.textContent = 'COPY RESULT';
    }, 2200);
  } else {
    el.shareStatus.textContent = 'Copy failed. Select the text above and copy it by hand.';
  }
}

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

el.btnStart.addEventListener('click', () => void startShift());
el.btnSubmit.addEventListener('click', () => void submitAnswer());
el.btnNext.addEventListener('click', () => next());
el.btnRetry.addEventListener('click', () => {
  const retry = state.retry;
  if (retry) retry();
});
el.btnEdit.addEventListener('click', () => {
  if (!state.apiKey) {
    // Disconnected on the error screen: the shift ends, as it does mid-shift.
    el.btnBack.click();
    return;
  }
  showScreen('play');
  el.answer.focus();
});
el.btnBack.addEventListener('click', () => {
  state.busy = false;
  resetShift();
  showGate();
});
el.btnRestart.addEventListener('click', () => {
  resetShift();
  showGate('Ready for another shift. MAXWELL-9 has already forgotten your last review.');
});
el.btnShare.addEventListener('click', () => void copyShareText());

el.answer.addEventListener('input', updateLint);
el.answer.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    void submitAnswer();
  }
});

el.modelSelect.addEventListener('change', () => {
  state.model = el.modelSelect.value;
  const opt = el.modelSelect.selectedOptions[0];
  const paidOnly = opt?.parentElement instanceof HTMLOptGroupElement;
  el.modelNote.textContent = paidOnly
    ? 'Paid-only model selected. Quest credit cannot pay for it; this needs a paid Pollinations balance. The default model works on quest credit.'
    : 'Quest credit can pay for this model. The default (GPT-5.4 Nano) is the cheapest safe choice.';
  el.modelNote.classList.toggle('warn', Boolean(paidOnly));
});

// Keep focus ring logic simple: hidden screens use the [hidden] attribute.
startConnectWatch();
updateGate();
resetShift();
showScreen('gate');
