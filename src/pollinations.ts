// Small wrapper around the Pollinations text endpoint.
// Endpoint and request shape follow https://gen.pollinations.ai/docs (Text Generation, Chat Completions):
//   POST https://gen.pollinations.ai/v1/chat/completions
//   Authorization: Bearer <user-authorized sk_ key from <polli-connect>>
//   body: { model, messages, response_format: { type: "json_object" }, max_completion_tokens, reasoning_effort }
// The key always comes from the <polli-connect> element (connect.apiKey). It is never stored by this app.

import type { ChatMessage } from './game';

export const API_BASE = 'https://gen.pollinations.ai';
export const CHAT_ENDPOINT = `${API_BASE}/v1/chat/completions`;

export class PollinationsError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = 'UNKNOWN') {
    super(message);
    this.name = 'PollinationsError';
    this.status = status;
    this.code = code;
  }
}

export interface ChatJsonInput {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  maxCompletionTokens?: number;
  fetchImpl?: typeof fetch;
}

export function friendlyError(status: number, code: string, detail: string): string {
  if (status === 401)
    return 'Pollinations did not accept your session. Use Disconnect in the top bar, then connect again.';
  if (status === 402)
    return 'The spending limit or balance on your connected Pollinations key cannot cover this request. Raise the budget when you connect, or top up your Pollinations balance.';
  if (status === 403)
    return 'Your connected Pollinations key is not allowed to use this model. Pick another boss engine, or connect again.';
  if (status === 422)
    return 'Pollinations blocked this request for content reasons. Try a different model or wording.';
  if (status === 429) return 'Too many requests. Wait a few seconds, then try again.';
  if (status >= 500)
    return 'Pollinations had a temporary problem. Try again in a moment. Your progress is still here.';
  return detail ? `Pollinations returned an error: ${detail}` : `Pollinations returned an error (${code || status}).`;
}

export function buildChatBody(input: {
  model: string;
  messages: ChatMessage[];
  maxCompletionTokens: number;
}): Record<string, unknown> {
  return {
    model: input.model,
    messages: input.messages,
    response_format: { type: 'json_object' },
    max_completion_tokens: input.maxCompletionTokens,
    reasoning_effort: 'low',
  };
}

export async function chatJson(input: ChatJsonInput): Promise<string> {
  const doFetch = input.fetchImpl ?? fetch;
  const body = buildChatBody({
    model: input.model,
    messages: input.messages,
    maxCompletionTokens: input.maxCompletionTokens ?? 1200,
  });

  let res: Response;
  try {
    res = await doFetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new PollinationsError(
      'Could not reach Pollinations. Check your internet connection, then try again.',
      0,
      'NETWORK',
    );
  }

  if (!res.ok) {
    let code = '';
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string; code?: string } | string };
      if (typeof err.error === 'string') detail = err.error;
      else if (err.error) {
        detail = err.error.message ?? '';
        code = err.error.code ?? '';
      }
    } catch {
      // Body was not JSON; keep the status only.
    }
    throw new PollinationsError(friendlyError(res.status, code, detail), res.status, code || 'HTTP_ERROR');
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new PollinationsError('Pollinations sent a reply that was not JSON. Try again.', 502, 'BAD_JSON');
  }

  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]
    ?.message?.content;
  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text: unknown }).text) : ''))
      .join('');
  }

  if (!text.trim()) {
    throw new PollinationsError('MAXWELL-9 sent an empty reply. Try again.', 502, 'EMPTY_REPLY');
  }
  return text;
}
