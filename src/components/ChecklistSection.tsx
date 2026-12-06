import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  Copy,
  Download,
  ListChecks,
  Plus,
  Printer,
  Square,
  Trash2,
} from 'lucide-react';
import type { ChecklistItem } from '../../shared/types';
import { UrgencyBadge } from './ProvenanceBadge';

export function ChecklistSection({
  checklist,
  onUpdateChecklist,
  onAddStep,
  onSaveToLibrary,
  onRequestCopyBrief,
  onRequestDownloadBrief,
  onRequestPrintBrief,
}: {
  checklist: ChecklistItem[];
  onUpdateChecklist: (next: ChecklistItem[]) => void;
  onAddStep: (text: string, urgency?: ChecklistItem['urgency']) => void;
  onSaveToLibrary: () => void;
  onRequestCopyBrief: () => void;
  onRequestDownloadBrief: () => void;
  onRequestPrintBrief: () => void;
}) {
  const [customChecklistText, setCustomChecklistText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const { completedCount, totalCount, progressPct } = useMemo(() => {
    const done = checklist.filter((c) => c.completed).length;
    const total = checklist.length;
    return {
      completedCount: done,
      totalCount: total,
      progressPct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [checklist]);

  return (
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
        {checklist.map((item) => (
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
              onClick={() =>
                onUpdateChecklist(
                  checklist.map((c) =>
                    c.id === item.id ? { ...c, completed: !c.completed } : c,
                  ),
                )
              }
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
                onClick={() =>
                  onUpdateChecklist(checklist.filter((c) => c.id !== item.id))
                }
                className="no-print rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                aria-label={`Remove checklist item ${item.text}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAddStep(customChecklistText, 'soon');
          setCustomChecklistText('');
        }}
        className="no-print mt-3 flex gap-2"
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
  );
}
