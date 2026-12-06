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

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const ttsRequestSchema = z.object({
  text: z.string().min(1).max(4000),
  preferredMode: z.enum(['auto', 'demo']).optional(),
});

function hasUsableInput(input: z.infer<typeof analyzeRequestSchema>): boolean {
  const hasText = input.inputText.trim().length > 0;
  const hasAttachments = input.attachments.length > 0;
  const hasEdits = (input.editedFacts?.length ?? 0) > 0;
  const hasFollowUps =
    (input.followUpAnswers?.filter((a) => a.answer.trim().length > 0).length ??
      0) > 0;
  return hasText || hasAttachments || hasEdits || hasFollowUps;
}

export function buildHealthPayload(hasKeyOverride?: boolean): HealthResponse {
  const hasKey = hasKeyOverride ?? Boolean(getGeminiApiKey());
  return {
    status: 'ok',
    geminiConfigured: hasKey,
    mode: hasKey ? 'live' : 'demo',
    model: GEMINI_MODEL,
    groundingAvailable: hasKey,
    timestamp: new Date().toISOString(),
  };
}

export async function handleAnalyzePayload(
  rawBody: unknown,
  hasKeyOverride?: boolean,
): Promise<{ status: number; body: unknown }> {
  const parsed = analyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: 'Invalid request payload.',
        details: parsed.error.issues.map((i) => i.message),
      },
    };
  }

  const input = parsed.data;
  if (!hasUsableInput(input)) {
    return {
      status: 400,
      body: {
        error:
          'Please describe your situation, record a voice note, or attach a file before analyzing.',
      },
    };
  }

  const hasKey = hasKeyOverride ?? Boolean(getGeminiApiKey());
  const useDemo = input.preferredMode === 'demo' || !hasKey;
  if (useDemo) {
    return { status: 200, body: buildDemoAnalysis(input) };
  }

  try {
    const result = await analyzeWithGemini(input);
    return { status: 200, body: result };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    console.error('[CivicAid /api/analyze error]', message);
    return {
      status: 502,
      body: {
        error:
          'Unable to reach live Gemini analysis right now. You can retry or switch to Demo Mode.',
        details: message,
      },
    };
  }
}

export function createAnalyzeSseStream(
  rawBody: unknown,
  hasKeyOverride?: boolean,
):
  | { status: 400; errorBody: unknown }
  | { status: 200; stream: ReadableStream<Uint8Array> } {
  const parsed = analyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      errorBody: {
        error: 'Invalid request payload.',
        details: parsed.error.issues.map((i) => i.message),
      },
    };
  }

  const input = parsed.data;
  if (!hasUsableInput(input)) {
    return {
      status: 400,
      errorBody: {
        error:
          'Please describe your situation, record a voice note, or attach a file before analyzing.',
      },
    };
  }

  const hasKey = hasKeyOverride ?? Boolean(getGeminiApiKey());
  const useDemo = input.preferredMode === 'demo' || !hasKey;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        if (useDemo) {
          sendEvent('progress', {
            type: 'stage',
            stepIndex: 0,
            message: 'Reading your text, attachments, and edits (Demo Mode)...',
          });
          await new Promise((r) => setTimeout(r, 80));
          sendEvent('progress', {
            type: 'stage',
            stepIndex: 1,
            message: 'Applying provenance labels and safety boundaries...',
          });
          await new Promise((r) => setTimeout(r, 80));
          sendEvent('progress', {
            type: 'stage',
            stepIndex: 2,
            message: 'Ordering actions by urgency and building checklist...',
          });
          const demoResult = buildDemoAnalysis(input);
          sendEvent('result', demoResult);
        } else {
          const result = await analyzeWithGeminiStream(input, (ev) => {
            sendEvent('progress', ev);
          });
          sendEvent('result', result);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unexpected Gemini streaming error.';
        console.error('[CivicAid /api/analyze/stream error]', message);
        sendEvent('error', {
          error:
            'Unable to reach live Gemini analysis right now. You can retry or switch to Demo Mode.',
          details: message,
        });
      } finally {
        controller.close();
      }
    },
  });

  return { status: 200, stream };
}

export async function handleTtsPayload(
  rawBody: unknown,
  hasKeyOverride?: boolean,
): Promise<{ status: number; body: unknown }> {
  const parsed = ttsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid TTS text payload.' } };
  }

  const hasKey = hasKeyOverride ?? Boolean(getGeminiApiKey());
  const useDemo = parsed.data.preferredMode === 'demo' || !hasKey;
  if (useDemo) {
    return { status: 200, body: { mode: 'browser_fallback' } };
  }

  try {
    const audio = await synthesizeSpeechWithGemini(parsed.data.text);
    return { status: 200, body: { mode: 'gemini_tts', ...audio } };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'TTS generation failed.';
    console.warn('[CivicAid /api/tts fallback]', message);
    return {
      status: 200,
      body: { mode: 'browser_fallback', notice: message },
    };
  }
}
