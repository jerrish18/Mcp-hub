import type { AgentProfile, AppSettings, ChatMessage, McpServerConfig, ProjectProfile } from '../../types';
import { buildAgentToolCatalog, resolveToolPermissionPolicy } from '../llm/agentLoop';
import { loadServerSecrets } from '../storage/secureStorage';
import { callMcpTool } from './client';
import type { PullFile, PullInfo, PullRef } from './pullRequests';

export type ReviewContext = {
  agent: AgentProfile;
  servers: McpServerConfig[];
  project?: ProjectProfile | null;
  settings: AppSettings;
};
export type Review = PullInfo & { files: PullFile[]; truncated: boolean };
const askRepo = 'Which repository? Send a GitHub PR link or reply with owner/repo.';
export const connectPrompt = 'Connect GitHub to read this pull request.';
export function pullReference(text: string, previous = ''): PullRef | 'missing' | null {
  const link = text.match(/https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/pull\/(\d+)\b/i);
  if (link) return { owner: link[1], repo: link[2], number: Number(link[3]) };
  const short = text.match(/(?:^|\s)([\w-]+)\/([\w.-]+)#(\d+)\b/);
  if (short && /\b(pr|pull request)\b/i.test(text))
    return { owner: short[1], repo: short[2], number: Number(short[3]) };
  const id = text.match(/\b(?:pr|pull request)\s*#?(\d+)\b/i);
  if (!id) return null;
  const repo = (text.match(/(?:^|\s)([\w-]+\/[\w.-]+)/)?.[1] || previous).replace(/\.$/, '').split('/');
  return repo.length === 2 ? { owner: repo[0], repo: repo[1], number: Number(id[1]) } : 'missing';
}

export async function loadReview(
  ref: PullRef,
  context: ReviewContext,
  signal?: AbortSignal,
): Promise<Review> {
  const { agent, servers, project, settings } = context;
  const server = servers.find(
    (s) => s.url === 'virtual://github-api' && s.enabled && s.status === 'connected',
  );
  if (!server) throw new Error(connectPrompt);
  const { tools } = buildAgentToolCatalog(agent, [server], project?.allowedServerIds);
  const read = async (toolName: string) => {
    if (
      !tools.some((t) => t.originalName === toolName && t.isReadOnly) ||
      resolveToolPermissionPolicy({
        agent,
        qualifiedKey: server.id + ':' + toolName,
        toolName,
        args: ref,
        settingsToolPolicies: settings.toolPolicies,
      }) === 'deny'
    )
      throw new Error('GitHub PR reads are unavailable. Check tool permissions or reconnect GitHub.');
    const res = await callMcpTool({
      server,
      secrets: await loadServerSecrets(server.id),
      toolName,
      args: ref,
      signal,
    });
    if (res.isError) throw new Error(res.text);
    return JSON.parse(res.text);
  };
  const info: PullInfo = await read('github_get_pull_request');
  const files = await read('github_list_pull_request_files');
  return { ...info, ...files };
}

export function reviewAnswer(ref: PullRef, review: Review): Partial<ChatMessage> {
  const {
    title,
    description,
    author,
    state,
    head,
    base,
    sha,
    files,
    html_url,
    checks,
    changed_files,
    additions,
    deletions,
  } = review;
  const key = [...files].sort((a, b) => b.additions + b.deletions - a.additions - a.deletions).slice(0, 3);
  const content = [
    title + ' · ' + state + ' by ' + author,
    head + ' → ' + base + ' · ' + changed_files + ' files (+' + additions + ' −' + deletions + ')',
    description
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim()
      .split(/\n\s*\n/)[0]
      .slice(0, 320),
    ...key.map((f) => f.status + ' ' + f.filename + ' (+' + f.additions + ' −' + f.deletions + ')'),
    checks && 'Checks: ' + checks,
    review.truncated && 'Partial preview. See GitHub for the full diff.',
    'Revision ' + sha.slice(0, 12),
  ]
    .filter(Boolean)
    .join('\n');
  return {
    content,
    modelId: 'github-review',
    citations: [
      { title: ref.owner + '/' + ref.repo + ' #' + ref.number, url: html_url },
      ...key.map((f) => ({
        title: f.filename,
        url:
          html_url.split('/pull/')[0] +
          '/blob/' +
          (f.status === 'removed' ? review.baseSha : sha) +
          '/' +
          f.filename.split('/').map(encodeURIComponent).join('/'),
      })),
    ],
  };
}

export async function tryReview(
  text: string,
  history: ChatMessage[],
  context: ReviewContext,
  signal: AbortSignal,
) {
  const prior = history
    .slice()
    .reverse()
    .find((m) => m.modelId === 'github-review');
  const repoReply = history.at(-1)?.content === askRepo && /^[\w-]+\/[\w.-]+$/.test(text.trim());
  const ref = repoReply
    ? pullReference(history.at(-2)?.content ?? '', text.trim())
    : pullReference(text, context.project?.repo || prior?.citations?.[0]?.title.split(' ')[0]);
  if (!ref) return null;
  if (ref === 'missing') return { content: askRepo };
  try {
    return reviewAnswer(ref, await loadReview(ref, context, signal));
  } catch (error) {
    if (signal.aborted) throw error;
    return {
      content:
        error instanceof Error && /^(Connect GitHub|GitHub PR reads|GitHub API \d+)/.test(error.message)
          ? error.message
          : 'Could not read this pull request. Check GitHub access and try again.',
    };
  }
}
