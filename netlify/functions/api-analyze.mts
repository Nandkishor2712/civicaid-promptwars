import type { Config } from '@netlify/functions';
import {
  handleAnalyzePayload,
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
  const result = await handleAnalyzePayload(rawBody, hasKey);
  return Response.json(result.body, {
    status: result.status,
    headers: SECURITY_HEADERS,
  });
};

export const config: Config = {
  path: '/api/analyze',
  method: ['POST'],
};
