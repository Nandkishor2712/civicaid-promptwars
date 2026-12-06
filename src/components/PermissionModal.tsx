import { useEffect, useRef } from 'react';
import { ShieldAlert, X } from 'lucide-react';

export interface PermissionDialogConfig {
  kind: 'microphone' | 'camera' | 'location' | 'files' | 'share_export' | 'clear_data';
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  danger?: boolean;
}

export function PermissionModal({
  config,
  onConfirm,
  onCancel,
}: {
  config: PermissionDialogConfig | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!config) return;
    confirmRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [config, onCancel]);

  if (!config) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                config.danger
                  ? 'bg-red-100 text-red-700'
                  : 'bg-sky-100 text-sky-800'
              }`}
            >
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="permission-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              {config.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close permission dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700">
          {config.description}
        </p>

        <ul className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          {config.details.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-sky-700">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-xs ${
              config.danger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-sky-800 hover:bg-sky-900'
            }`}
          >
            {config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
