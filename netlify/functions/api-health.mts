import type { Config } from '@netlify/functions';
import {
  buildHealthPayload,
  SECURITY_HEADERS,
} from '../../server/analysisHandlers.js';

export default async () => {
  const hasKey = Boolean(
    Netlify.env.get('GEMINI_API_KEY') || Netlify.env.get('GOOGLE_API_KEY'),
  );
  return Response.json(buildHealthPayload(hasKey), {
    headers: SECURITY_HEADERS,
  });
};

export const config: Config = {
  path: '/api/health',
  method: ['GET'],
};
