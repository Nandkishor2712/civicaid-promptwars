import type {
  AnalyzeRequest,
  CivicAidAnalysis,
  CivicFact,
  JourneyCategory,
  TargetLanguage,
} from '../shared/types.js';
import {
  buildEmergencyWeatherDemo,
  buildMedicalPrepDemo,
  buildPublicNoticeDemo,
  buildTrafficDisruptionDemo,
} from './demoScenarios.js';
import { classifyDomainTrust } from './trustUtils.js';

const LANGUAGE_NAMES: Record<TargetLanguage, string> = {
  en: 'English',
  es: 'Spanish (Español)',
  hi: 'Hindi (हिन्दी)',
  fr: 'French (Français)',
  ar: 'Arabic (العربية)',
  zh: 'Chinese (中文)',
};

function detectCategory(req: AnalyzeRequest): JourneyCategory {
  if (req.scenarioHint && req.scenarioHint !== 'general') {
    return req.scenarioHint;
  }
  const combined = `${req.inputText} ${req.attachments
    .map((a) => `${a.name} ${a.textContent ?? ''}`)
    .join(' ')}`.toLowerCase();

  if (
    /\b(flood|hurricane|tornado|wildfire|earthquake|evacuat|power out|downed line|storm|shelter|flash flood|911|gas leak|carbon monoxide|smoke|chest pain|can't breathe)\b/.test(
      combined,
    )
  ) {
    return 'emergency_weather';
  }
  if (
    /\b(traffic|highway|i-\d+|detour|bus|train|transit|commute|flight|bridge closed|lane closed|accident|delay|road closure)\b/.test(
      combined,
    )
  ) {
    return 'traffic_disruption';
  }
  if (
    /\b(boil water|public notice|municipal|ordinance|utility|shutoff|benefit|renewal|irs|dmv|citation|hearing|water advisory|city hall|permit|deadline)\b/.test(
      combined,
    )
  ) {
    return 'public_notice';
  }
  if (
    /\b(doctor|clinician|appointment|medication|mg|metformin|lisinopril|prescription|symptom|blood pressure|lab|a1c|clinic|medical|allergy|diagnosis|nurse|visit)\b/.test(
      combined,
    )
  ) {
    return 'medical_prep';
  }
  return 'general';
}

function mergeUserEditsAndFollowUps(
  base: CivicAidAnalysis,
  req: AnalyzeRequest,
): CivicAidAnalysis {
  const now = new Date().toISOString();
  let facts: CivicFact[] = [...base.facts];

  if (req.editedFacts && req.editedFacts.length > 0) {
    facts = req.editedFacts.map((f) => ({
      ...f,
      checkedAt: f.checkedAt ?? now,
    }));
  }

  if (req.locationContext && req.locationContext.trim()) {
    const loc = req.locationContext.trim();
    const existingIdx = facts.findIndex(
      (f) =>
        f.id === 'fact-location-context' ||
        f.label.toLowerCase().startsWith('location context'),
    );
    const locFact: CivicFact = {
      id: 'fact-location-context',
      label: 'Location context (user-permitted)',
      value: loc,
      provenance: 'user_provided',
      checkedAt: now,
    };
    if (existingIdx >= 0) {
      facts[existingIdx] = locFact;
    } else {
      facts.unshift(locFact);
    }
  }

  if (req.attachments.length > 0) {
    const attachmentSummary = req.attachments
      .map(
        (a) =>
          `${a.name} (${a.kind}, ${Math.max(1, Math.round(a.size / 1024))} KB)`,
      )
      .join('; ');
    if (!facts.some((f) => f.id === 'fact-attachments')) {
      facts.push({
        id: 'fact-attachments',
        label: 'Attached files',
        value: attachmentSummary,
        provenance: 'user_provided',
        checkedAt: now,
        confidenceNote:
          'Demo Mode cannot inspect pixels or raw audio bytes with Gemini; add key text details or configure GEMINI_API_KEY for multimodal vision/audio parsing.',
      });
    }
  }

  const answeredFollowUps = (req.followUpAnswers ?? []).filter(
    (a) => a.answer.trim().length > 0,
  );

  for (const ans of answeredFollowUps) {
    const id = `fact-followup-${ans.questionId}`;
    const nextFact: CivicFact = {
      id,
      label: `Follow-up: ${ans.question}`,
      value: ans.answer.trim(),
      provenance: 'user_provided',
      checkedAt: now,
    };
    const existingIdx = facts.findIndex((f) => f.id === id);
    if (existingIdx >= 0) {
      facts[existingIdx] = nextFact;
    } else {
      facts.push(nextFact);
    }
  }

  const answeredIds = new Set(answeredFollowUps.map((a) => a.questionId));
  const factIds = new Set(facts.map((f) => f.id));
  const remainingQuestions = base.followUpQuestions.filter(
    (q) => !answeredIds.has(q.id) && !factIds.has(`fact-followup-${q.id}`),
  );

  let updatedSummary = base.summary;
  if (answeredFollowUps.length > 0) {
    updatedSummary += ` Additional details provided: ${answeredFollowUps
      .map((a) => a.answer.trim())
      .join('; ')}.`;
  }

  return {
    ...base,
    createdAt: now,
    summary: updatedSummary,
    facts,
    followUpQuestions: remainingQuestions,
  };
}

function buildCustomDemo(
  req: AnalyzeRequest,
  category: JourneyCategory,
  now: string,
): CivicAidAnalysis {
  const raw = req.inputText.trim();
  const excerpt = raw.length > 220 ? `${raw.slice(0, 217)}...` : raw;
  const lower = raw.toLowerCase();
  const isEmergency =
    category === 'emergency_weather' ||
    /\b(911|emergency|bleeding|chest pain|can't breathe|unconscious|fire|gas leak|flood|trapped)\b/.test(
      lower,
    );
  const isMedical =
    category === 'medical_prep' ||
    /\b(doctor|clinic|symptom|medication|pain|dose|mg|prescription|allergy|nurse|hospital)\b/.test(
      lower,
    );

  const snippets = raw
    .split(/[\n.;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6)
    .slice(0, 4);

  const extractedFacts: CivicFact[] =
    snippets.length > 0
      ? snippets.map((s, idx) => ({
          id: `cf-${idx + 1}`,
          label: `Detail ${idx + 1} from your input`,
          value: s,
          provenance: 'user_provided' as const,
          checkedAt: now,
        }))
      : [
          {
            id: 'cf-1',
            label: 'Input received',
            value:
              req.attachments.length > 0
                ? `Uploaded ${req.attachments.length} file(s) without additional typed description.`
                : 'Brief input provided.',
            provenance: 'user_provided' as const,
            checkedAt: now,
          },
        ];

  const titles: Record<JourneyCategory, string> = {
    traffic_disruption: 'Custom Travel & Disruption Action Plan (Demo)',
    public_notice: 'Custom Public Notice Breakdown (Demo)',
    medical_prep: 'Custom Clinician Visit Preparation (Demo)',
    emergency_weather: 'Custom Safety & Emergency Triage (Demo)',
    general: 'Structured Situation Brief & Next Steps (Demo)',
  };

  return {
    id: `demo-custom-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category,
    title: titles[category],
    summary: excerpt
      ? `You shared: "${excerpt}" Because CivicAid is currently running in Demo Mode (no server GEMINI_API_KEY configured), your details have been organized structurally below without live Gemini multimodal parsing or live Google Search verification.`
      : 'You attached files without accompanying text. In Demo Mode, CivicAid cannot inspect image/audio bytes directly; please add text details or configure GEMINI_API_KEY for full multimodal analysis.',
    summaryProvenanceNote:
      'Extracted details reflect your input verbatim; recommended steps and resources below are unverified Demo Mode suggestions until checked with live Gemini + Google Search.',
    safety: {
      isEmergency,
      emergencyReason: isEmergency
        ? 'Your input includes terms often associated with an urgent safety or medical situation.'
        : undefined,
      emergencyInstruction: isEmergency
        ? 'If anyone is in immediate danger or experiencing a medical emergency, contact local emergency services (e.g., 911) immediately. CivicAid does not contact emergency services.'
        : undefined,
      isMedical,
      medicalNotice: isMedical
        ? 'Medical Preparation Notice: CivicAid only helps organize your notes and prepare questions for a qualified clinician. It does not diagnose, prescribe, or replace professional medical care.'
        : undefined,
      clinicianQuestions: isMedical
        ? [
            'Based on these notes and timeline, what warning signs mean I should seek urgent care?',
            'Are any changes needed to my current medications, schedule, or follow-up tests?',
          ]
        : undefined,
      confirmationWarning:
        'Never submit personal data or contact services automatically; review every detail before sharing.',
    },
    facts: extractedFacts,
    uncertainties: [
      {
        id: 'cu-1',
        description:
          'Live web verification was not performed because Demo Mode has no GEMINI_API_KEY.',
        impact:
          'Official hours, advisories, and local phone numbers must be verified directly.',
      },
      {
        id: 'cu-2',
        description: 'Exact location, deadline, or target agency may still be missing.',
        impact:
          'Adding location or timeline helps narrow down official local resources.',
      },
    ],
    followUpQuestions: [
      {
        id: 'cq-1',
        question: 'What city, county, or agency is involved?',
        whyItMatters: 'Needed to identify the right official local service.',
        placeholder: 'e.g., Seattle, WA / Metro Transit',
      },
      {
        id: 'cq-2',
        question: 'What is the most urgent deadline or constraint?',
        whyItMatters: 'Helps order immediate vs. later checklist steps.',
        placeholder: 'e.g., Need to arrive by 3:00 PM today',
      },
    ],
    actions: [
      {
        id: 'ca-1',
        title: 'Confirm immediate safety and urgent deadlines first',
        description: isEmergency
          ? 'Prioritize personal safety and contact 911/local emergency responders if there is any immediate threat.'
          : 'Identify any hard deadline today and verify the primary official phone number or portal before acting.',
        urgency: isEmergency ? 'immediate' : 'urgent',
        effort: 'low',
        timeframe: 'Next 5–10 min',
        provenance: 'ai_suggestion',
      },
      {
        id: 'ca-2',
        title: 'Review and edit the extracted facts above',
        description:
          'Correct any missing dates, names, or constraints in the Fact Editor and answer the follow-up questions to refine your checklist.',
        urgency: 'soon',
        effort: 'low',
        timeframe: 'Next 5 min',
        provenance: 'ai_suggestion',
      },
    ],
    resources: [
      {
        id: 'cr-1',
        name: '211 Community Helpline',
        description:
          'Connects residents to verified local emergency, utility, transit, and health resources.',
        url: 'https://www.211.org/',
        contactInfo: 'Dial 211 (US/Canada)',
        sourceAttribution: 'United Way 211 (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'cr-2',
        name: 'USA.gov Official Services Finder',
        description:
          'Directory of official local, state, and federal public agencies.',
        url: 'https://www.usa.gov/',
        sourceAttribution: 'U.S. General Services Administration (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'cc-1',
        text: 'Verify key dates, addresses, and phone numbers from the original source',
        urgency: 'urgent',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'cc-2',
        text: 'Add missing location or deadline details and update guidance',
        urgency: 'soon',
        completed: false,
        provenance: 'ai_suggestion',
      },
    ],
    demoNotice:
      'Demo Mode active: Your custom input was parsed locally without Gemini AI. Set GEMINI_API_KEY in .env on the server for live multimodal analysis and Google Search grounding.',
  };
}

function applyTrustAndReadingOptions(
  analysis: CivicAidAnalysis,
  req: AnalyzeRequest,
): CivicAidAnalysis {
  const readingLevel = req.readingLevel ?? 'standard';
  const targetLanguage = req.targetLanguage ?? 'en';

  const enrichedResources = analysis.resources.map((r) => ({
    ...r,
    domainTrust: r.domainTrust ?? classifyDomainTrust(r.url),
  }));

  let summary = analysis.summary;
  let demoNotice = analysis.demoNotice;

  if (readingLevel === 'simple') {
    const firstSentence = summary.split(/(?<=[.!?])\s+/)[0] ?? summary;
    summary = `Plain-language view: ${firstSentence} Focus on the Immediate steps first, then check the official links below.`;
  }

  if (targetLanguage !== 'en') {
    const langLabel = LANGUAGE_NAMES[targetLanguage];
    demoNotice = `${demoNotice ?? ''} Full ${langLabel} translation is available in Live Gemini mode (set GEMINI_API_KEY in .env). Demo Mode keeps English text so offline medical and emergency terms are never mistranslated.`.trim();
  }

  return {
    ...analysis,
    summary,
    demoNotice,
    readingLevel,
    targetLanguage,
    resources: enrichedResources,
  };
}

export function buildDemoAnalysis(req: AnalyzeRequest): CivicAidAnalysis {
  const now = new Date().toISOString();
  const category = detectCategory(req);
  const textLower = req.inputText.toLowerCase();

  let base: CivicAidAnalysis;
  if (
    req.scenarioHint === 'emergency_weather' ||
    (category === 'emergency_weather' &&
      textLower.includes('insulin') &&
      textLower.includes('central high'))
  ) {
    base = buildEmergencyWeatherDemo(now);
  } else if (
    req.scenarioHint === 'traffic_disruption' ||
    (category === 'traffic_disruption' &&
      (textLower.includes('i-90') || textLower.includes('mercy outpatient')))
  ) {
    base = buildTrafficDisruptionDemo(now);
  } else if (
    req.scenarioHint === 'public_notice' ||
    (category === 'public_notice' &&
      (textLower.includes('pressure zone 3') || textLower.includes('boil')))
  ) {
    base = buildPublicNoticeDemo(now);
  } else if (
    req.scenarioHint === 'medical_prep' ||
    (category === 'medical_prep' &&
      (textLower.includes('lisinopril') || textLower.includes('metformin')))
  ) {
    base = buildMedicalPrepDemo(now);
  } else {
    base = buildCustomDemo(req, category, now);
  }

  return applyTrustAndReadingOptions(mergeUserEditsAndFollowUps(base, req), req);
}
