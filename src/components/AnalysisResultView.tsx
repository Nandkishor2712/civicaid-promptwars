import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Bookmark,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  HelpCircle,
  ListChecks,
  PhoneCall,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Stethoscope,
  Trash2,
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
import { formatCheckedTime } from '../utils/fileHelpers';

type ActionFilter = 'all' | 'urgent_only' | 'low_effort';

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
  const [facts, setFacts] = useState<CivicFact[]>(analysis.facts);
  const [factsDirty, setFactsDirty] = useState(false);
  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editValue, setEditValue] = useState('');

  const [addingFact, setAddingFact] = useState(false);
  const [newFactLabel, setNewFactLabel] = useState('');
  const [newFactValue, setNewFactValue] = useState('');

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [customChecklistText, setCustomChecklistText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  useEffect(() => {
    setFacts(analysis.facts);
    setFactsDirty(false);
    setEditingFactId(null);
    setAddingFact(false);
    setAnswers({});
  }, [analysis]);

  const startEditFact = (fact: CivicFact) => {
    setEditingFactId(fact.id);
    setEditLabel(fact.label);
    setEditValue(fact.value);
  };

  const saveEditFact = () => {
    if (!editingFactId || !editLabel.trim() || !editValue.trim()) return;
    setFacts((prev) =>
      prev.map((f) =>
        f.id === editingFactId
          ? {
              ...f,
              label: editLabel.trim(),
              value: editValue.trim(),
              provenance: 'user_provided',
              userEdited: true,
              checkedAt: new Date().toISOString(),
            }
          : f,
      ),
    );
    setEditingFactId(null);
    setFactsDirty(true);
  };

  const deleteFact = (id: string) => {
    setFacts((prev) => prev.filter((f) => f.id !== id));
    setFactsDirty(true);
  };

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFactLabel.trim() || !newFactValue.trim()) return;
    const item: CivicFact = {
      id: `user-fact-${Date.now()}`,
      label: newFactLabel.trim(),
      value: newFactValue.trim(),
      provenance: 'user_provided',
      userEdited: true,
      checkedAt: new Date().toISOString(),
    };
    setFacts((prev) => [...prev, item]);
    setNewFactLabel('');
    setNewFactValue('');
    setAddingFact(false);
    setFactsDirty(true);
  };

  const buildFollowUpPayload = (): FollowUpAnswer[] =>
    analysis.followUpQuestions
      .map((q) => ({
        questionId: q.id,
        question: q.question,
        answer: (answers[q.id] ?? '').trim(),
      }))
      .filter((a) => a.answer.length > 0);

  const hasPendingFollowUps = Object.values(answers).some(
    (v) => v.trim().length > 0,
  );

  const toggleChecklistItem = (id: string) => {
    onUpdateChecklist(
      analysis.checklist.map((c) =>
        c.id === id ? { ...c, completed: !c.completed } : c,
      ),
    );
  };

  const deleteChecklistItem = (id: string) => {
    onUpdateChecklist(analysis.checklist.filter((c) => c.id !== id));
  };

  const addChecklistItem = (text: string, urgency: ChecklistItem['urgency'] = 'soon') => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const exists = analysis.checklist.some(
      (c) => c.text.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) return;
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

  const completedCount = analysis.checklist.filter((c) => c.completed).length;
  const totalCount = analysis.checklist.length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <section
      aria-label="CivicAid Structured Guidance"
      className="space-y-6"
    >
      {/* Mode + Grounding Status Header */}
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

      {/* Prominent Emergency Banner */}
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

      {/* Medical Preparation Notice */}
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
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-300 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-50"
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

      {/* 1. Concise Summary */}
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

      {/* 2. Key Facts (Editable), Uncertainties & Follow-Up Questions */}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              2. Key Facts, Uncertainties &amp; Missing Information
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Edit or add facts below if anything was misread or changed, then update guidance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddingFact((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Fact
          </button>
        </div>

        {/* Add Fact Inline Form */}
        {addingFact && (
          <form
            onSubmit={handleAddFact}
            className="mt-3 grid gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 sm:grid-cols-3"
          >
            <input
              type="text"
              value={newFactLabel}
              onChange={(e) => setNewFactLabel(e.target.value)}
              placeholder="Label (e.g., ZIP code)"
              aria-label="New fact label"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              value={newFactValue}
              onChange={(e) => setNewFactValue(e.target.value)}
              placeholder="Detail (e.g., 78701)"
              aria-label="New fact value"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
              >
                Save Fact
              </button>
              <button
                type="button"
                onClick={() => setAddingFact(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Facts List */}
        <ul className="mt-4 space-y-2.5">
          {facts.map((fact) => (
            <li
              key={fact.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              {editingFactId === fact.id ? (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      aria-label="Edit fact label"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      aria-label="Edit fact value"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={saveEditFact}
                      className="rounded-lg bg-sky-800 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-900"
                    >
                      Save Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingFactId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        {fact.label}
                      </span>
                      <ProvenanceBadge
                        provenance={fact.provenance}
                        checkedAt={fact.checkedAt}
                        userEdited={fact.userEdited}
                      />
                    </div>
                    <p className="text-sm text-slate-900">{fact.value}</p>
                    {fact.sourceName && (
                      <p className="text-xs text-slate-600">
                        Source:{' '}
                        {fact.sourceUrl ? (
                          <a
                            href={fact.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-sky-800 underline hover:text-sky-950"
                          >
                            {fact.sourceName}
                          </a>
                        ) : (
                          fact.sourceName
                        )}
                      </p>
                    )}
                    {fact.confidenceNote && (
                      <p className="text-xs text-amber-900">{fact.confidenceNote}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditFact(fact)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
                      aria-label={`Edit fact ${fact.label}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFact(fact.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                      aria-label={`Remove fact ${fact.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {factsDirty && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5">
            <span className="text-xs font-medium text-sky-950">
              You updated extracted facts. Apply your edits to refresh the plan.
            </span>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onRefineWithEdits(facts, buildFollowUpPayload())}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Apply Fact Edits &amp; Re-analyze
            </button>
          </div>
        )}

        {/* Uncertainties & Follow-Up Questions */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <HelpCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Uncertainties &amp; Missing Info
            </h4>
            {analysis.uncertainties.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">
                No major gaps flagged for this situation.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {analysis.uncertainties.map((u) => (
                  <li key={u.id} className="text-xs text-slate-800">
                    <span className="font-semibold">{u.description}</span>{' '}
                    <span className="text-slate-600">({u.impact})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h4 className="text-sm font-bold text-slate-900">
              Focused Follow-Up Questions
            </h4>
            {analysis.followUpQuestions.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">
                All current follow-up questions have been answered.
              </p>
            ) : (
              <div className="mt-2.5 space-y-3">
                {analysis.followUpQuestions.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <label
                      htmlFor={`fq-${q.id}`}
                      className="block text-xs font-semibold text-slate-800"
                    >
                      {q.question}
                    </label>
                    <p className="text-[11px] text-slate-600">{q.whyItMatters}</p>
                    <input
                      id={`fq-${q.id}`}
                      type="text"
                      value={answers[q.id] ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder={q.placeholder || 'Type your answer...'}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  disabled={isUpdating || (!hasPendingFollowUps && !factsDirty)}
                  onClick={() => onRefineWithEdits(facts, buildFollowUpPayload())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Update Guidance with Answers
                </button>
              </div>
            )}
          </div>
        </div>
      </article>

      {/* 3. Suggested Actions */}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            3. Suggested Next Steps (Ordered by Urgency &amp; Effort)
          </h3>
          <div className="no-print flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter suggested actions">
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
          {(() => {
            const effortRank = { low: 0, medium: 1, high: 2 };
            const filtered =
              actionFilter === 'urgent_only'
                ? analysis.actions.filter(
                    (a) => a.urgency === 'immediate' || a.urgency === 'urgent',
                  )
                : actionFilter === 'low_effort'
                  ? [...analysis.actions].sort(
                      (a, b) => effortRank[a.effort] - effortRank[b.effort],
                    )
                  : analysis.actions;

            if (filtered.length === 0) {
              return (
                <li className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                  No actions match this filter. Switch to &ldquo;All Steps&rdquo; to view everything.
                </li>
              );
            }

            return filtered.map((action, index) => (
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
                    User confirmation step: review details carefully before placing calls or sharing information.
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
            ));
          })()}
        </ol>
      </article>

      {/* 4. Relevant Resources & Services */}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          4. Relevant Resources &amp; Official Services
        </h3>
        <p className="mt-0.5 text-xs text-slate-600">
          Every link shows its source attribution, verification status, and when it was checked.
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

      {/* 5. Interactive Action Checklist */}
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ListChecks className="h-5 w-5 text-teal-700" aria-hidden="true" />
              5. Your Action Checklist
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {completedCount} of {totalCount} steps completed ({progressPct}%)
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveToLibrary();
                setSavedNotice(true);
                window.setTimeout(() => setSavedNotice(false), 2200);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              {savedNotice ? 'Saved to My Lists!' : 'Save Action List'}
            </button>
            <button
              type="button"
              onClick={onRequestCopyBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Brief
            </button>
            <button
              type="button"
              onClick={onRequestDownloadBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .md
            </button>
            <button
              type="button"
              onClick={onRequestPrintBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Checklist completion progress"
        >
          <div
            className="h-full bg-teal-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ul className="mt-4 space-y-2">
          {analysis.checklist.map((item) => (
            <li
              key={item.id}
              className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                item.completed
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleChecklistItem(item.id)}
                className="flex flex-1 items-start gap-2.5 text-left"
                aria-pressed={item.completed}
              >
                {item.completed ? (
                  <CheckSquare
                    className="mt-0.5 h-5 w-5 shrink-0 text-teal-700"
                    aria-hidden="true"
                  />
                ) : (
                  <Square
                    className="mt-0.5 h-5 w-5 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`text-sm ${
                    item.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                  }`}
                >
                  {item.text}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-2">
                <UrgencyBadge urgency={item.urgency} />
                <button
                  type="button"
                  onClick={() => deleteChecklistItem(item.id)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  aria-label={`Remove checklist item ${item.text}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {/* Add Custom Checklist Item */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addChecklistItem(customChecklistText, 'soon');
            setCustomChecklistText('');
          }}
          className="mt-3 flex gap-2"
        >
          <input
            type="text"
            value={customChecklistText}
            onChange={(e) => setCustomChecklistText(e.target.value)}
            placeholder="Add your own checklist step..."
            aria-label="Add custom checklist step"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Step
          </button>
        </form>
      </article>
    </section>
  );
}
