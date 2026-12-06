import type { Config } from '@netlify/functions';
import {
  createAnalyzeSseStream,
  SECURITY_HEADERS,
} from '../../server/analysisHandlers.js';

export default async (req: Request) => {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  const hasKey = Boolean(
    Netlify.env.get('GEMINI_API_KEY') || Netlify.env.get('GOOGLE_API_KEY'),
  );
  const outcome = createAnalyzeSseStream(rawBody, hasKey);
  if (outcome.status === 400) {
    return Response.json(outcome.errorBody, {
      status: 400,
      headers: SECURITY_HEADERS,
    });
  }

  return new Response(outcome.stream, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
};

export const config: Config = {
  path: '/api/analyze/stream',
  method: ['POST'],
};
