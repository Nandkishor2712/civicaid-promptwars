import { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  HelpCircle,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  CivicFact,
  FollowUpAnswer,
  FollowUpQuestion,
  UncertaintyItem,
} from '../../shared/types';
import { ProvenanceBadge } from './ProvenanceBadge';

export function FactEditorSection({
  initialFacts,
  uncertainties,
  followUpQuestions,
  isUpdating,
  onRefineWithEdits,
}: {
  initialFacts: CivicFact[];
  uncertainties: UncertaintyItem[];
  followUpQuestions: FollowUpQuestion[];
  isUpdating: boolean;
  onRefineWithEdits: (
    editedFacts: CivicFact[],
    followUpAnswers: FollowUpAnswer[],
  ) => void;
}) {
  const [facts, setFacts] = useState<CivicFact[]>(initialFacts);
  const [factsDirty, setFactsDirty] = useState(false);
  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editValue, setEditValue] = useState('');

  const [addingFact, setAddingFact] = useState(false);
  const [newFactLabel, setNewFactLabel] = useState('');
  const [newFactValue, setNewFactValue] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    setFacts(initialFacts);
    setFactsDirty(false);
    setEditingFactId(null);
    setAddingFact(false);
    setAnswers({});
  }, [initialFacts]);

  const hasPendingFollowUps = useMemo(
    () => Object.values(answers).some((v) => v.trim().length > 0),
    [answers],
  );

  const buildFollowUpPayload = (): FollowUpAnswer[] =>
    followUpQuestions
      .map((q) => ({
        questionId: q.id,
        question: q.question,
        answer: (answers[q.id] ?? '').trim(),
      }))
      .filter((a) => a.answer.length > 0);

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

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFactLabel.trim() || !newFactValue.trim()) return;
    setFacts((prev) => [
      ...prev,
      {
        id: `user-fact-${Date.now()}`,
        label: newFactLabel.trim(),
        value: newFactValue.trim(),
        provenance: 'user_provided',
        userEdited: true,
        checkedAt: new Date().toISOString(),
      },
    ]);
    setNewFactLabel('');
    setNewFactValue('');
    setAddingFact(false);
    setFactsDirty(true);
  };

  return (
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
          className="no-print inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Fact
        </button>
      </div>

      {addingFact && (
        <form
          onSubmit={handleAddFact}
          className="no-print mt-3 grid gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 sm:grid-cols-3"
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
                <div className="no-print flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFactId(fact.id);
                      setEditLabel(fact.label);
                      setEditValue(fact.value);
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
                    aria-label={`Edit fact ${fact.label}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFacts((prev) => prev.filter((f) => f.id !== fact.id));
                      setFactsDirty(true);
                    }}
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
        <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5">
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

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <HelpCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Uncertainties &amp; Missing Info
          </h4>
          {uncertainties.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">
              No major gaps flagged for this situation.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {uncertainties.map((u) => (
                <li key={u.id} className="text-xs text-slate-800">
                  <span className="font-semibold">{u.description}</span>{' '}
                  <span className="text-slate-600">({u.impact})</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="no-print rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="text-sm font-bold text-slate-900">
            Focused Follow-Up Questions
          </h4>
          {followUpQuestions.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">
              All current follow-up questions have been answered.
            </p>
          ) : (
            <div className="mt-2.5 space-y-3">
              {followUpQuestions.map((q) => (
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
  );
}
