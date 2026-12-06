import test from 'node:test';
import assert from 'node:assert/strict';
import healthFn from '../netlify/functions/api-health.mts';
import analyzeFn from '../netlify/functions/api-analyze.mts';
import streamFn from '../netlify/functions/api-analyze-stream.mts';
import ttsFn from '../netlify/functions/api-tts.mts';

test('Netlify functions handle health, analyze, stream, and tts cleanly', async () => {
  (globalThis as unknown as { Netlify: { env: { get: (k: string) => string | undefined } } }).Netlify = {
    env: {
      get: () => undefined,
    },
  };

  const healthRes = await healthFn();
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('X-Frame-Options'), 'DENY');
  const health = (await healthRes.json()) as { status: string; mode: string };
  assert.equal(health.status, 'ok');
  assert.equal(health.mode, 'demo');

  const analyzeRes = await analyzeFn(
    new Request('https://example.netlify.app/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Precautionary boil water advisory Pressure Zone 3',
        scenarioHint: 'public_notice',
      }),
    }),
  );
  assert.equal(analyzeRes.status, 200);
  const analyzed = (await analyzeRes.json()) as { category: string };
  assert.equal(analyzed.category, 'public_notice');

  const streamRes = await streamFn(
    new Request('https://example.netlify.app/api/analyze/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Morning dizziness after Lisinopril 10 mg',
        scenarioHint: 'medical_prep',
      }),
    }),
  );
  assert.equal(streamRes.status, 200);
  assert.ok(streamRes.headers.get('Content-Type')?.includes('text/event-stream'));
  const sseText = await streamRes.text();
  assert.ok(sseText.includes('event: progress'));
  assert.ok(sseText.includes('event: result'));

  const ttsRes = await ttsFn(
    new Request('https://example.netlify.app/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Stay safe.' }),
    }),
  );
  assert.equal(ttsRes.status, 200);
  const ttsJson = (await ttsRes.json()) as { mode: string };
  assert.equal(ttsJson.mode, 'browser_fallback');
});
