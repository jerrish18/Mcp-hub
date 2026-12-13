import type { ProjectProfile } from '../types';
import { redactSecrets } from './redact';

export const memoryLabels = {
  repo: 'Repository (owner/repo)',
  branch: 'Branch',
  lastDecision: 'Last decision',
  nextStep: 'Next step',
};
export type ProjectMemory = Pick<ProjectProfile, keyof typeof memoryLabels>;
export const memoryKeys = Object.keys(memoryLabels) as (keyof ProjectMemory)[];

export function projectMemory(input: ProjectMemory, secrets: string[] = []): ProjectMemory {
  const result: ProjectMemory = {};
  for (const key of memoryKeys) {
    const value = typeof input[key] === 'string' ? input[key]?.trim() : '';
    if (!value || value.length > (key === 'repo' || key === 'branch' ? 200 : 500)) continue;
    if (key === 'repo' && !/^[a-z0-9-]+\/(?!\.{1,2}$)[\w.-]+$/i.test(value)) continue;
    if (
      redactSecrets(value, secrets) !== value ||
      /(?:gh[ousr]_|glpat-|-----BEGIN .*PRIVATE KEY|:\/\/[^/\s]+:[^/\s]+@)/i.test(value)
    )
      continue;
    result[key] = value;
  }
  return result;
}
