import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  Copy,
  ExternalLink,
  PhoneCall,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Stethoscope,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ChecklistItem,
  CivicAidAnalysis,
  CivicFact,
  FollowUpAnswer,
} from '../../shared/types';
import {
  DomainTrustBadge,
  EffortBadge,
  ProvenanceBadge,
  ResourceVerificationBadge,
  UrgencyBadge,
} from './ProvenanceBadge';
import { FactEditorSection } from './FactEditorSection';
import { ChecklistSection } from './ChecklistSection';
import { formatCheckedTime } from '../utils/fileHelpers';

type ActionFilter = 'all' | 'urgent_only' | 'low_effort';

const EFFORT_RANK = { low: 0, medium: 1, high: 2 } as const;

export function AnalysisResultView({
  analysis,
  isUpdating,
  isSpeaking,
  onToggleSpeak,
  onRefineWithEdits,
  onUpdateChecklist,
  onSaveToLibrary,
  onRequestCopyBrief,
  onRequestDownloadBrief,
  onRequestCopyScript,
  onRequestPrintBrief,
  onStartOver,
}: {
  analysis: CivicAidAnalysis;
  isUpdating: boolean;
  isSpeaking: boolean;
  onToggleSpeak: () => void;
  onRefineWithEdits: (
    editedFacts: CivicFact[],
    followUpAnswers: FollowUpAnswer[],
  ) => void;
  onUpdateChecklist: (nextChecklist: ChecklistItem[]) => void;
  onSaveToLibrary: () => void;
  onRequestCopyBrief: () => void;
  onRequestDownloadBrief: () => void;
  onRequestCopyScript: (script: string, label: string) => void;
  onRequestPrintBrief: () => void;
  onStartOver: () => void;
}) {
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const filteredActions = useMemo(() => {
    if (actionFilter === 'urgent_only') {
      return analysis.actions.filter(
        (a) => a.urgency === 'immediate' || a.urgency === 'urgent',
      );
    }
    if (actionFilter === 'low_effort') {
      return [...analysis.actions].sort(
        (a, b) => EFFORT_RANK[a.effort] - EFFORT_RANK[b.effort],
      );
    }
    return analysis.actions;
  }, [analysis.actions, actionFilter]);

  const addChecklistItem = (
    text: string,
    urgency: ChecklistItem['urgency'] = 'soon',
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (
      analysis.checklist.some(
        (c) => c.text.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      return;
    }
    onUpdateChecklist([
      ...analysis.checklist,
      {
        id: `chk-custom-${Date.now()}`,
        text: trimmed,
        urgency,
        completed: false,
        provenance: 'user_provided',
        isCustom: true,
      },
    ]);
  };

  return (
    <section aria-label="CivicAid Structured Guidance" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {analysis.mode === 'live_gemini' ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Live Gemini ({analysis.modelUsed})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Demo Mode (Sample / Offline Parser)
              </span>
            )}
            {analysis.groundingUsed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-900">
                <Search className="h-3 w-3" aria-hidden="true" />
                Google Search Grounded
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                No live web search performed
              </span>
            )}
            <span className="text-xs text-slate-500">
              Generated {formatCheckedTime(analysis.createdAt)}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">{analysis.title}</h2>
          {analysis.demoNotice && (
            <p className="text-xs text-amber-900">{analysis.demoNotice}</p>
          )}
          {analysis.groundingQueries && analysis.groundingQueries.length > 0 && (
            <p className="text-xs text-slate-600">
              Search queries checked: {analysis.groundingQueries.join(' • ')}
            </p>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleSpeak}
            aria-pressed={isSpeaking}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              isSpeaking
                ? 'border-sky-700 bg-sky-50 text-sky-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                Stop Audio
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Listen
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onRequestPrintBrief}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={onStartOver}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Start Over
          </button>
        </div>
      </div>

      {analysis.safety.isEmergency && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-600 bg-red-50 p-5 text-red-950 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon
              className="mt-0.5 h-6 w-6 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-red-900">
                Emergency Safety Instruction — Contact Local Emergency Services
              </h3>
              <p className="text-sm font-medium leading-relaxed">
                {analysis.safety.emergencyInstruction ||
                  'If anyone is in immediate danger, call 911 or your local emergency number immediately. CivicAid has NOT contacted emergency services for you.'}
              </p>
              {analysis.safety.emergencyReason && (
                <p className="text-xs text-red-800">
                  Trigger noted: {analysis.safety.emergencyReason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {analysis.safety.isMedical && (
        <div
          role="region"
          aria-label="Medical Preparation Notice"
          className="rounded-2xl border border-teal-300 bg-teal-50 p-5 text-teal-950"
        >
          <div className="flex items-start gap-3">
            <Stethoscope
              className="mt-0.5 h-6 w-6 shrink-0 text-teal-800"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-2">
              <h3 className="text-base font-bold text-teal-900">
                Clinician Visit Preparation — Not Medical Advice
              </h3>
              <p className="text-sm leading-relaxed">
                {analysis.safety.medicalNotice ||
                  'CivicAid helps organize your notes and prepare questions for a qualified clinician. It does not diagnose, prescribe, or replace professional medical care.'}
              </p>
              {analysis.safety.clinicianQuestions &&
                analysis.safety.clinicianQuestions.length > 0 && (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Suggested Questions for Your Clinician
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            analysis.safety.clinicianQuestions!
                              .map((q, i) => `${i + 1}. ${q}`)
                              .join('\n'),
                          );
                          setCopiedQuestions(true);
                          window.setTimeout(() => setCopiedQuestions(false), 2000);
                        }}
                        className="no-print inline-flex items-center gap-1 rounded-lg border border-teal-300 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-50"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        {copiedQuestions ? 'Copied!' : 'Copy Questions'}
                      </button>
                    </div>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-800">
                      {analysis.safety.clinicianQuestions.map((q, idx) => (
                        <li key={idx}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            1. What Your Input Says (Concise Summary)
          </h3>
          <ProvenanceBadge provenance="user_provided" />
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-800">
          {analysis.summary}
        </p>
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <strong>Source boundary:</strong> {analysis.summaryProvenanceNote}
        </p>
      </article>

      <FactEditorSection
        initialFacts={analysis.facts}
        uncertainties={analysis.uncertainties}
        followUpQuestions={analysis.followUpQuestions}
        isUpdating={isUpdating}
        onRefineWithEdits={onRefineWithEdits}
      />

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            3. Suggested Next Steps (Ordered by Urgency &amp; Effort)
          </h3>
          <div
            className="no-print flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter suggested actions"
          >
            {(
              [
                ['all', 'All Steps'],
                ['urgent_only', 'Immediate & Urgent'],
                ['low_effort', 'Low Effort First'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={actionFilter === key}
                onClick={() => setActionFilter(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  actionFilter === key
                    ? 'bg-sky-800 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {analysis.safety.confirmationWarning && (
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {analysis.safety.confirmationWarning}
          </p>
        )}

        <ol className="mt-4 space-y-3">
          {filteredActions.length === 0 ? (
            <li className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
              No actions match this filter. Switch to &ldquo;All Steps&rdquo; to view
              everything.
            </li>
          ) : (
            filteredActions.map((action, index) => (
              <li
                key={action.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <UrgencyBadge urgency={action.urgency} />
                    <EffortBadge effort={action.effort} />
                    <span className="text-xs font-medium text-slate-600">
                      {action.timeframe}
                    </span>
                    <ProvenanceBadge
                      provenance={action.provenance}
                      checkedAt={action.checkedAt}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => addChecklistItem(action.title, action.urgency)}
                    className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Add to Checklist
                  </button>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">
                  {action.title}
                </h4>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {action.description}
                </p>
                {action.requiresConfirmation && (
                  <p className="mt-1.5 text-xs font-medium text-amber-900">
                    User confirmation step: review details carefully before placing calls
                    or sharing information.
                  </p>
                )}
                {action.callScript && (
                  <div className="mt-2.5 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <PhoneCall className="h-3.5 w-3.5 text-sky-800" aria-hidden="true" />
                        Ready-to-Use Call / Message Script (You Review &amp; Send)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestCopyScript(action.callScript!, action.title)
                        }
                        className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy Script
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs italic leading-relaxed text-slate-700">
                      &ldquo;{action.callScript}&rdquo;
                    </p>
                  </div>
                )}
                {action.sourceUrl && (
                  <p className="mt-1.5 text-xs text-slate-600">
                    Reference:{' '}
                    <a
                      href={action.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-sky-800 underline"
                    >
                      {action.sourceName || action.sourceUrl}
                    </a>
                  </p>
                )}
              </li>
            ))
          )}
        </ol>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          4. Relevant Resources &amp; Official Services
        </h3>
        <p className="mt-0.5 text-xs text-slate-600">
          Every link shows its source attribution, verification status, and when it was
          checked.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {analysis.resources.map((res) => (
            <div
              key={res.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <ResourceVerificationBadge
                    status={res.verificationStatus}
                    checkedAt={res.checkedAt}
                  />
                  <DomainTrustBadge tier={res.domainTrust} />
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">
                  {res.name}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {res.description}
                </p>
                {res.contactInfo && (
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">
                    Contact: {res.contactInfo}
                  </p>
                )}
                {res.matchedQuery && (
                  <p className="mt-1 text-[11px] text-sky-900">
                    Matched search query: &ldquo;{res.matchedQuery}&rdquo;
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Source: {res.sourceAttribution}
                </p>
              </div>
              <a
                href={res.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-800 hover:underline"
              >
                Open Official Resource
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </article>

      <ChecklistSection
        checklist={analysis.checklist}
        onUpdateChecklist={onUpdateChecklist}
        onAddStep={addChecklistItem}
        onSaveToLibrary={onSaveToLibrary}
        onRequestCopyBrief={onRequestCopyBrief}
        onRequestDownloadBrief={onRequestDownloadBrief}
        onRequestPrintBrief={onRequestPrintBrief}
      />
    </section>
  );
}

export default AnalysisResultView;
