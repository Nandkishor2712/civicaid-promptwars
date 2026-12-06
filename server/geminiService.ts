import { GoogleGenAI } from '@google/genai';
import type {
  AnalyzeRequest,
  CivicAidAnalysis,
  ResourceLink,
  TargetLanguage,
} from '../shared/types.js';
import { geminiResponseJsonSchema } from './schema.js';
import { classifyDomainTrust } from './trustUtils.js';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FAST_LITE_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';

export function getRuntimeEnv(name: string): string | undefined {
  const netlifyGlobal = (
    globalThis as {
      Netlify?: { env?: { get(key: string): string | undefined } };
    }
  ).Netlify;
  const netlifyVal = netlifyGlobal?.env?.get(name);
  if (netlifyVal && netlifyVal.trim().length > 0) {
    return netlifyVal.trim();
  }
  const nodeVal = process.env[name];
  return nodeVal && nodeVal.trim().length > 0 ? nodeVal.trim() : undefined;
}

export function getGeminiApiKey(): string | undefined {
  return getRuntimeEnv('GEMINI_API_KEY') || getRuntimeEnv('GOOGLE_API_KEY');
}

const LANGUAGE_MAP: Record<TargetLanguage, string> = {
  en: 'English',
  es: 'Spanish',
  hi: 'Hindi',
  fr: 'French',
  ar: 'Arabic',
  zh: 'Simplified Chinese',
};

const SYSTEM_INSTRUCTION = `You are CivicAid, an inclusive civic and personal-preparedness assistant that turns messy, unstructured real-world inputs (text, voice notes, photos, public notices, weather/traffic updates, and medical-history notes) into clear, verified, practical next steps.

CRITICAL SAFETY & TRUST RULES:
1. PROVENANCE DISTINCTION: Every fact, action, and claim must clearly distinguish:
   - "user_provided": Directly stated in the user's text, voice/audio, attached photo/document, edited facts, or follow-up answers.
   - "sourced_fact": Verified via the Google Search tool during this request (include sourceName and sourceUrl). Never mark anything as "sourced_fact" or "google_search_verified" unless you actually verified it via Google Search results in this turn.
   - "ai_suggestion": Helpful synthesis, prioritization, or recommendation not directly verified against an external source.
2. HONEST UNCERTAINTY: If dates, locations, addresses, closures, or statuses are missing or ambiguous, explicitly list them under "uncertainties" and ask concise, focused "followUpQuestions" (1-4 questions).
3. MEDICAL SAFETY: If the input involves symptoms, medications, lab values, or clinician visits:
   - Set safety.isMedical = true.
   - Set safety.medicalNotice clearly stating CivicAid only organizes notes and suggests questions for a qualified clinician; it does NOT diagnose, prescribe, or replace professional medical care.
   - Populate safety.clinicianQuestions with 3-5 clear, respectful questions the user can ask their clinician.
   - Never advise stopping or changing prescribed medications on your own.
4. EMERGENCY SAFETY: If the input indicates active danger, severe weather threat, flood/electrical/gas hazard, fire, or urgent medical red flags (e.g., chest pain, severe trouble breathing, fainting, active violence):
   - Set safety.isEmergency = true.
   - Set safety.emergencyInstruction clearly telling the user to contact local emergency services (e.g., 911 or local equivalent) immediately if anyone is in danger. NEVER imply CivicAid has contacted emergency services.
5. NO AUTO-ACTIONS: Set safety.confirmationWarning reminding the user CivicAid will not submit forms, contact services, or share personal details without explicit user confirmation. For actions with requiresConfirmation=true, provide a helpful, concise "callScript" the user can review and say or send themselves.
6. ACTION ORDERING: Order "actions" from highest urgency and lowest effort first ("immediate" -> "urgent" -> "soon" -> "routine").
7. RESOURCES: Only provide real, official, authoritative URLs (such as .gov, .org, official transit/utility/public health portals) found via Google Search or well-known official public safety portals. Set verificationStatus to "google_search_verified" only if retrieved via Google Search in this turn; otherwise use "official_directory" or "unverified_suggestion".`;

const JSON_FALLBACK_INSTRUCTION = `${SYSTEM_INSTRUCTION}

OUTPUT FORMAT REQUIREMENT:
Return ONLY valid JSON matching this top-level structure (no markdown code fences, no extra prose):
{
  "category": "emergency_weather" | "traffic_disruption" | "public_notice" | "medical_prep" | "general",
  "title": string,
  "summary": string,
  "summaryProvenanceNote": string,
  "safety": { "isEmergency": boolean, "emergencyReason"?: string, "emergencyInstruction"?: string, "isMedical": boolean, "medicalNotice"?: string, "clinicianQuestions"?: string[], "confirmationWarning"?: string },
  "facts": [{ "id": string, "label": string, "value": string, "provenance": "user_provided" | "sourced_fact" | "ai_suggestion", "sourceName"?: string, "sourceUrl"?: string, "confidenceNote"?: string }],
  "uncertainties": [{ "id": string, "description": string, "impact": string }],
  "followUpQuestions": [{ "id": string, "question": string, "whyItMatters": string, "placeholder"?: string }],
  "actions": [{ "id": string, "title": string, "description": string, "urgency": "immediate" | "urgent" | "soon" | "routine", "effort": "low" | "medium" | "high", "timeframe": string, "provenance": "user_provided" | "sourced_fact" | "ai_suggestion", "sourceName"?: string, "sourceUrl"?: string, "requiresConfirmation"?: boolean, "callScript"?: string }],
  "resources": [{ "id": string, "name": string, "description": string, "url": string, "contactInfo"?: string, "sourceAttribution": string, "verificationStatus": "google_search_verified" | "official_directory" | "unverified_suggestion" }],
  "checklist": [{ "id": string, "text": string, "urgency": "immediate" | "urgent" | "soon" | "routine", "provenance": "user_provided" | "sourced_fact" | "ai_suggestion" }]
}`;

type InteractionContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: string }
  | { type: 'audio'; data: string; mime_type: string }
  | { type: 'document'; data: string; mime_type: string };

interface ExtractedGrounding {
  queries: string[];
  citations: Array<{ url: string; title?: string }>;
}

export type StreamProgressEvent =
  | { type: 'stage'; stepIndex: number; message: string }
  | { type: 'search_query'; query: string }
  | { type: 'thought'; text: string };

async function extractSdkErrorDetails(err: unknown): Promise<string> {
  if (!err || typeof err !== 'object') {
    return String(err);
  }
  const e = err as {
    message?: string;
    status?: number;
    statusCode?: number;
    body?: string;
    error?: { message?: string };
    data$?: { error?: { message?: string }; message?: string };
    httpMeta?: { response?: { text?: () => Promise<string>; clone?: () => { text?: () => Promise<string> } } };
  };

  let responseText = '';
  try {
    const resp = e.httpMeta?.response;
    if (resp?.clone) {
      responseText = (await resp.clone().text?.()) || '';
    } else if (resp?.text) {
      responseText = (await resp.text()) || '';
    }
  } catch {
    // ignore stream already read
  }

  return (
    responseText ||
    e.error?.message ||
    e.data$?.error?.message ||
    e.data$?.message ||
    e.body ||
    e.message ||
    'Unknown Gemini API error'
  );
}

function buildInputBlocks(
  req: AnalyzeRequest,
  now: string,
): InteractionContentBlock[] {
  const readingLevel = req.readingLevel ?? 'standard';
  const targetLanguage = req.targetLanguage ?? 'en';

  const promptParts: string[] = [
    `Current timestamp (UTC): ${now}`,
    'Analyze the following unstructured real-world situation and return the structured JSON response.',
  ];

  if (readingLevel === 'simple') {
    promptParts.push(
      'READABILITY REQUIREMENT: Write all titles, summaries, action descriptions, uncertainties, and checklist items in plain, accessible language (around a 6th-grade reading level) with short sentences and zero unnecessary jargon.',
    );
  }

  if (targetLanguage !== 'en') {
    promptParts.push(
      `LANGUAGE REQUIREMENT: Write all human-readable JSON string fields (title, summary, summaryProvenanceNote, safety notices, clinicianQuestions, fact labels/values, uncertainties, followUpQuestions, action titles/descriptions/callScript, resource descriptions, checklist text) in ${LANGUAGE_MAP[targetLanguage]}. Keep JSON keys and enum values in English.`,
    );
  }

  if (req.locationContext?.trim()) {
    promptParts.push(
      `User-consented location context: ${req.locationContext.trim()}`,
    );
  }

  if (req.inputText.trim()) {
    promptParts.push(`User input:\n"""\n${req.inputText.trim()}\n"""`);
  }

  if (req.editedFacts && req.editedFacts.length > 0) {
    promptParts.push(
      `User-verified / edited facts (treat these as authoritative user corrections):\n${JSON.stringify(
        req.editedFacts.map((f) => ({
          label: f.label,
          value: f.value,
          provenance: f.provenance,
        })),
        null,
        2,
      )}`,
    );
  }

  if (req.followUpAnswers && req.followUpAnswers.length > 0) {
    const answered = req.followUpAnswers.filter((a) => a.answer.trim().length > 0);
    if (answered.length > 0) {
      promptParts.push(
        `User answers to follow-up questions:\n${answered
          .map((a) => `- Q: ${a.question}\n  A: ${a.answer.trim()}`)
          .join('\n')}`,
      );
    }
  }

  const inputBlocks: InteractionContentBlock[] = [
    { type: 'text', text: promptParts.join('\n\n') },
  ];

  for (const att of req.attachments) {
    if (att.textContent && att.textContent.trim()) {
      inputBlocks.push({
        type: 'text',
        text: `Attached text file "${att.name}" (${att.mimeType}):\n"""\n${att.textContent}\n"""`,
      });
    } else if (att.dataBase64) {
      // Gemini image blocks accept raster formats (PNG/JPEG/WEBP/HEIC); decode SVG markup as text
      if (att.mimeType === 'image/svg+xml') {
        const svgText = Buffer.from(att.dataBase64, 'base64').toString('utf8');
        inputBlocks.push({
          type: 'text',
          text: `Attached SVG notice/diagram "${att.name}":\n"""\n${svgText.slice(0, 20_000)}\n"""`,
        });
      } else if (att.kind === 'image') {
        inputBlocks.push({
          type: 'image',
          data: att.dataBase64,
          mime_type: att.mimeType,
        });
      } else if (att.kind === 'audio') {
        inputBlocks.push({
          type: 'audio',
          data: att.dataBase64,
          mime_type: att.mimeType,
        });
      } else {
        inputBlocks.push({
          type: 'document',
          data: att.dataBase64,
          mime_type: att.mimeType,
        });
      }
    }
  }

  return inputBlocks;
}

function extractGroundingMetadata(interaction: unknown): ExtractedGrounding {
  const queries: string[] = [];
  const citations: Array<{ url: string; title?: string }> = [];

  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps;
  if (!Array.isArray(steps)) {
    return { queries, citations };
  }

  for (const step of steps) {
    if (step.type === 'google_search_call') {
      const args = step.arguments as { queries?: unknown } | undefined;
      if (Array.isArray(args?.queries)) {
        for (const q of args.queries) {
          if (typeof q === 'string' && q.trim()) {
            queries.push(q.trim());
          }
        }
      }
    }
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string') {
              citations.push({
                url: ann.url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }

  return { queries, citations };
}

function parseJsonObjectFromOutput(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as Record<string, unknown>;
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(
        trimmed.slice(firstBrace, lastBrace + 1),
      ) as Record<string, unknown>;
    }
    throw new Error('Gemini output was not valid JSON.');
  }
}

function normalizeGeminiAnalysis(
  rawText: string,
  grounding: ExtractedGrounding,
  now: string,
  req: AnalyzeRequest,
  modelUsed: string,
): CivicAidAnalysis {
  const parsed = parseJsonObjectFromOutput(rawText) as unknown as Omit<
    CivicAidAnalysis,
    'id' | 'createdAt' | 'mode' | 'modelUsed' | 'groundingUsed' | 'groundingQueries'
  >;

  const groundingUsed =
    grounding.queries.length > 0 || grounding.citations.length > 0;
  const primaryQuery = grounding.queries[0];

  const normalizedFacts = (parsed.facts ?? []).map((f, idx) => ({
    ...f,
    id: f.id || `fact-${idx + 1}`,
    checkedAt: f.provenance === 'sourced_fact' ? now : f.checkedAt ?? now,
    provenance:
      f.provenance === 'sourced_fact' && !groundingUsed && !f.sourceUrl
        ? 'ai_suggestion'
        : f.provenance,
  }));

  const normalizedResources: ResourceLink[] = (parsed.resources ?? []).map(
    (r, idx) => {
      const verified =
        r.verificationStatus === 'google_search_verified' && groundingUsed;
      return {
        ...r,
        id: r.id || `res-${idx + 1}`,
        checkedAt: now,
        domainTrust: classifyDomainTrust(r.url),
        matchedQuery: verified ? primaryQuery : undefined,
        verificationStatus:
          r.verificationStatus === 'google_search_verified' && !groundingUsed
            ? 'official_directory'
            : r.verificationStatus,
      };
    },
  );

  for (const cite of grounding.citations) {
    const alreadyListed = normalizedResources.some(
      (r) => r.url.toLowerCase() === cite.url.toLowerCase(),
    );
    if (!alreadyListed) {
      normalizedResources.push({
        id: `res-cite-${normalizedResources.length + 1}`,
        name: cite.title || cite.url,
        description: 'Grounded web source consulted during Gemini analysis.',
        url: cite.url,
        sourceAttribution: 'Google Search Grounding Citation',
        verificationStatus: 'google_search_verified',
        domainTrust: classifyDomainTrust(cite.url),
        matchedQuery: primaryQuery,
        checkedAt: now,
      });
    }
  }

  return {
    id: `gemini-${Date.now()}`,
    createdAt: now,
    mode: 'live_gemini',
    modelUsed,
    groundingUsed,
    groundingQueries: grounding.queries,
    readingLevel: req.readingLevel ?? 'standard',
    targetLanguage: req.targetLanguage ?? 'en',
    category: parsed.category ?? 'general',
    title: parsed.title ?? 'CivicAid Action Plan',
    summary: parsed.summary ?? '',
    summaryProvenanceNote:
      parsed.summaryProvenanceNote ??
      'Summary synthesized from your input and available grounding results.',
    safety: parsed.safety ?? { isEmergency: false, isMedical: false },
    facts: normalizedFacts,
    uncertainties: parsed.uncertainties ?? [],
    followUpQuestions: parsed.followUpQuestions ?? [],
    actions: (parsed.actions ?? []).map((a, idx) => ({
      ...a,
      id: a.id || `act-${idx + 1}`,
      checkedAt: a.provenance === 'sourced_fact' ? now : a.checkedAt,
    })),
    resources: normalizedResources,
    checklist: (parsed.checklist ?? []).map((c, idx) => ({
      ...c,
      id: c.id || `chk-${idx + 1}`,
      completed: false,
    })),
  };
}

interface InteractionAttempt {
  model: string;
  useTools: boolean;
  useSchema: boolean;
}

const ATTEMPTS: InteractionAttempt[] = [
  { model: GEMINI_MODEL, useTools: true, useSchema: true },
  { model: GEMINI_FALLBACK_MODEL, useTools: true, useSchema: true },
  { model: GEMINI_FALLBACK_MODEL, useTools: true, useSchema: false },
  { model: GEMINI_FALLBACK_MODEL, useTools: false, useSchema: true },
  { model: GEMINI_FAST_LITE_MODEL, useTools: false, useSchema: true },
];

const FAST_REQUEST_OPTIONS = {
  timeout_ms: 18_000,
  retry_codes: [] as string[],
};

export async function analyzeWithGemini(
  req: AnalyzeRequest,
): Promise<CivicAidAnalysis> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  const now = new Date().toISOString();
  const inputBlocks = buildInputBlocks(req, now);
  let lastError = 'Gemini request failed.';

  for (const attempt of ATTEMPTS) {
    try {
      const interaction = await ai.interactions.create(
        {
          model: attempt.model,
          system_instruction: attempt.useSchema
            ? SYSTEM_INSTRUCTION
            : JSON_FALLBACK_INSTRUCTION,
          input: inputBlocks,
          ...(attempt.useTools ? { tools: [{ type: 'google_search' }] } : {}),
          ...(attempt.useSchema
            ? {
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: geminiResponseJsonSchema as Record<string, unknown>,
                },
              }
            : {}),
        },
        FAST_REQUEST_OPTIONS as Record<string, unknown>,
      );

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error('Gemini returned an empty response.');
      }
      const grounding = extractGroundingMetadata(interaction);
      return normalizeGeminiAnalysis(
        rawText,
        grounding,
        now,
        req,
        attempt.model,
      );
    } catch (err) {
      lastError = await extractSdkErrorDetails(err);
      console.warn(
        `[CivicAid Gemini unary attempt failed] model=${attempt.model} tools=${attempt.useTools} schema=${attempt.useSchema}: ${lastError}`,
      );
    }
  }

  throw new Error(lastError);
}

export async function analyzeWithGeminiStream(
  req: AnalyzeRequest,
  onProgress: (ev: StreamProgressEvent) => void,
): Promise<CivicAidAnalysis> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  const now = new Date().toISOString();
  const inputBlocks = buildInputBlocks(req, now);

  onProgress({
    type: 'stage',
    stepIndex: 0,
    message: 'Sending input & media to Gemini 4 Hydrogen...',
  });

  let lastError = 'Gemini stream failed.';

  for (let idx = 0; idx < ATTEMPTS.length; idx += 1) {
    const attempt = ATTEMPTS[idx];
    if (idx > 0) {
      onProgress({
        type: 'stage',
        stepIndex: 0,
        message: `Primary model busy; trying ${attempt.model}${attempt.useTools ? ' with Google Search' : ''}...`,
      });
    }
    try {
      const stream = await ai.interactions.create(
        {
          model: attempt.model,
          system_instruction: attempt.useSchema
            ? SYSTEM_INSTRUCTION
            : JSON_FALLBACK_INSTRUCTION,
          input: inputBlocks,
          ...(attempt.useTools ? { tools: [{ type: 'google_search' }] } : {}),
          ...(attempt.useSchema
            ? {
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: geminiResponseJsonSchema as Record<string, unknown>,
                },
              }
            : {}),
          stream: true,
        },
        FAST_REQUEST_OPTIONS as Record<string, unknown>,
      );

      let rawText = '';
      let completedInteraction: unknown = null;
      const collectedQueries: string[] = [];
      let movedToStructureStage = false;

      for await (const event of stream as AsyncIterable<Record<string, unknown>>) {
        const evType = event.event_type;
        if (evType === 'step.start') {
          const step = event.step as Record<string, unknown> | undefined;
          if (step?.type === 'google_search_call') {
            onProgress({
              type: 'stage',
              stepIndex: 1,
              message: 'Checking live public information via Google Search...',
            });
          }
        } else if (evType === 'step.delta') {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (delta?.type === 'text' && typeof delta.text === 'string') {
            if (!movedToStructureStage) {
              movedToStructureStage = true;
              onProgress({
                type: 'stage',
                stepIndex: 2,
                message: 'Structuring facts, safety notices & action checklist...',
              });
            }
            rawText += delta.text;
          } else if (
            delta?.type === 'thought_summary' &&
            typeof delta.text === 'string'
          ) {
            onProgress({ type: 'thought', text: delta.text });
          }
        } else if (evType === 'step.stop') {
          const step = event.step as Record<string, unknown> | undefined;
          if (step?.type === 'google_search_call') {
            const args = step.arguments as { queries?: unknown } | undefined;
            if (Array.isArray(args?.queries)) {
              for (const q of args.queries) {
                if (typeof q === 'string' && q.trim()) {
                  collectedQueries.push(q.trim());
                  onProgress({ type: 'search_query', query: q.trim() });
                }
              }
            }
          }
        } else if (evType === 'interaction.completed') {
          completedInteraction = event.interaction;
        }
      }

      const finalOutputText =
        (completedInteraction as { output_text?: string } | null)?.output_text ||
        rawText;

      if (!finalOutputText) {
        throw new Error('Gemini stream ended without structured output.');
      }

      const grounding = extractGroundingMetadata(completedInteraction);
      for (const q of collectedQueries) {
        if (!grounding.queries.includes(q)) {
          grounding.queries.push(q);
        }
      }

      return normalizeGeminiAnalysis(
        finalOutputText,
        grounding,
        now,
        req,
        attempt.model,
      );
    } catch (err) {
      lastError = await extractSdkErrorDetails(err);
      console.warn(
        `[CivicAid Gemini stream attempt failed] model=${attempt.model} tools=${attempt.useTools} schema=${attempt.useSchema}: ${lastError}`,
      );
    }
  }

  throw new Error(lastError);
}

export async function synthesizeSpeechWithGemini(
  text: string,
): Promise<{ audioBase64: string; mimeType: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
  });

  const cleanText = text.trim().slice(0, 3500);
  const interaction = await ai.interactions.create({
    model: GEMINI_TTS_MODEL,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'calm, clear, and supportive',
              },
            ],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: 'Kore' }],
    } as Record<string, unknown>,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('TTS model returned no audio data.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}
