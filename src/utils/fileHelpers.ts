import type { AttachmentInput, CivicAidAnalysis } from '../../shared/types';

export function formatCheckedTime(iso?: string): string {
  if (!iso) return 'Not checked';
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function fileToAttachment(file: File): Promise<AttachmentInput> {
  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      `File "${file.name}" is too large (${formatBytes(file.size)}). Maximum size is 10 MB.`,
    );
  }

  const mime = file.type || 'application/octet-stream';
  const isImage = mime.startsWith('image/');
  const isAudio = mime.startsWith('audio/');
  const isPlainText =
    mime.startsWith('text/') ||
    /\.(txt|md|csv|json|log)$/i.test(file.name);

  if (isPlainText) {
    const textContent = await file.text();
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      mimeType: mime.startsWith('text/') ? mime : 'text/plain',
      size: file.size,
      kind: 'document',
      textContent: textContent.slice(0, 80_000),
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  const commaIndex = dataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;

  return {
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: mime,
    size: file.size,
    kind: isImage ? 'image' : isAudio ? 'audio' : 'document',
    dataBase64: base64,
  };
}

export function buildExportMarkdown(analysis: CivicAidAnalysis): string {
  const lines: string[] = [];
  lines.push(`# ${analysis.title}`);
  lines.push(
    `Generated: ${formatCheckedTime(analysis.createdAt)} | Mode: ${
      analysis.mode === 'live_gemini'
        ? `Live Gemini (${analysis.modelUsed})`
        : 'Demo Mode (offline sample)'
    }`,
  );
  lines.push('');

  if (analysis.safety.isEmergency && analysis.safety.emergencyInstruction) {
    lines.push(`> **EMERGENCY NOTICE:** ${analysis.safety.emergencyInstruction}`);
    lines.push('');
  }
  if (analysis.safety.isMedical && analysis.safety.medicalNotice) {
    lines.push(`> **MEDICAL NOTICE:** ${analysis.safety.medicalNotice}`);
    lines.push('');
  }

  lines.push('## 1. Summary');
  lines.push(analysis.summary);
  lines.push(`_${analysis.summaryProvenanceNote}_`);
  lines.push('');

  lines.push('## 2. Key Facts');
  for (const f of analysis.facts) {
    const prov =
      f.provenance === 'user_provided'
        ? 'User-provided'
        : f.provenance === 'sourced_fact'
          ? `Sourced (${f.sourceName ?? 'External source'}, checked ${formatCheckedTime(f.checkedAt)})`
          : 'AI suggestion (verify)';
    lines.push(`- **${f.label}:** ${f.value} [${prov}]`);
  }
  lines.push('');

  if (analysis.uncertainties.length > 0) {
    lines.push('## Uncertainties & Missing Information');
    for (const u of analysis.uncertainties) {
      lines.push(`- ${u.description} _(Impact: ${u.impact})_`);
    }
    lines.push('');
  }

  if (
    analysis.safety.clinicianQuestions &&
    analysis.safety.clinicianQuestions.length > 0
  ) {
    lines.push('## Questions for Your Clinician');
    for (const q of analysis.safety.clinicianQuestions) {
      lines.push(`- ${q}`);
    }
    lines.push('');
  }

  lines.push('## 3. Suggested Actions (Ordered by Urgency & Effort)');
  for (const a of analysis.actions) {
    lines.push(
      `- **[${a.urgency.toUpperCase()} | ${a.effort} effort | ${a.timeframe}] ${a.title}**: ${a.description}`,
    );
  }
  lines.push('');

  lines.push('## 4. Relevant Resources & Services');
  for (const r of analysis.resources) {
    lines.push(
      `- [${r.name}](${r.url}) — ${r.description} (${r.sourceAttribution}; checked ${formatCheckedTime(r.checkedAt)})`,
    );
  }
  lines.push('');

  lines.push('## 5. Action Checklist');
  for (const c of analysis.checklist) {
    lines.push(`- [${c.completed ? 'x' : ' '}] ${c.text} (${c.urgency})`);
  }

  return lines.join('\n');
}
