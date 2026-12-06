import type { AnalyzeRequest, CivicAidAnalysis } from '../../shared/types';

export interface StreamCallbacks {
  onStage: (stepIndex: number, message: string) => void;
  onSearchQuery: (query: string) => void;
  onThought: (text: string) => void;
}

export async function analyzeWithStream(
  payload: AnalyzeRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<CivicAidAnalysis> {
  const res = await fetch('/api/analyze/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'Analysis failed.');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    return (await res.json()) as CivicAidAnalysis;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: CivicAidAnalysis | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      let evName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          evName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) continue;
      const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;

      if (evName === 'progress') {
        if (parsed.type === 'stage') {
          callbacks.onStage(
            typeof parsed.stepIndex === 'number' ? parsed.stepIndex : 0,
            typeof parsed.message === 'string' ? parsed.message : '',
          );
        } else if (
          parsed.type === 'search_query' &&
          typeof parsed.query === 'string'
        ) {
          callbacks.onSearchQuery(parsed.query);
        } else if (
          parsed.type === 'thought' &&
          typeof parsed.text === 'string'
        ) {
          callbacks.onThought(parsed.text);
        }
      } else if (evName === 'result') {
        finalResult = parsed as unknown as CivicAidAnalysis;
      } else if (evName === 'error') {
        throw new Error(
          (parsed.error as string) || 'Streaming analysis failed.',
        );
      }
    }
  }

  if (!finalResult) {
    throw new Error('Did not receive final structured guidance.');
  }
  return finalResult;
}
