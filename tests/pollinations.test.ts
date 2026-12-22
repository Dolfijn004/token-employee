import { describe, expect, it, vi } from 'vitest';
import {
  CHAT_ENDPOINT,
  PollinationsError,
  buildChatBody,
  chatJson,
  friendlyError,
} from '../src/pollinations';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildChatBody', () => {
  it('matches the documented Chat Completions request shape', () => {
    const body = buildChatBody({
      model: 'openai/gpt-5.4-nano',
      messages: [{ role: 'user', content: 'hi' }],
      maxCompletionTokens: 900,
    });
    expect(body).toEqual({
      model: 'openai/gpt-5.4-nano',
      messages: [{ role: 'user', content: 'hi' }],
      response_format: { type: 'json_object' },
      max_completion_tokens: 900,
      reasoning_effort: 'low',
    });
  });
});

describe('chatJson', () => {
  it('posts to the Pollinations endpoint with the user bearer key', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] }),
    );
    const text = await chatJson({
      apiKey: 'sk_test_user_key',
      model: 'openai/gpt-5.4-nano',
      messages: [{ role: 'user', content: 'hello' }],
      maxCompletionTokens: 500,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe('{"ok":true}');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CHAT_ENDPOINT);
    expect(CHAT_ENDPOINT).toBe('https://gen.pollinations.ai/v1/chat/completions');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer sk_test_user_key');
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('openai/gpt-5.4-nano');
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('maps 402 to a clear balance message', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code: 'PAYMENT_REQUIRED', message: 'no budget' } }, 402),
    );
    await expect(
      chatJson({
        apiKey: 'sk_x',
        model: 'openai/gpt-5.4-nano',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 402, message: expect.stringContaining('spending limit') });
  });

  it('maps 401 to a reconnect message', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { message: 'bad key' } }, 401));
    await expect(
      chatJson({
        apiKey: 'sk_x',
        model: 'openai/gpt-5.4-nano',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 401, message: expect.stringContaining('Disconnect') });
  });

  it('rejects empty content', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ choices: [{ message: { content: '  ' } }] }));
    await expect(
      chatJson({
        apiKey: 'sk_x',
        model: 'openai/gpt-5.4-nano',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(PollinationsError);
  });

  it('turns a network failure into a friendly error', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      chatJson({
        apiKey: 'sk_x',
        model: 'openai/gpt-5.4-nano',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: 'NETWORK' });
  });
});

describe('friendlyError', () => {
  it('covers the documented status codes', () => {
    expect(friendlyError(429, '', '')).toContain('Too many requests');
    expect(friendlyError(503, '', '')).toContain('temporary');
    expect(friendlyError(400, 'BAD_REQUEST', 'oops')).toContain('oops');
  });
});
