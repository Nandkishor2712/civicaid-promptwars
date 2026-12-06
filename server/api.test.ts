import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { app } from './index.js';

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

test('API health, analyze, stream, and tts endpoints respond cleanly', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; mode: string };
    assert.equal(health.status, 'ok');

    // Empty payload returns 400
    const badRes = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: '   ', attachments: [] }),
    });
    assert.equal(badRes.status, 400);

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
