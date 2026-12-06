import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Compass,
  Contrast,
  Eraser,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Type,
} from 'lucide-react';
import type {
  AnalyzeRequest,
  AttachmentInput,
  ChecklistItem,
  CivicAidAnalysis,
  CivicFact,
  FollowUpAnswer,
  HealthResponse,
  JourneyCategory,
  ReadingLevel,
  SavedChecklistRecord,
  TargetLanguage,
} from '../shared/types';
import { SAMPLE_JOURNEYS, type SampleJourney } from './data/sampleJourneys';
import {
  buildExportMarkdown,
  fileToAttachment,
  formatBytes,
} from './utils/fileHelpers';
import { analyzeWithStream } from './utils/streamClient';
import {
  buildReadAloudScript,
  CivicSpeechController,
} from './utils/speechHelper';
import {
  PermissionModal,
  type PermissionDialogConfig,
} from './components/PermissionModal';
import { InputComposer } from './components/InputComposer';
import { ProvenanceBadge } from './components/ProvenanceBadge';

const AnalysisResultView = lazy(() => import('./components/AnalysisResultView'));
const VoiceRecorderModal = lazy(() =>
  import('./components/VoiceRecorderModal').then((m) => ({
    default: m.VoiceRecorderModal,
  })),
);
const CameraCaptureModal = lazy(() =>
  import('./components/CameraCaptureModal').then((m) => ({
    default: m.CameraCaptureModal,
  })),
);
const SavedListsDrawer = lazy(() =>
  import('./components/SavedListsDrawer').then((m) => ({
    default: m.SavedListsDrawer,
  })),
);

const SAVED_STORAGE_KEY = 'civicaid.savedLists.v1';
const PREFS_STORAGE_KEY = 'civicaid.a11yPrefs.v1';

interface A11yPrefs {
  largeText: boolean;
  highContrast: boolean;
}

function loadSavedLists(): SavedChecklistRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadA11yPrefs(): A11yPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { largeText: false, highContrast: false };
    const parsed = JSON.parse(raw);
    return {
      largeText: Boolean(parsed?.largeText),
      highContrast: Boolean(parsed?.highContrast),
    };
  } catch {
    return { largeText: false, highContrast: false };
  }
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [preferredMode, setPreferredMode] = useState<'auto' | 'demo'>('auto');
  const [showSetupInfo, setShowSetupInfo] = useState(false);

  const [a11y, setA11y] = useState<A11yPrefs>(() => loadA11yPrefs());
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('standard');
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>('en');

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<AttachmentInput[]>([]);
  const [locationContext, setLocationContext] = useState('');
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [scenarioHint, setScenarioHint] = useState<JourneyCategory | undefined>(
    undefined,
  );

  const [uiState, setUiState] = useState<'empty' | 'loading' | 'error' | 'result'>(
    'empty',
  );
  const [loadingStep, setLoadingStep] = useState(0);
  const [streamStatusMessage, setStreamStatusMessage] = useState(
    'Reading your text & attached media...',
  );
  const [streamQueries, setStreamQueries] = useState<string[]>([]);
  const [streamThought, setStreamThought] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [analysis, setAnalysis] = useState<CivicAidAnalysis | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [savedLists, setSavedLists] = useState<SavedChecklistRecord[]>(() =>
    loadSavedLists(),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [permissionDialog, setPermissionDialog] =
    useState<PermissionDialogConfig | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const speechRef = useRef<CivicSpeechController | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  useEffect(() => {
    speechRef.current = new CivicSpeechController();
    return () => {
      speechRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthResponse) => setHealth(data))
      .catch(() => {
        setHealth({
          status: 'ok',
          geminiConfigured: false,
          mode: 'demo',
          model: 'gemini-4-hydrogen',
          groundingAvailable: false,
          timestamp: new Date().toISOString(),
        });
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedLists));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedLists]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(a11y));
    } catch {
      // Ignore storage quota errors
    }
  }, [a11y]);

  const askPermission = useCallback(
    (config: PermissionDialogConfig, onApproved: () => void) => {
      pendingActionRef.current = onApproved;
      setPermissionDialog(config);
    },
    [],
  );

  const handlePermissionConfirm = useCallback(() => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setPermissionDialog(null);
    action?.();
  }, []);

  const handlePermissionCancel = useCallback(() => {
    pendingActionRef.current = null;
    setPermissionDialog(null);
  }, []);

  const runAnalysis = async (
    overrides?: Partial<AnalyzeRequest> & { isRefine?: boolean },
  ) => {
    speechRef.current?.stop();
    setIsSpeaking(false);
    abortRef.current?.abort();

    const payload: AnalyzeRequest = {
      inputText: overrides?.inputText ?? inputText,
      attachments: overrides?.attachments ?? attachments,
      locationContext:
        (overrides?.locationContext ?? locationContext).trim() || undefined,
      followUpAnswers: overrides?.followUpAnswers,
      editedFacts: overrides?.editedFacts,
      preferredMode: overrides?.preferredMode ?? preferredMode,
      scenarioHint: overrides?.scenarioHint ?? scenarioHint,
      readingLevel: overrides?.readingLevel ?? readingLevel,
      targetLanguage: overrides?.targetLanguage ?? targetLanguage,
    };

    const hasContent =
      payload.inputText.trim().length > 0 ||
      payload.attachments.length > 0 ||
      (payload.editedFacts?.length ?? 0) > 0;

    if (!hasContent) {
      setErrorMessage(
        'Please describe your situation, record a voice note, or attach a file before analyzing.',
      );
      setUiState('error');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    if (overrides?.isRefine) {
      setIsRefining(true);
    } else {
      setUiState('loading');
      setLoadingStep(0);
      setStreamStatusMessage('Reading your text, attachments, and edits...');
      setStreamQueries([]);
      setStreamThought('');
    }
    setErrorMessage('');

    try {
      const result = await analyzeWithStream(
        payload,
        {
          onStage: (stepIndex, message) => {
            setLoadingStep(stepIndex);
            if (message) setStreamStatusMessage(message);
          },
          onSearchQuery: (query) => {
            setStreamQueries((prev) =>
              prev.includes(query) ? prev : [...prev, query],
            );
          },
          onThought: (text) => setStreamThought(text),
        },
        controller.signal,
      );

      setAnalysis(result);
      setUiState('result');
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not complete analysis. Please try again.';
      setErrorMessage(msg);
      if (!overrides?.isRefine) {
        setUiState('error');
      } else {
        showToast(msg);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsRefining(false);
    }
  };

  const handleSelectJourney = (journey: SampleJourney, autoRun: boolean) => {
    setInputText(journey.sampleText);
    setScenarioHint(journey.category);

    const nextAttachments = journey.sampleAttachment
      ? [journey.sampleAttachment]
      : [];
    setAttachments(nextAttachments);

    const nextLocation = journey.suggestedLocation || locationContext || '';
    if (journey.suggestedLocation) {
      setLocationContext(journey.suggestedLocation);
      setShowLocationEditor(true);
    }

    if (autoRun) {
      void runAnalysis({
        inputText: journey.sampleText,
        attachments: nextAttachments,
        scenarioHint: journey.category,
        locationContext: nextLocation || undefined,
      });
    } else {
      showToast(`Loaded "${journey.shortLabel}" sample into editor.`);
    }
  };

  const ingestFiles = async (files: File[]) => {
    if (files.length === 0) return;
    try {
      const converted = await Promise.all(files.map((f) => fileToAttachment(f)));
      setAttachments((prev) => [...prev, ...converted].slice(0, 6));
      showToast(`Attached ${converted.length} file(s).`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to read selected file.',
      );
    }
  };

  const requestLocationAccess = () => {
    askPermission(
      {
        kind: 'location',
        title: 'Allow Location Context?',
        description:
          'CivicAid can use your approximate coordinates or a city/ZIP you type to find relevant local emergency alerts, transit lines, and public services.',
        details: [
          'Only used for this session to tailor local guidance.',
          'Never stored on our server or shared with third parties.',
          'You can also type a city or ZIP manually instead of sharing GPS.',
        ],
        confirmLabel: 'Use Device Location',
      },
      () => {
        setShowLocationEditor(true);
        if (!navigator.geolocation) {
          showToast('Browser GPS unavailable; please enter city or ZIP manually.');
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLocationContext(
              `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)} (device GPS)`,
            );
            showToast('Location context added.');
          },
          () => {
            showToast(
              'Location permission declined or unavailable. You can type a city/ZIP instead.',
            );
          },
          { timeout: 8000 },
        );
      },
    );
  };

  const handleToggleSpeak = async () => {
    if (!analysis || !speechRef.current) return;
    if (isSpeaking) {
      speechRef.current.stop();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    await speechRef.current.speak(
      buildReadAloudScript(analysis),
      preferredMode,
      () => setIsSpeaking(false),
      (msg) => {
        setIsSpeaking(false);
        showToast(msg);
      },
    );
  };

  const handleSaveToLibrary = () => {
    if (!analysis) return;
    const record: SavedChecklistRecord = {
      id: analysis.id,
      title: analysis.title,
      category: analysis.category,
      savedAt: new Date().toISOString(),
      mode: analysis.mode,
      analysis,
    };
    setSavedLists((prev) => [
      record,
      ...prev.filter((r) => r.id !== record.id),
    ].slice(0, 20));
    showToast('Action list saved to this browser.');
  };

  const handleChecklistUpdate = (nextChecklist: ChecklistItem[]) => {
    if (!analysis) return;
    const updated: CivicAidAnalysis = { ...analysis, checklist: nextChecklist };
    setAnalysis(updated);
    setSavedLists((prev) =>
      prev.map((rec) =>
        rec.id === updated.id ? { ...rec, analysis: updated } : rec,
      ),
    );
  };

  const handleStartOver = () => {
    abortRef.current?.abort();
    speechRef.current?.stop();
    setIsSpeaking(false);
    setInputText('');
    setAttachments([]);
    setLocationContext('');
    setShowLocationEditor(false);
    setScenarioHint(undefined);
    setAnalysis(null);
    setErrorMessage('');
    setUiState('empty');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLiveAvailable = Boolean(health?.geminiConfigured);
  const effectiveDemo = !isLiveAvailable || preferredMode === 'demo';

  return (
    <div
      className={`min-h-screen bg-slate-50 text-slate-900 ${
        a11y.largeText ? 'civicaid-large-text' : ''
      } ${a11y.highContrast ? 'civicaid-high-contrast' : ''}`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sky-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-900 text-white shadow-xs">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                CivicAid
              </h1>
              <p className="text-xs text-slate-600">
                Messy real-world input &rarr; clear, verified next steps
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setA11y((p) => ({ ...p, largeText: !p.largeText }))}
              aria-pressed={a11y.largeText}
              title="Toggle larger text size"
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                a11y.largeText
                  ? 'border-sky-800 bg-sky-50 text-sky-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              A+
            </button>

            <button
              type="button"
              onClick={() =>
                setA11y((p) => ({ ...p, highContrast: !p.highContrast }))
              }
              aria-pressed={a11y.highContrast}
              title="Toggle high-contrast mode"
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                a11y.highContrast
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
              Contrast
            </button>

            <button
              type="button"
              onClick={() => setShowSetupInfo((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                effectiveDemo
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              }`}
              aria-expanded={showSetupInfo}
            >
              {effectiveDemo ? (
                <>
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  Demo Mode
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Gemini ({health?.model})
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <BookmarkCheck className="h-4 w-4 text-sky-800" aria-hidden="true" />
              Saved Lists ({savedLists.length})
            </button>

            <button
              type="button"
              onClick={() =>
                askPermission(
                  {
                    kind: 'clear_data',
                    title: 'Remove All Local CivicAid Data?',
                    description:
                      'This clears your current input, attached files, analysis results, location context, and all saved action lists from this browser.',
                    details: [
                      'Recommended on shared or public computers.',
                      'This action cannot be undone.',
                    ],
                    confirmLabel: 'Delete All Data',
                    danger: true,
                  },
                  () => {
                    handleStartOver();
                    setSavedLists([]);
                    try {
                      localStorage.removeItem(SAVED_STORAGE_KEY);
                    } catch {
                      // ignore
                    }
                    showToast('All local CivicAid data cleared.');
                  },
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              Clear My Data
            </button>
          </div>
        </div>

        {showSetupInfo && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              <div>
                {isLiveAvailable ? (
                  <p>
                    <strong>Live Gemini API is active</strong> on the server using{' '}
                    <code>{health?.model}</code> with Google Search grounding &amp; Gemini
                    3.8 TTS. Your API key remains strictly server-side.
                  </p>
                ) : (
                  <p>
                    <strong>Demo Mode is active:</strong> No <code>GEMINI_API_KEY</code>{' '}
                    is set in the server environment, so CivicAid shows realistic offline
                    samples and local structured parsing—never pretending live AI
                    verification ran.
                  </p>
                )}
              </div>
              {isLiveAvailable && (
                <button
                  type="button"
                  onClick={() =>
                    setPreferredMode((m) => (m === 'auto' ? 'demo' : 'auto'))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {preferredMode === 'demo'
                    ? 'Switch back to Live Gemini'
                    : 'Preview Demo Mode'}
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            {toastMessage}
          </div>
        )}

        <section aria-labelledby="journeys-heading" className="no-print">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="journeys-heading"
              className="text-sm font-bold uppercase tracking-wider text-slate-700"
            >
              Try a Real-World Example Journey
            </h2>
            <span className="text-xs text-slate-500">
              Click to load or run immediately (includes sample attachments)
            </span>
          </div>

          <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_JOURNEYS.map((j) => (
              <div
                key={j.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition ${
                  scenarioHint === j.category
                    ? 'border-sky-700 ring-2 ring-sky-200'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {j.badgeText}
                    </span>
                    {j.sampleAttachment && (
                      <span className="inline-block rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                        + Sample File
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">
                    {j.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {j.description}
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectJourney(j, true)}
                    aria-label={`Run sample: ${j.title}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
                  >
                    Run Sample
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectJourney(j, false)}
                    aria-label={`Edit sample: ${j.title}`}
                    className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,audio/*,.pdf,.txt,.md,.csv,.json"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            void ingestFiles(files);
          }}
          className="hidden"
        />

        <InputComposer
          inputText={inputText}
          onInputTextChange={(val) => {
            setInputText(val);
            if (scenarioHint) setScenarioHint(undefined);
          }}
          readingLevel={readingLevel}
          onReadingLevelChange={setReadingLevel}
          targetLanguage={targetLanguage}
          onTargetLanguageChange={setTargetLanguage}
          locationContext={locationContext}
          showLocationEditor={showLocationEditor}
          onLocationChange={setLocationContext}
          onClearLocation={() => {
            setLocationContext('');
            setShowLocationEditor(false);
          }}
          attachments={attachments}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onDropFiles={(dropped) =>
            askPermission(
              {
                kind: 'files',
                title: `Attach ${dropped.length} Dropped File(s)?`,
                description:
                  'Files you dropped will be read locally and included in your CivicAid analysis request.',
                details: dropped
                  .slice(0, 4)
                  .map((f) => `${f.name} (${formatBytes(f.size)})`),
                confirmLabel: 'Attach File(s)',
              },
              () => void ingestFiles(dropped),
            )
          }
          onRequestMicrophone={() =>
            askPermission(
              {
                kind: 'microphone',
                title: 'Allow Microphone for Voice Note?',
                description:
                  'CivicAid will record your voice note locally so you can review and play it back before attaching it for analysis.',
                details: [
                  'Recording starts only after you press "Start Recording".',
                  'You can listen and delete the recording before submitting.',
                ],
                confirmLabel: 'Open Voice Recorder',
              },
              () => setVoiceOpen(true),
            )
          }
          onRequestCamera={() =>
            askPermission(
              {
                kind: 'camera',
                title: 'Allow Camera to Take a Photo?',
                description:
                  'Use your camera to capture a public notice, street sign, medication label, or paper form.',
                details: [
                  'You can preview and retake the photo before attaching it.',
                  'Camera stops immediately after you take a snapshot.',
                ],
                confirmLabel: 'Open Camera',
              },
              () => setCameraOpen(true),
            )
          }
          onRequestFileUpload={() =>
            askPermission(
              {
                kind: 'files',
                title: 'Attach Files or Photos for Analysis?',
                description:
                  'Files you select (photos, PDFs, audio clips, or text notes) will be read locally and included in your CivicAid analysis request.',
                details: [
                  'Maximum 6 files, up to 10 MB each.',
                  'Large images are resized locally for faster uploads.',
                ],
                confirmLabel: 'Choose File(s)',
              },
              () => fileInputRef.current?.click(),
            )
          }
          onRequestLocation={requestLocationAccess}
          onSubmit={() => void runAnalysis()}
          onReset={handleStartOver}
          isLoading={uiState === 'loading'}
        />

        <div ref={resultsRef} aria-live="polite">
          {uiState === 'empty' && (
            <section
              aria-label="How CivicAid works"
              className="rounded-2xl border border-dashed border-slate-300 bg-white p-6"
            >
              <h3 className="text-base font-bold text-slate-900">
                How CivicAid Turns Chaos into Trusted Action
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Choose an example journey above or describe any messy situation in your own
                words. Every response clearly separates:
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <ProvenanceBadge provenance="user_provided" />
                <ProvenanceBadge provenance="sourced_fact" />
                <ProvenanceBadge provenance="ai_suggestion" />
              </div>
              <div className="mt-4 grid gap-3 text-xs text-slate-700 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <strong className="block text-slate-900">
                    1–2. Summary, Facts &amp; Gaps
                  </strong>
                  Editable extracted facts, explicit uncertainties, and focused follow-up
                  questions.
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <strong className="block text-slate-900">
                    3–4. Urgency Steps &amp; Official Links
                  </strong>
                  Ordered by urgency &amp; effort, with ready-to-use call scripts and
                  verification timestamps.
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <strong className="block text-slate-900">
                    5. Persistent Checklist &amp; Safety
                  </strong>
                  Emergency 911 guardrails, non-diagnostic medical prep, read-aloud audio,
                  and 1-page print sheets.
                </div>
              </div>
            </section>
          )}

          {uiState === 'loading' && (
            <section
              aria-label="Analyzing your input"
              className="rounded-2xl border border-sky-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Loader2
                    className="h-6 w-6 animate-spin text-sky-800"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Organizing your situation...
                    </h3>
                    <p className="text-xs text-slate-600">{streamStatusMessage}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleStartOver}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
              <ol className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
                {[
                  '1. Reading text & attached media',
                  '2. Checking grounding & safety boundaries',
                  '3. Ordering actions & building checklist',
                ].map((label, idx) => (
                  <li
                    key={label}
                    className={`rounded-xl border px-3 py-2.5 font-medium ${
                      loadingStep >= idx
                        ? 'border-sky-300 bg-sky-50 text-sky-950'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {label}
                  </li>
                ))}
              </ol>

              {streamQueries.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    <Search className="h-3.5 w-3.5 text-sky-800" aria-hidden="true" />
                    Live search queries:
                  </span>
                  {streamQueries.map((q) => (
                    <span
                      key={q}
                      className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-900 ring-1 ring-sky-200"
                    >
                      {q}
                    </span>
                  ))}
                </div>
              )}

              {streamThought && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs italic text-slate-600">
                  {streamThought}
                </p>
              )}
            </section>
          )}

          {uiState === 'error' && (
            <section
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 p-5 text-red-950"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                  aria-hidden="true"
                />
                <div className="flex-1 space-y-2">
                  <h3 className="text-sm font-bold text-red-900">
                    Could Not Complete Analysis
                  </h3>
                  <p className="text-sm text-red-900">{errorMessage}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void runAnalysis()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-900"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                    {!effectiveDemo && (
                      <button
                        type="button"
                        onClick={() => void runAnalysis({ preferredMode: 'demo' })}
                        className="rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-900 hover:bg-red-100"
                      >
                        Run in Demo Mode Instead
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {uiState === 'result' && analysis && (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-600">
                  Rendering structured guidance...
                </div>
              }
            >
              <AnalysisResultView
                analysis={analysis}
                isUpdating={isRefining}
                isSpeaking={isSpeaking}
                onToggleSpeak={() => void handleToggleSpeak()}
                onRefineWithEdits={(
                  editedFacts: CivicFact[],
                  followUpAnswers: FollowUpAnswer[],
                ) =>
                  void runAnalysis({
                    editedFacts,
                    followUpAnswers,
                    isRefine: true,
                  })
                }
                onUpdateChecklist={handleChecklistUpdate}
                onSaveToLibrary={handleSaveToLibrary}
                onRequestCopyBrief={() =>
                  askPermission(
                    {
                      kind: 'share_export',
                      title: 'Confirm Copying Your Brief?',
                      description:
                        'This copies your structured summary, extracted details, resources, and checklist to your clipboard. Review for personal or medical details before pasting elsewhere.',
                      details: [
                        'Nothing is sent externally by CivicAid.',
                        'Make sure you trust the destination before pasting sensitive notes.',
                      ],
                      confirmLabel: 'Copy to Clipboard',
                    },
                    () => {
                      void navigator.clipboard.writeText(
                        buildExportMarkdown(analysis),
                      );
                      showToast('Structured brief copied to clipboard.');
                    },
                  )
                }
                onRequestDownloadBrief={() =>
                  askPermission(
                    {
                      kind: 'share_export',
                      title: 'Confirm Exporting Action Brief?',
                      description:
                        'Downloads a Markdown (.md) file containing your summary, clinician/service details, and checklist to your device.',
                      details: [
                        'Contains any personal or medical facts currently in the brief.',
                        'Stored only locally on your device.',
                      ],
                      confirmLabel: 'Download .md Brief',
                    },
                    () => {
                      const md = buildExportMarkdown(analysis);
                      const blob = new Blob([md], {
                        type: 'text/markdown;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${
                        analysis.title
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '') || 'civicaid-brief'
                      }.md`;
                      a.click();
                      URL.revokeObjectURL(url);
                      showToast('Brief downloaded.');
                    },
                  )
                }
                onRequestCopyScript={(script, label) =>
                  askPermission(
                    {
                      kind: 'share_export',
                      title: 'Confirm Copying Call / Message Script?',
                      description: `Copies the suggested script for "${label}" to your clipboard so you can review and speak or send it yourself.`,
                      details: [
                        'CivicAid never places calls or sends messages automatically.',
                        'Verify specific names, times, and details before speaking or sending.',
                      ],
                      confirmLabel: 'Copy Script',
                    },
                    () => {
                      void navigator.clipboard.writeText(script);
                      showToast('Script copied to clipboard.');
                    },
                  )
                }
                onRequestPrintBrief={() =>
                  askPermission(
                    {
                      kind: 'share_export',
                      title: 'Print or Save 1-Page Brief as PDF?',
                      description:
                        'Opens your browser print dialog formatted cleanly for a clinician visit sheet or emergency go-bag copy.',
                      details: [
                        'Navigation bars and interactive buttons are hidden automatically in print view.',
                        'Check that personal or medical details are accurate before printing.',
                      ],
                      confirmLabel: 'Open Print Dialog',
                    },
                    () => {
                      window.setTimeout(() => window.print(), 100);
                    },
                  )
                }
                onStartOver={handleStartOver}
              />
            </Suspense>
          )}
        </div>
      </main>

      <PermissionModal
        config={permissionDialog}
        onConfirm={handlePermissionConfirm}
        onCancel={handlePermissionCancel}
      />

      <Suspense fallback={null}>
        {voiceOpen && (
          <VoiceRecorderModal
            open={voiceOpen}
            onClose={() => setVoiceOpen(false)}
            onSaveRecording={(att, transcript) => {
              setAttachments((prev) => [...prev, att].slice(0, 6));
              if (transcript) {
                setInputText((prev) =>
                  prev.trim()
                    ? `${prev.trim()}\n\n[Voice note transcript]: ${transcript}`
                    : transcript,
                );
              }
              showToast('Voice note attached.');
            }}
          />
        )}

        {cameraOpen && (
          <CameraCaptureModal
            open={cameraOpen}
            onClose={() => setCameraOpen(false)}
            onCapturePhoto={(att) => {
              setAttachments((prev) => [...prev, att].slice(0, 6));
              showToast('Photo captured and attached.');
            }}
          />
        )}

        {drawerOpen && (
          <SavedListsDrawer
            open={drawerOpen}
            records={savedLists}
            onClose={() => setDrawerOpen(false)}
            onLoadRecord={(rec) => {
              setAnalysis(rec.analysis);
              setUiState('result');
              showToast(`Loaded "${rec.title}".`);
            }}
            onDeleteRecord={(id) => {
              setSavedLists((prev) => prev.filter((r) => r.id !== id));
              showToast('Saved list removed.');
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
