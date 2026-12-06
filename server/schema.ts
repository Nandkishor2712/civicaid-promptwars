import { z } from 'zod';

export const attachmentInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(120),
  size: z.number().nonnegative().max(12 * 1024 * 1024),
  kind: z.enum(['image', 'audio', 'document']),
  dataBase64: z.string().optional(),
  textContent: z.string().max(100_000).optional(),
});

export const followUpAnswerSchema = z.object({
  questionId: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().max(4000),
});

export const civicFactSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(160),
  value: z.string().min(1).max(2000),
  provenance: z.enum(['user_provided', 'sourced_fact', 'ai_suggestion']),
  sourceName: z.string().optional(),
  sourceUrl: z.string().optional(),
  checkedAt: z.string().optional(),
  confidenceNote: z.string().optional(),
  userEdited: z.boolean().optional(),
});

export const analyzeRequestSchema = z.object({
  inputText: z.string().max(40_000).default(''),
  attachments: z.array(attachmentInputSchema).max(6).default([]),
  locationContext: z.string().max(200).optional(),
  followUpAnswers: z.array(followUpAnswerSchema).max(10).optional(),
  editedFacts: z.array(civicFactSchema).max(40).optional(),
  preferredMode: z.enum(['auto', 'demo']).optional(),
  scenarioHint: z
    .enum([
      'emergency_weather',
      'traffic_disruption',
      'public_notice',
      'medical_prep',
      'general',
    ])
    .optional(),
  readingLevel: z.enum(['standard', 'simple']).optional(),
  targetLanguage: z.enum(['en', 'es', 'hi', 'fr', 'ar', 'zh']).optional(),
});

export const geminiResponseJsonSchema = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: [
        'emergency_weather',
        'traffic_disruption',
        'public_notice',
        'medical_prep',
        'general',
      ],
      description: 'Best matching civic category for the user situation.',
    },
    title: {
      type: 'string',
      description: 'Short, plain-language title summarizing the situation.',
    },
    summary: {
      type: 'string',
      description:
        'Concise 2-4 sentence plain-language summary of what the user input says without overclaiming unverified facts.',
    },
    summaryProvenanceNote: {
      type: 'string',
      description:
        'Clear note stating which parts of the summary came from user input versus sourced verification.',
    },
    safety: {
      type: 'object',
      properties: {
        isEmergency: { type: 'boolean' },
        emergencyReason: { type: 'string' },
        emergencyInstruction: { type: 'string' },
        isMedical: { type: 'boolean' },
        medicalNotice: { type: 'string' },
        clinicianQuestions: {
          type: 'array',
          items: { type: 'string' },
        },
        confirmationWarning: { type: 'string' },
      },
      required: ['isEmergency', 'isMedical'],
    },
    facts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          value: { type: 'string' },
          provenance: {
            type: 'string',
            enum: ['user_provided', 'sourced_fact', 'ai_suggestion'],
          },
          sourceName: { type: 'string' },
          sourceUrl: { type: 'string' },
          confidenceNote: { type: 'string' },
        },
        required: ['id', 'label', 'value', 'provenance'],
      },
    },
    uncertainties: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          description: { type: 'string' },
          impact: { type: 'string' },
        },
        required: ['id', 'description', 'impact'],
      },
    },
    followUpQuestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          question: { type: 'string' },
          whyItMatters: { type: 'string' },
          placeholder: { type: 'string' },
        },
        required: ['id', 'question', 'whyItMatters'],
      },
    },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          urgency: {
            type: 'string',
            enum: ['immediate', 'urgent', 'soon', 'routine'],
          },
          effort: { type: 'string', enum: ['low', 'medium', 'high'] },
          timeframe: { type: 'string' },
          provenance: {
            type: 'string',
            enum: ['user_provided', 'sourced_fact', 'ai_suggestion'],
          },
          sourceName: { type: 'string' },
          sourceUrl: { type: 'string' },
          requiresConfirmation: { type: 'boolean' },
          callScript: {
            type: 'string',
            description:
              'Optional short ready-to-copy phone script or message draft for confirmation-gated actions.',
          },
        },
        required: [
          'id',
          'title',
          'description',
          'urgency',
          'effort',
          'timeframe',
          'provenance',
        ],
      },
    },
    resources: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          url: { type: 'string' },
          contactInfo: { type: 'string' },
          sourceAttribution: { type: 'string' },
          verificationStatus: {
            type: 'string',
            enum: [
              'google_search_verified',
              'official_directory',
              'unverified_suggestion',
            ],
          },
        },
        required: [
          'id',
          'name',
          'description',
          'url',
          'sourceAttribution',
          'verificationStatus',
        ],
      },
    },
    checklist: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
          urgency: {
            type: 'string',
            enum: ['immediate', 'urgent', 'soon', 'routine'],
          },
          provenance: {
            type: 'string',
            enum: ['user_provided', 'sourced_fact', 'ai_suggestion'],
          },
        },
        required: ['id', 'text', 'urgency', 'provenance'],
      },
    },
  },
  required: [
    'category',
    'title',
    'summary',
    'summaryProvenanceNote',
    'safety',
    'facts',
    'uncertainties',
    'followUpQuestions',
    'actions',
    'resources',
    'checklist',
  ],
} as const;
