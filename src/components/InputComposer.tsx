import { useState } from 'react';
import {
  Camera,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Mic,
  Paperclip,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AttachmentInput,
  ReadingLevel,
  TargetLanguage,
} from '../../shared/types';
import { formatBytes } from '../utils/fileHelpers';

interface InputComposerProps {
  inputText: string;
  onInputTextChange: (val: string) => void;
  readingLevel: ReadingLevel;
  onReadingLevelChange: (val: ReadingLevel) => void;
  targetLanguage: TargetLanguage;
  onTargetLanguageChange: (val: TargetLanguage) => void;
  locationContext: string;
  showLocationEditor: boolean;
  onLocationChange: (val: string) => void;
  onClearLocation: () => void;
  attachments: AttachmentInput[];
  onRemoveAttachment: (id: string) => void;
  onDropFiles: (files: File[]) => void;
  onRequestMicrophone: () => void;
  onRequestCamera: () => void;
  onRequestFileUpload: () => void;
  onRequestLocation: () => void;
  onSubmit: () => void;
  onReset: () => void;
  isLoading: boolean;
}

export function InputComposer({
  inputText,
  onInputTextChange,
  readingLevel,
  onReadingLevelChange,
  targetLanguage,
  onTargetLanguageChange,
  locationContext,
  showLocationEditor,
  onLocationChange,
  onClearLocation,
  attachments,
  onRemoveAttachment,
  onDropFiles,
  onRequestMicrophone,
  onRequestCamera,
  onRequestFileUpload,
  onRequestLocation,
  onSubmit,
  onReset,
  isLoading,
}: InputComposerProps) {
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  return (
    <section
      aria-labelledby="input-heading"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={() => setIsDraggingFiles(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        const dropped = Array.from(e.dataTransfer.files ?? []);
        if (dropped.length > 0) onDropFiles(dropped);
      }}
      className={`no-print relative rounded-2xl border bg-white p-5 shadow-xs transition sm:p-6 ${
        isDraggingFiles
          ? 'border-sky-600 ring-2 ring-sky-200'
          : 'border-slate-200'
      }`}
    >
      {isDraggingFiles && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-sky-50/90 text-sky-900">
          <Upload className="h-8 w-8" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold">
            Drop photos, PDFs, audio, or notes here
          </p>
          <p className="text-xs text-sky-800">
            CivicAid will confirm permission before attaching
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="input-heading" className="text-base font-bold text-slate-900">
            Describe What Is Happening or Add Files
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Type, paste, drop files, record voice, or snap a photo of a public notice,
            traffic alert, or medical notes.
          </p>
        </div>
        {(inputText.trim() || attachments.length > 0 || locationContext) && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Input
          </button>
        )}
      </div>

      <div className="mt-3">
        <label htmlFor="situation-input" className="sr-only">
          Situation details, notice text, or notes
        </label>
        <textarea
          id="situation-input"
          rows={5}
          value={inputText}
          onChange={(e) => onInputTextChange(e.target.value)}
          placeholder="Example: Water is rising near our basement stairs, power is flickering, and I'm not sure if the high school shelter down the street is actually open..."
          className="w-full rounded-xl border border-slate-300 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:bg-white"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <label
            htmlFor="reading-level-select"
            className="font-semibold text-slate-700"
          >
            Clarity:
          </label>
          <select
            id="reading-level-select"
            value={readingLevel}
            onChange={(e) => onReadingLevelChange(e.target.value as ReadingLevel)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
          >
            <option value="standard">Standard Detail</option>
            <option value="simple">Simple Plain Language</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Globe className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <label htmlFor="language-select" className="font-semibold text-slate-700">
            Output Language:
          </label>
          <select
            id="language-select"
            value={targetLanguage}
            onChange={(e) =>
              onTargetLanguageChange(e.target.value as TargetLanguage)
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
          >
            <option value="en">English</option>
            <option value="es">Español (Spanish)</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="fr">Français (French)</option>
            <option value="ar">العربية (Arabic)</option>
            <option value="zh">中文 (Chinese)</option>
          </select>
        </div>
      </div>

      {showLocationEditor && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/60 px-3.5 py-2.5">
          <MapPin className="h-4 w-4 shrink-0 text-sky-800" aria-hidden="true" />
          <label htmlFor="location-input" className="text-xs font-semibold text-slate-800">
            Location Context (optional):
          </label>
          <input
            id="location-input"
            type="text"
            value={locationContext}
            onChange={(e) => onLocationChange(e.target.value)}
            placeholder="City, State or ZIP code"
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={onClearLocation}
            className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800"
            aria-label="Remove location context"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <ul aria-label="Attached files" className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="flex items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  {att.kind === 'image' ? (
                    <ImageIcon className="h-4 w-4 shrink-0 text-sky-800" aria-hidden="true" />
                  ) : att.kind === 'audio' ? (
                    <Volume2 className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />
                  )}
                  <span className="truncate font-semibold">{att.name}</span>
                  <span className="shrink-0 text-slate-500">
                    ({formatBytes(att.size)})
                  </span>
                </div>

                {att.kind === 'image' && att.dataBase64 && (
                  <img
                    src={`data:${att.mimeType};base64,${att.dataBase64}`}
                    alt={`Preview of ${att.name}`}
                    className="max-h-28 w-full rounded-lg border border-slate-200 bg-white object-contain"
                  />
                )}
                {att.kind === 'audio' && att.dataBase64 && (
                  <audio
                    controls
                    src={`data:${att.mimeType};base64,${att.dataBase64}`}
                    className="h-8 w-full"
                  />
                )}
                {att.textContent && (
                  <pre className="max-h-20 overflow-hidden whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700">
                    {att.textContent.slice(0, 180)}
                    {att.textContent.length > 180 ? '...' : ''}
                  </pre>
                )}
              </div>

              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                className="rounded p-1 text-slate-500 hover:bg-white hover:text-red-700"
                aria-label={`Remove attachment ${att.name}`}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestMicrophone}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Mic className="h-4 w-4 text-sky-800" aria-hidden="true" />
            Voice Note
          </button>
          <button
            type="button"
            onClick={onRequestCamera}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Camera className="h-4 w-4 text-sky-800" aria-hidden="true" />
            Take Photo
          </button>
          <button
            type="button"
            onClick={onRequestFileUpload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Paperclip className="h-4 w-4 text-sky-800" aria-hidden="true" />
            Attach File / Photo
          </button>
          <button
            type="button"
            onClick={onRequestLocation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <MapPin className="h-4 w-4 text-sky-800" aria-hidden="true" />
            {locationContext ? 'Update Location' : 'Add Location'}
          </button>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={onSubmit}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-sky-950 disabled:opacity-60 sm:w-auto"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Organizing...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Organize &amp; Find Next Steps
            </>
          )}
        </button>
      </div>
    </section>
  );
}
