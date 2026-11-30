/** Read provider data payloads per SSE event (supports multi-line data frames and final frame without trailing newline). */
export async function* streamSseData(body: ReadableStream<Uint8Array>, onDone?: () => void): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventDataLines: string[] = [];
  let ended = false;

  const flushEvent = (): { done?: boolean; payload?: string } => {
    if (eventDataLines.length === 0) return {};
    const joined = eventDataLines.join('\n').trim();
    eventDataLines = [];
    if (!joined) return {};
    if (joined === '[DONE]') {
      onDone?.();
      return { done: true };
    }
    return { payload: joined };
  };

  try {
    while (!ended) {
      const { value, done } = await reader.read();
      ended = done;
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? '' : lines.pop() ?? '';
      for (const line of lines) {
        if (line === '') {
          const out = flushEvent();
          if (out.done) return;
          if (out.payload) yield out.payload;
          continue;
        }
        if (line.startsWith('data:')) {
          const slice = line.slice(5);
          eventDataLines.push(slice.startsWith(' ') ? slice.slice(1) : slice);
        }
      }
      if (done) {
        const out = flushEvent();
        if (out.done) return;
        if (out.payload) yield out.payload;
      }
    }
  } finally {
    if (!ended) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
