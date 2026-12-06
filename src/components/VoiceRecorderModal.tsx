import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Check, X, AlertCircle } from 'lucide-react';
import type { AttachmentInput } from '../../shared/types';

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceRecorderModal({
  open,
  onClose,
  onSaveRecording,
}: {
  open: boolean;
  onClose: () => void;
  onSaveRecording: (attachment: AttachmentInput, transcript?: string) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'recorded' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      cleanupMedia();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      setAudioBlob(null);
      setTranscript('');
      setSeconds(0);
      setStatus('idle');
      setErrorMsg('');
      return () => {
        cleanupMedia();
      };
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const startRecording = async () => {
    setErrorMsg('');
    setTranscript('');
    setSeconds(0);
    chunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMsg(
        'Microphone recording is not supported in this browser context. You can upload an audio file or type your note instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setStatus('recorded');
        for (const t of stream.getTracks()) t.stop();
        streamRef.current = null;
      };

      recorder.start();
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);

      const SpeechRec =
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
      if (typeof SpeechRec === 'function') {
        try {
          const rec = new (SpeechRec as new () => SpeechRecognitionInstance)();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = navigator.language || 'en-US';
          rec.onresult = (event) => {
            let text = '';
            for (let i = 0; i < event.results.length; i += 1) {
              text += event.results[i][0]?.transcript ?? '';
            }
            setTranscript(text.trim());
          };
          rec.onerror = () => {
            // Optional live transcript
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Ignore optional speech recognition errors
        }
      }
    } catch (err) {
      setStatus('error');
      setErrorMsg(
        err instanceof Error
          ? `Could not access microphone: ${err.message}`
          : 'Microphone permission was denied or no microphone was found.',
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAttach = async () => {
    if (!audioBlob) return;
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result);
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed to encode audio.'));
      reader.readAsDataURL(audioBlob);
    });

    const cleanMime = (audioBlob.type || 'audio/webm').split(';')[0];
    const attachment: AttachmentInput = {
      id: `voice-${Date.now()}`,
      name: `voice-note-${new Date().toTimeString().slice(0, 5).replace(':', '')}.webm`,
      mimeType: cleanMime,
      size: audioBlob.size,
      kind: 'audio',
      dataBase64: base64,
    };
    onSaveRecording(attachment, transcript.trim() || undefined);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="voice-modal-title" className="text-lg font-semibold text-slate-900">
            Record a Voice Note
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close voice recorder"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-sm text-slate-600">
          Speak naturally in your own words. You can review the recording before attaching it.
        </p>

        {status === 'error' && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div className="text-2xl font-mono font-semibold text-slate-800">
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:
            {String(seconds % 60).padStart(2, '0')}
          </div>

          <div className="mt-4 flex items-center gap-3">
            {status === 'idle' || status === 'error' ? (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-900"
              >
                <Mic className="h-4 w-4" />
                Start Recording
              </button>
            ) : null}

            {status === 'recording' ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
              >
                <Square className="h-4 w-4" />
                Stop Recording
              </button>
            ) : null}
          </div>

          {audioUrl && status === 'recorded' && (
            <div className="mt-4 w-full space-y-3">
              <audio controls src={audioUrl} className="w-full" />
              {transcript && (
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Live transcript preview: </span>
                  {transcript}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          {status === 'recorded' && (
            <button
              type="button"
              onClick={handleAttach}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Check className="h-4 w-4" />
              Attach Voice Note
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
