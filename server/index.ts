import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { HealthResponse } from '../shared/types.js';
import { analyzeRequestSchema } from './schema.js';
import {
  analyzeWithGemini,
  analyzeWithGeminiStream,
  GEMINI_MODEL,
  getGeminiApiKey,
  synthesizeSpeechWithGemini,
} from './geminiService.js';
import { buildDemoAnalysis } from './demoEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT || 3001);

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const rateWindowMs = 60_000;
const rateMaxRequests = 40;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitApi(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (process.env.NODE_ENV === 'test') {
    next();
    return;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + rateWindowMs });
    next();
    return;
  }
  if (entry.count >= rateMaxRequests) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute before trying again.',
    });
    return;
  }
  entry.count += 1;
  next();
}

app.use(express.json({ limit: '16mb' }));

function hasUsableInput(input: z.infer<typeof analyzeRequestSchema>): boolean {
  const hasText = input.inputText.trim().length > 0;
  const hasAttachments = input.attachments.length > 0;
  const hasEdits = (input.editedFacts?.length ?? 0) > 0;
  const hasFollowUps =
    (input.followUpAnswers?.filter((a) => a.answer.trim().length > 0).length ??
      0) > 0;
  return hasText || hasAttachments || hasEdits || hasFollowUps;
}

app.get('/api/health', (_req, res) => {
  const hasKey = Boolean(getGeminiApiKey());
  const payload: HealthResponse = {
    status: 'ok',
    geminiConfigured: hasKey,
    mode: hasKey ? 'live' : 'demo',
    model: GEMINI_MODEL,
    groundingAvailable: hasKey,
    timestamp: new Date().toISOString(),
  };
  res.json(payload);
});

app.post('/api/analyze', rateLimitApi, async (req, res) => {
  const parsed = analyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid request payload.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  const input = parsed.data;
  if (!hasUsableInput(input)) {
    res.status(400).json({
      error:
        'Please describe your situation, record a voice note, or attach a file before analyzing.',
    });
    return;
  }

  const useDemo = input.preferredMode === 'demo' || !getGeminiApiKey();

  if (useDemo) {
    const demoResult = buildDemoAnalysis(input);
    res.json(demoResult);
    return;
  }

  try {
    const result = await analyzeWithGemini(input);
    res.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    console.error('[CivicAid /api/analyze error]', message);
    res.status(502).json({
      error:
        'Unable to reach live Gemini analysis right now. You can retry or switch to Demo Mode.',
      details: message,
    });
  }
});

app.post('/api/analyze/stream', rateLimitApi, async (req, res) => {
  const parsed = analyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid request payload.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  const input = parsed.data;
  if (!hasUsableInput(input)) {
    res.status(400).json({
      error:
        'Please describe your situation, record a voice note, or attach a file before analyzing.',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const useDemo = input.preferredMode === 'demo' || !getGeminiApiKey();

  if (useDemo) {
    sendEvent('progress', {
      type: 'stage',
      stepIndex: 0,
      message: 'Reading your text, attachments, and edits (Demo Mode)...',
    });
    await new Promise((r) => setTimeout(r, 120));
    sendEvent('progress', {
      type: 'stage',
      stepIndex: 1,
      message: 'Applying provenance labels and safety boundaries...',
    });
    await new Promise((r) => setTimeout(r, 120));
    sendEvent('progress', {
      type: 'stage',
      stepIndex: 2,
      message: 'Ordering actions by urgency and building checklist...',
    });
    const demoResult = buildDemoAnalysis(input);
    sendEvent('result', demoResult);
    res.end();
    return;
  }

  try {
    const result = await analyzeWithGeminiStream(input, (ev) => {
      sendEvent('progress', ev);
    });
    sendEvent('result', result);
    res.end();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected Gemini streaming error.';
    console.error('[CivicAid /api/analyze/stream error]', message);
    sendEvent('error', {
      error:
        'Unable to reach live Gemini analysis right now. You can retry or switch to Demo Mode.',
      details: message,
    });
    res.end();
  }
});

const ttsRequestSchema = z.object({
  text: z.string().min(1).max(4000),
  preferredMode: z.enum(['auto', 'demo']).optional(),
});

app.post('/api/tts', rateLimitApi, async (req, res) => {
  const parsed = ttsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid TTS text payload.' });
    return;
  }

  const useDemo =
    parsed.data.preferredMode === 'demo' || !getGeminiApiKey();
  if (useDemo) {
    res.json({ mode: 'browser_fallback' });
    return;
  }

  try {
    const audio = await synthesizeSpeechWithGemini(parsed.data.text);
    res.json({ mode: 'gemini_tts', ...audio });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'TTS generation failed.';
    console.warn('[CivicAid /api/tts fallback]', message);
    res.json({ mode: 'browser_fallback', notice: message });
  }
});

// Serve built frontend in production if dist/ exists
const distCandidates = [
  path.resolve(process.cwd(), 'dist'),
  path.resolve(__dirname, '..', '..', 'dist'),
  path.resolve(__dirname, '..', 'dist'),
];
const distDir = distCandidates.find((dir) =>
  fs.existsSync(path.join(dir, 'index.html')),
);
if (distDir) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

export { app };

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  app.listen(port, '0.0.0.0', () => {
    const modeLabel = getGeminiApiKey()
      ? 'LIVE GEMINI'
      : 'DEMO MODE (no API key)';
    console.log(
      `CivicAid server listening on http://0.0.0.0:${port} [${modeLabel}]`,
    );
  });
}
