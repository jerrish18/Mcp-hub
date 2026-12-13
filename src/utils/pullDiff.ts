import { parsePatch } from 'diff';
import type { PullFile } from '../services/mcp/pullRequests';

export function diffRows(file: PullFile) {
  if (!file.patch) return ['No patch available. Open the PR on GitHub for the complete file.'];
  const raw = file.patch.split('\n');
  if (file.truncated) return raw;
  try {
    const [parsed] = parsePatch('--- a/file\n+++ b/file\n' + file.patch);
    return parsed?.hunks.length
      ? parsed.hunks.flatMap((h) => [
          '@@ -' + h.oldStart + ',' + h.oldLines + ' +' + h.newStart + ',' + h.newLines + ' @@',
          ...h.lines,
        ])
      : raw;
  } catch {
    return raw;
  }
}
