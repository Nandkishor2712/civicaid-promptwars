import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { app, resetRateLimitsForTest } from './index.js';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  try {
    const addr = server.address() as AddressInfo;
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('API health, security headers, analyze, stream, and tts endpoints respond cleanly', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(healthRes.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(
      healthRes.headers.get('Referrer-Policy'),
      'strict-origin-when-cross-origin',
    );
    const health = (await healthRes.json()) as { status: string };
    assert.equal(health.status, 'ok');

    // Empty payloads return 400
    const badAnalyze = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: '   ', attachments: [] }),
    });
    assert.equal(badAnalyze.status, 400);

    const badStream = await fetch(`${baseUrl}/api/analyze/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: '', attachments: [] }),
    });
    assert.equal(badStream.status, 400);

    const badTts = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '' }),
    });
    assert.equal(badTts.status, 400);

    // SSE stream returns progress events + final result event
    const streamRes = await fetch(`${baseUrl}/api/analyze/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Precautionary boil water advisory Pressure Zone 3',
        scenarioHint: 'public_notice',
        preferredMode: 'demo',
      }),
    });
    assert.equal(streamRes.status, 200);
    const sseText = await streamRes.text();
    assert.ok(sseText.includes('event: progress'));
    assert.ok(sseText.includes('event: result'));
    assert.ok(sseText.includes('Pressure Zone 3'));

    // TTS endpoint falls back cleanly in demo mode
    const ttsRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Boil tap water for one minute.',
        preferredMode: 'demo',
      }),
    });
    assert.equal(ttsRes.status, 200);
    const ttsJson = (await ttsRes.json()) as { mode: string };
    assert.equal(ttsJson.mode, 'browser_fallback');
  });
});

test('API rate limiter returns 429 after burst limit', async () => {
  resetRateLimitsForTest();
  await withServer(async (baseUrl) => {
    let lastStatus = 200;
    for (let i = 0; i < 42; i += 1) {
      const res = await fetch(`${baseUrl}/api/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-rate-limit': '1',
        },
        body: JSON.stringify({ text: 'test', preferredMode: 'demo' }),
      });
      lastStatus = res.status;
      if (lastStatus === 429) break;
    }
    assert.equal(lastStatus, 429);
  });
  resetRateLimitsForTest();
});
