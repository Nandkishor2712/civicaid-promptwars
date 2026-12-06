import type { CivicAidAnalysis } from '../../shared/types';

export function buildReadAloudScript(analysis: CivicAidAnalysis): string {
  const parts: string[] = [];
  parts.push(`${analysis.title}.`);
  if (analysis.safety.isEmergency && analysis.safety.emergencyInstruction) {
    parts.push(`Emergency warning: ${analysis.safety.emergencyInstruction}`);
  }
  if (analysis.safety.isMedical && analysis.safety.medicalNotice) {
    parts.push(`Medical notice: ${analysis.safety.medicalNotice}`);
  }
  parts.push(`Summary: ${analysis.summary}`);
  if (analysis.actions.length > 0) {
    parts.push('Top suggested next steps:');
    analysis.actions.slice(0, 4).forEach((a, i) => {
      parts.push(`Step ${i + 1}, ${a.urgency} priority: ${a.title}. ${a.description}`);
    });
  }
  if (analysis.checklist.length > 0) {
    parts.push('Checklist items:');
    analysis.checklist.forEach((c) => {
      parts.push(`${c.completed ? 'Completed' : 'Pending'}: ${c.text}.`);
    });
  }
  return parts.join(' ');
}

export class CivicSpeechController {
  private audioEl: HTMLAudioElement | null = null;
  private audioUrl: string | null = null;

  stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = null;
    }
  }

  async speak(
    text: string,
    preferredMode: 'auto' | 'demo',
    onEnd: () => void,
    onError: (msg: string) => void,
  ): Promise<'gemini_tts' | 'browser_tts'> {
    this.stop();

    if (preferredMode !== 'demo') {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, preferredMode }),
        });
        const data = (await res.json()) as {
          mode?: string;
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.mode === 'gemini_tts' && data.audioBase64) {
          const binary = atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
          this.audioUrl = URL.createObjectURL(blob);
          const audio = new Audio(this.audioUrl);
          this.audioEl = audio;
          audio.onended = () => {
            this.stop();
            onEnd();
          };
          audio.onerror = () => {
            this.stop();
            onError('Could not play generated speech audio.');
          };
          await audio.play();
          return 'gemini_tts';
        }
      } catch {
        // Fall through to browser speechSynthesis
      }
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onError('Read-aloud speech is not supported in this browser.');
      return 'browser_tts';
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.98;
    utterance.onend = () => onEnd();
    utterance.onerror = () => onError('Browser speech playback stopped.');
    window.speechSynthesis.speak(utterance);
    return 'browser_tts';
  }
}
