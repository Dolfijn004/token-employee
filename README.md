# TOKEN EMPLOYEE

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

**You work for the AI now.** A witty browser game where the AI is the boss and you are the worker.
Built for Pollinations quest [#23938](https://github.com/pollinations/pollinations/issues/23938).

![Token Employee gameplay screenshot](public/screenshot.png)

- **Live app:** https://token-employee-xr86m0.freebuff.site
- **Repository:** https://github.com/Dolfijn004/token-employee
- **Category:** games · **Platform:** web · **Language:** en

## What it is

You clock in for one six-task shift under **MAXWELL-9, Director of Synergy**, a middle-manager AI with
a CRT for a head and a spreadsheet with your name on it. Each task is an absurd-but-clear office job
with checkable rules: a format, required phrases, banned words, a word range and a base pay. The tasks
get stranger and stricter as the shift goes on.

1. **MAXWELL-9 assigns the work.** One request plans the whole shift as JSON: six escalating tasks.
2. **You answer in your own words.** A live checklist shows word count, missing phrases and banned
   words. The boss still has the final say.
3. **MAXWELL-9 reviews your work.** Each submission returns a score (0–100), a verdict, a character
   reaction, a checklist and sometimes a **micro-order**: a petty extra rule for your next task.
4. **You get paid or docked.** Credits = base pay × score × mood multiplier × streak bonus.
   Scores under 40 dock your pay to ₵0. Good work raises the boss's patience and can promote you
   (Probationary Prompt Wrangler → VP of Obedience). Bad work drains patience, and at zero you
   are fired mid-shift.
5. **Final performance review.** Grade (S–F), rank, payslip, closing remarks, highlights and a
   shareable result you can copy with one click.

The default shift is fully playable on **Pollinations quest credit**. Text only, keyboard friendly,
no backend, no database, no tracking.

## Sign-in and billing

Token Employee uses the drop-in Pollinations Pay sign-in element from
[BRING_YOUR_OWN_POLLEN.md](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md):

```html
<script defer src="https://cdn.jsdelivr.net/npm/@pollinations/ui@0.1.0-alpha.20/dist/connect.js"></script>
<polli-connect budget="2" expiry="1" models="text"></polli-connect>
```

- The app reads the user's scoped key from `connect.apiKey`. It never asks for, shows, logs or stores
  an API key, and never puts one in a URL or in source code.
- Requests are paid from the user's own Pollinations balance, from their **paid balance or quest
  credit**. The user sets the spending limit on the Pollinations consent screen.
- The Start button stays locked, with a clear prompt, until an account is connected.

## Models and cost

The model list was checked against `https://gen.pollinations.ai/models` (`paid_only` flags) on
2026-12-22. The model picker only offers verified models:

| Model | Quest credit | Notes |
| --- | --- | --- |
| `openai/gpt-5.4-nano` **(default)** | yes | $0.15 / $0.9375 per 1M input/output tokens |
| `openai/gpt-5.6-luna` | yes | $0.15 / $0.90 per 1M tokens |
| `deepseek/deepseek-v4.1-flash-1017` | yes | $0.15 / $0.60 per 1M tokens |
| `z-ai/glm-5.3-flash` | yes | $0.1125 / $0.375 per 1M tokens |
| `anthropic/claude-haiku-4.5` | **no, paid-only extra** | optional |
| `anthropic/claude-sonnet-4.6` | **no, paid-only extra** | optional |

A full shift makes **8 requests**: 1 shift plan, 6 reviews and 1 closing review. Prompts are compact,
outputs are small JSON objects (`response_format: { "type": "json_object" }`,
`max_completion_tokens` 1100–2600, `reasoning_effort: "low"`). On the default model a whole shift
typically costs **about $0.01 or less**. Paid-only models work only if the user picks one and has a
paid balance; the default experience never needs them.

## API request shape

Verified against the API reference at `https://gen.pollinations.ai/docs` and the live
`/text/models` catalog:

```http
POST https://gen.pollinations.ai/v1/chat/completions
Authorization: Bearer <connect.apiKey>
Content-Type: application/json

{
  "model": "openai/gpt-5.4-nano",
  "messages": [
    { "role": "system", "content": "You are MAXWELL-9 ..." },
    { "role": "user", "content": "..." }
  ],
  "response_format": { "type": "json_object" },
  "max_completion_tokens": 1400,
  "reasoning_effort": "low"
}
```

The app reads `choices[0].message.content`, strips code fences if present, parses the JSON and
validates every field (`src/game.ts`): scores are clamped to 0–100, checks and lists are capped,
pay is recomputed locally so the model cannot break the economy, and unreadable replies show a
retry screen instead of corrupting state. Error codes 401, 402, 403, 422, 429 and 5xx map to plain
explanations on the error screen.

## Run locally

```bash
npm install
npm run dev       # http://localhost:3000
npm run typecheck
npm test          # 44 unit tests (game logic + Pollinations client)
npm run build     # outputs dist/
npm run preview
```

Stack: Vite, TypeScript (strict), vanilla DOM, self-hosted fonts (Space Grotesk, IBM Plex Mono).
No runtime dependencies beyond the Pollinations UI script.

## Deployment

The `dist/` build is static and uses relative asset paths (`base: './'`), so it works at a domain
root or in a sub-path such as GitHub Pages. The live app runs on Freebuff Sites with a tiny static
worker (`worker/index.js`, manifest `freebuff-site.json`) that serves `dist/`.

To host on GitHub Pages instead: run `npm install && npm run build`, publish the contents of `dist/`
to a `gh-pages` branch (or the Pages branch), add an empty `.nojekyll` file, and enable Pages for
that branch. No base path change is needed because the build uses relative URLs.

## Project layout

```
index.html               app shell, all screens, <polli-connect>
src/main.ts              UI state machine, screens, boss avatar, events
src/game.ts              prompts, JSON validation, pay/patience math, endings, share text
src/pollinations.ts      Chat Completions client, request builder, error mapping
src/styles.css           visual system, animations, responsive layout
tests/                   vitest unit tests
worker/index.js          static asset worker for Freebuff Sites
public/screenshot.png    1600x900 (16:9) screenshot of the real app, taken in a browser
                         check with a mocked Pollinations reply and a stubbed <polli-connect>
```

## Accessibility

- Native buttons, select, labels and visible focus rings; skip link; logical heading order.
- Boss speech, loading, lint results, gate status and share status use `aria-live`.
- The patience meter is a real `progressbar` with `aria-valuenow` and `aria-valuetext`.
- Play is turn-based with no timer. `Ctrl/⌘ + Enter` submits from the textarea.
- `prefers-reduced-motion` turns off all animations. Pass/fail is shown with text and symbols, not
  color alone.

## Testing notes

- `npm test` covers word/phrase checks, plan and review validation, clamping, pay and patience
  math, promotions, firing, all grades, prompts and the Pollinations request/error mapping.
- A full browser playthrough (landing → connect → 6 tasks → review → copy share text → restart →
  402 error screen, plus a 390px mobile layout check) was run against the deployed build with
  Playwright, using a mocked `gen.pollinations.ai` response and a stubbed `polli-connect` element.
  The real Pollinations request shape was verified against the docs, and the 8 requests the app
  sent (endpoint, bearer header, model, `response_format`, token caps) were inspected.
- **Live end-to-end shifts with a real Pollinations account key (2026-12-22):** three full shifts
  were played on the live site through the real `<polli-connect>` widget, signed in with a real
  account and `openai/gpt-5.4-nano` (no mocks). All 24 requests (3 plans, 18 reviews, 3 closing
  reviews) returned HTTP 200. Plan call ~8-18 s, reviews 5-15 s, closing review ~5 s. Results:
  shift 1 grade S, VP OF OBEDIENCE, ₵1272, average 92/100; shift 2 grade S, VP OF OBEDIENCE,
  ₵1395, average 94/100; shift 3 (on the fixed build) grade S, VP OF OBEDIENCE, ₵1296, average
  97/100. Payslip, remarks, highlights, share text and copy-result all worked. Each review used
  about 1.0k-1.4k tokens in total.
- Bugs that only appeared with live model output, now fixed and covered by tests: a memo that
  pointed to a missing "inbox summary" (the plan prompt now demands self-contained memos); a
  repeated required phrase (deduped); doubled quotation marks around highlights (stripped);
  highlights cut mid-word (clipped at word boundaries); a micro-order ending in a double period
  and asking for a word limit that could clash with the next task (cleaned and filtered, with
  tighter prompt rules); a FORMAT rule cut off mid-sentence at 180 characters (now kept up to
  360 and clipped at word boundaries); and a plan whose format fixed 3 lines of 4 words (12
  words) while the word range demanded 25-60 (the word range now widens to fit a fixed format,
  and the plan prompt explains the math); and a stray unmatched quote left inside a closing
  review highlight (stripped). Shift 3 on the fixed build confirmed the format, highlight and
  micro-order fixes held with live output.

## Credits

Built for Pollinations quest #23938 ("Role reversal: you work for the AI"). Idea spark:
Worker 755 on Hacker News. Powered by [pollinations.ai](https://pollinations.ai/?ref=badge).
