import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GEMINI_MODEL, getGeminiApiKey } from './geminiService.js';
import {
  buildHealthPayload,
  createAnalyzeSseStream,
  handleAnalyzePayload,
  handleTtsPayload,
  SECURITY_HEADERS,
} from './analysisHandlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT || 3001);

app.disable('x-powered-by');
app.use((_req, res, next) => {
  for (const [key, val] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(key, val);
  }
  next();
});

const rateWindowMs = 60_000;
const rateMaxRequests = 40;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneRateBuckets(now: number) {
  if (rateBuckets.size < 500) return;
  for (const [key, val] of rateBuckets) {
    if (now > val.resetAt) {
      rateBuckets.delete(key);
    }
  }
  if (rateBuckets.size >= 1000) {
    rateBuckets.clear();
  }
}

export function resetRateLimitsForTest() {
  rateBuckets.clear();
}

function rateLimitApi(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (process.env.NODE_ENV === 'test' && req.headers['x-test-rate-limit'] !== '1') {
    next();
    return;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  pruneRateBuckets(now);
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

app.get('/api/health', (_req, res) => {
  res.json(buildHealthPayload());
});

app.post('/api/analyze', rateLimitApi, async (req, res) => {
  const result = await handleAnalyzePayload(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/analyze/stream', rateLimitApi, async (req, res) => {
  const outcome = createAnalyzeSseStream(req.body);
  if (outcome.status === 400) {
    res.status(400).json(outcome.errorBody);
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const reader = outcome.stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } finally {
    res.end();
  }
});

app.post('/api/tts', rateLimitApi, async (req, res) => {
  const result = await handleTtsPayload(req.body);
  res.status(result.status).json(result.body);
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
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      maxAge: '1y',
      immutable: true,
    }),
  );
  app.use(express.static(distDir, { maxAge: 0 }));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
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
      ? `LIVE GEMINI (${GEMINI_MODEL})`
      : 'DEMO MODE (no API key)';
    console.log(
      `CivicAid server listening on http://0.0.0.0:${port} [${modeLabel}]`,
    );
  });
}
