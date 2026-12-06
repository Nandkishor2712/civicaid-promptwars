import { useEffect } from 'react';
import { BookmarkCheck, Trash2, X, ArrowUpRight } from 'lucide-react';
import type { SavedChecklistRecord } from '../../shared/types';
import { formatCheckedTime } from '../utils/fileHelpers';

export function SavedListsDrawer({
  open,
  records,
  onClose,
  onLoadRecord,
  onDeleteRecord,
}: {
  open: boolean;
  records: SavedChecklistRecord[];
  onClose: () => void;
  onLoadRecord: (record: SavedChecklistRecord) => void;
  onDeleteRecord: (id: string) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-lists-title"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-5 w-5 text-sky-800" aria-hidden="true" />
            <h2 id="saved-lists-title" className="text-lg font-semibold text-slate-900">
              Saved Action Lists ({records.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close saved lists"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {records.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-medium text-slate-800">
                No saved action lists yet
              </p>
              <p className="mt-1 text-xs text-slate-600">
                After analyzing a situation, click &ldquo;Save Action List&rdquo; in the
                checklist panel to keep it on this device.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {records.map((rec) => {
                const done = rec.analysis.checklist.filter((c) => c.completed).length;
                const total = rec.analysis.checklist.length;
                return (
                  <li
                    key={rec.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-800">
                          {rec.mode === 'live_gemini' ? 'Live Gemini' : 'Demo Mode'}
                        </span>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                          {rec.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Saved {formatCheckedTime(rec.savedAt)} • {done}/{total} checklist
                          steps complete
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete saved list ${rec.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onLoadRecord(rec);
                        onClose();
                      }}
                      className="mt-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 ring-1 ring-slate-300 hover:bg-sky-50"
                    >
                      Open Saved Brief
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
