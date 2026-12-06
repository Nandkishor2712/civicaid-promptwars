export type JourneyCategory =
  | 'emergency_weather'
  | 'traffic_disruption'
  | 'public_notice'
  | 'medical_prep'
  | 'general';

export type ProvenanceType = 'user_provided' | 'sourced_fact' | 'ai_suggestion';

export type UrgencyLevel = 'immediate' | 'urgent' | 'soon' | 'routine';
export type EffortLevel = 'low' | 'medium' | 'high';
export type ReadingLevel = 'standard' | 'simple';
export type TargetLanguage = 'en' | 'es' | 'hi' | 'fr' | 'ar' | 'zh';
export type DomainTrustTier = 'gov_edu' | 'public_safety_org' | 'general_web';

export interface AttachmentInput {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'audio' | 'document';
  dataBase64?: string;
  textContent?: string;
}

export interface FollowUpAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface CivicFact {
  id: string;
  label: string;
  value: string;
  provenance: ProvenanceType;
  sourceName?: string;
  sourceUrl?: string;
  checkedAt?: string;
  confidenceNote?: string;
  userEdited?: boolean;
}

export interface AnalyzeRequest {
  inputText: string;
  attachments: AttachmentInput[];
  locationContext?: string;
  followUpAnswers?: FollowUpAnswer[];
  editedFacts?: CivicFact[];
  preferredMode?: 'auto' | 'demo';
  scenarioHint?: JourneyCategory;
  readingLevel?: ReadingLevel;
  targetLanguage?: TargetLanguage;
}

export interface UncertaintyItem {
  id: string;
  description: string;
  impact: string;
}

export interface FollowUpQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  placeholder?: string;
}

export interface ActionStep {
  id: string;
  title: string;
  description: string;
  urgency: UrgencyLevel;
  effort: EffortLevel;
  timeframe: string;
  provenance: ProvenanceType;
  sourceName?: string;
  sourceUrl?: string;
  checkedAt?: string;
  requiresConfirmation?: boolean;
  callScript?: string;
}

export interface ResourceLink {
  id: string;
  name: string;
  description: string;
  url: string;
  contactInfo?: string;
  sourceAttribution: string;
  verificationStatus:
    | 'google_search_verified'
    | 'official_directory'
    | 'unverified_suggestion';
  domainTrust?: DomainTrustTier;
  matchedQuery?: string;
  checkedAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  urgency: UrgencyLevel;
  completed: boolean;
  provenance: ProvenanceType;
  isCustom?: boolean;
}

export interface SafetyFlags {
  isEmergency: boolean;
  emergencyReason?: string;
  emergencyInstruction?: string;
  isMedical: boolean;
  medicalNotice?: string;
  clinicianQuestions?: string[];
  confirmationWarning?: string;
}

export interface CivicAidAnalysis {
  id: string;
  createdAt: string;
  mode: 'live_gemini' | 'demo';
  modelUsed: string;
  groundingUsed: boolean;
  groundingQueries?: string[];
  category: JourneyCategory;
  title: string;
  summary: string;
  summaryProvenanceNote: string;
  safety: SafetyFlags;
  facts: CivicFact[];
  uncertainties: UncertaintyItem[];
  followUpQuestions: FollowUpQuestion[];
  actions: ActionStep[];
  resources: ResourceLink[];
  checklist: ChecklistItem[];
  demoNotice?: string;
  readingLevel?: ReadingLevel;
  targetLanguage?: TargetLanguage;
}

export interface HealthResponse {
  status: 'ok';
  geminiConfigured: boolean;
  mode: 'live' | 'demo';
  model: string;
  groundingAvailable: boolean;
  timestamp: string;
}

export interface SavedChecklistRecord {
  id: string;
  title: string;
  category: JourneyCategory;
  savedAt: string;
  mode: 'live_gemini' | 'demo';
  analysis: CivicAidAnalysis;
}
