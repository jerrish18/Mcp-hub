import { useEffect, useState } from 'react';
import { loadReview, pullReference, type Review, type ReviewContext } from '../../services/mcp/review';
import { diffRows } from '../../utils/pullDiff';
import type { ChatMessage } from '../../types';

export function PullRequestDiffPanel({
  message,
  context,
  close,
}: {
  message: ChatMessage;
  context: ReviewContext;
  close: () => void;
}) {
  const [data, setData] = useState<Review>();
  const [error, setError] = useState('');
  const [index, select] = useState(0);
  const [version, refresh] = useState(0);
  const [filter, search] = useState('');
  const link = message.citations?.[0]?.url ?? '';
  const { agent, servers, settings, project } = context;
  useEffect(() => {
    const ref = pullReference(link);
    if (!ref || ref === 'missing') return;
    const ctrl = new AbortController();
    void loadReview(ref, { agent, servers, settings, project }, ctrl.signal)
      .then((result) => {
        if (ctrl.signal.aborted) return;
        setData(result);
        setError('');
        select(0);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('Could not load this revision. Check GitHub access.');
      });
    return () => ctrl.abort();
  }, [link, version, agent, servers, settings, project]);
  const file = data?.files[index];
  return (
    <aside
      aria-label="Pull request Canvas"
      className="fixed inset-0 z-50 flex flex-col gap-3 border-l border-slate-400/30 bg-[var(--m3-surface)] p-4 text-[var(--hub-ink)] shadow-xl md:static md:w-[52%] md:shrink-0"
    >
      <header className="flex items-center gap-3">
        <strong className="mr-auto truncate">{message.citations?.[0]?.title}</strong>
        <button onClick={() => refresh((v) => v + 1)}>Refresh</button>
        <button onClick={close} className="p-2">
          Close
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading diff…</p>}
      {data && (
        <>
          <p className="break-all text-sm">
            {data.head} → {data.base} · {data.sha.slice(0, 12)}
          </p>
          {!message.content.endsWith(data.sha.slice(0, 12)) && (
            <p role="status">Updated since the chat answer. Showing the latest revision.</p>
          )}
          {data.truncated && (
            <a className="underline" href={data.html_url} target="_blank" rel="noreferrer">
              Partial preview · View full diff on GitHub
            </a>
          )}
          <input
            aria-label="Find file"
            className="rounded-lg border border-slate-400/40 bg-transparent p-2"
            placeholder="Find file…"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <div className="max-h-[24vh] overflow-auto text-sm">
            {data.files.map(
              (f, i) =>
                f.filename.toLowerCase().includes(filter.toLowerCase()) && (
                  <button
                    key={i}
                    aria-pressed={index === i}
                    onClick={() => select(i)}
                    className="flex w-full gap-3 rounded-lg p-2 text-left aria-pressed:bg-blue-500/15"
                  >
                    <span className="mr-auto truncate">{f.filename}</span>
                    <span className="text-emerald-600">+{f.additions}</span>
                    <span className="text-rose-500">−{f.deletions}</span>
                  </button>
                ),
            )}
          </div>
          {file ? (
            <>
              <strong className="break-all text-sm">
                {file.status} · {file.filename}
                {file.truncated && ' · Truncated'}
              </strong>
              <pre
                key={index}
                className="min-h-0 flex-1 overflow-auto rounded-xl bg-slate-950 py-3 text-xs leading-5 text-slate-200"
              >
                {diffRows(file).map((line, i) => (
                  <code
                    key={i}
                    className={
                      'block min-h-5 w-max min-w-full px-3 ' +
                      (line.startsWith('+')
                        ? 'bg-emerald-900/50 text-emerald-200'
                        : line.startsWith('-')
                          ? 'bg-rose-900/50 text-rose-200'
                          : line.startsWith('@@')
                            ? 'text-sky-300'
                            : '')
                    }
                  >
                    {line}
                  </code>
                ))}
              </pre>
            </>
          ) : (
            <p>No changed files.</p>
          )}
        </>
      )}
    </aside>
  );
}
