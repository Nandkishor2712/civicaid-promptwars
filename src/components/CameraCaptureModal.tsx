import { useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, X, AlertCircle } from 'lucide-react';
import type { AttachmentInput } from '../../shared/types';

export function CameraCaptureModal({
  open,
  onClose,
  onCapturePhoto,
}: {
  open: boolean;
  onClose: () => void;
  onCapturePhoto: (attachment: AttachmentInput) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<'starting' | 'streaming' | 'captured' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setStatus('starting');
    setErrorMsg('');
    setPreviewDataUrl(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMsg(
        'Camera capture is unavailable in this browser context. You can attach an existing photo file instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus('streaming');
    } catch (err) {
      setStatus('error');
      setErrorMsg(
        err instanceof Error
          ? `Could not access camera: ${err.message}`
          : 'Camera permission was denied or no camera was detected.',
      );
    }
  };

  useEffect(() => {
    if (open) {
      void startCamera();
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => {
        window.removeEventListener('keydown', onKey);
        stopCamera();
      };
    } else {
      stopCamera();
      setPreviewDataUrl(null);
      setErrorMsg('');
    }
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const takeSnapshot = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setPreviewDataUrl(dataUrl);
    stopCamera();
    setStatus('captured');
  };

  const handleUsePhoto = () => {
    if (!previewDataUrl) return;
    const commaIdx = previewDataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;
    const approxBytes = Math.round((base64.length * 3) / 4);

    onCapturePhoto({
      id: `cam-${Date.now()}`,
      name: `camera-photo-${new Date().toTimeString().slice(0, 5).replace(':', '')}.jpg`,
      mimeType: 'image/jpeg',
      size: approxBytes,
      kind: 'image',
      dataBase64: base64,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="camera-modal-title" className="text-lg font-semibold text-slate-900">
            Capture Photo of Document or Situation
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close camera modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-sm text-slate-600">
          Take a clear photo of a notice, street sign, medication bottle, or medical summary.
        </p>

        {status === 'error' && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt="Captured preview"
              className="max-h-72 w-full object-contain"
            />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="max-h-72 w-full object-contain"
            />
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          {status === 'streaming' && (
            <button
              type="button"
              onClick={takeSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-800 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-900"
            >
              <Camera className="h-4 w-4" />
              Take Photo
            </button>
          )}
          {status === 'captured' && (
            <>
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                Retake
              </button>
              <button
                type="button"
                onClick={handleUsePhoto}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Check className="h-4 w-4" />
                Attach Photo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
