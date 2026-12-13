import type { McpTool } from '../../types';
import { redactSecrets } from '../../utils/redact';
import type { FetchLike } from '../auth/oauth';

export const prTools: McpTool[] = [
  ['github_get_pull_request', 'Read a pull request and available check results'],
  ['github_list_pull_request_files', 'Read changed files and bounded patches for a pull request'],
].map(([name, description]) => ({
  name,
  description,
  inputSchema: {
    type: 'object',
    required: ['owner', 'repo', 'number'],
    properties: {
      owner: { type: 'string' },
      repo: { type: 'string' },
      number: { type: 'integer', minimum: 1 },
    },
  },
  annotations: { title: description, readOnlyHint: true, idempotentHint: true },
}));

export type PullRef = { owner: string; repo: string; number: number };
export type PullFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  truncated?: boolean;
};
export type PullInfo = {
  title: string;
  state: string;
  author: string;
  description: string;
  base: string;
  head: string;
  sha: string;
  baseSha: string;
  html_url: string;
  checks?: string;
  changed_files: number;
  additions: number;
  deletions: number;
};

export async function readPull(
  name: string,
  args: Record<string, unknown>,
  fetchFn: FetchLike,
  token: string,
) {
  const { owner, repo, number } = args;
  if (
    typeof owner !== 'string' ||
    !/^[\w-]+$/.test(owner) ||
    typeof repo !== 'string' ||
    !/^(?!\.{1,2}$)[\w.-]+$/.test(repo) ||
    typeof number !== 'number' ||
    !Number.isSafeInteger(number) ||
    number < 1
  )
    throw new Error('Expected a repository owner, name and positive PR number.');
  const path = '/repos/' + owner + '/' + repo;
  const get = async (suffix: string) => {
    const res = await fetchFn('https://api.github.com' + path + suffix, {
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token },
    });
    if (!res.ok) throw new Error('GitHub API ' + res.status + '. Check the PR number and repository access.');
    return res.json();
  };
  const clean = (s: string) => redactSecrets(s, [token]);
  const pull = '/pulls/' + number;
  if (name === 'github_list_pull_request_files') {
    const rows: PullFile[] = await get(pull + '/files?per_page=51');
    let remaining = 120000;
    const files = rows.slice(0, 50).map(({ filename, status, additions, deletions, patch }) => {
      const limited = patch?.slice(0, Math.min(remaining, 24000));
      remaining -= limited?.length ?? 0;
      return {
        filename: clean(filename),
        status,
        additions,
        deletions,
        patch: limited && clean(limited),
        truncated: patch !== limited,
      };
    });
    return { files, truncated: rows.length > 50 || files.some((f) => f.truncated) };
  }
  const p = await get(pull);
  let checks: string | undefined;
  if (/^[a-f0-9]{40}$/i.test(p.head.sha)) {
    const result = await get('/commits/' + p.head.sha + '/check-runs?per_page=100').catch(() => null);
    if (result?.check_runs?.length) {
      const runs: { conclusion: string | null }[] = result.check_runs;
      checks =
        runs.filter((r) => r.conclusion === 'success').length +
        ' passed of ' +
        runs.length +
        (result.total_count > runs.length ? ' shown' : '');
    }
  }
  return {
    title: clean(p.title),
    state: p.merged ? 'merged' : p.state,
    author: clean(p.user?.login ?? 'unknown'),
    description: clean((p.body ?? '').slice(0, 4000)),
    base: clean(p.base.ref),
    head: clean(p.head.ref),
    baseSha: p.base.sha,
    sha: p.head.sha,
    checks,
    changed_files: p.changed_files,
    additions: p.additions,
    deletions: p.deletions,
    html_url: 'https://github.com/' + owner + '/' + repo + '/pull/' + number,
  } satisfies PullInfo;
}
