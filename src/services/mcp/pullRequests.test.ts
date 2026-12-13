import test from 'node:test';
import assert from 'node:assert/strict';
import { prTools, readPull } from './pullRequests';
import { pullReference, reviewAnswer } from './review';
import { diffRows } from '../../utils/pullDiff';

const ref = { owner: 'team', repo: 'hub', number: 5 };
test('PR metadata is read-only, redacted and does not require check permissions', async () => {
  assert.ok(prTools.every((t) => t.annotations?.readOnlyHint));
  const info = await readPull(
    prTools[0].name,
    ref,
    async (url, init) => {
      assert.equal(init?.method ?? 'GET', 'GET');
      return String(url).includes('/check-runs')
        ? new Response('', { status: 403 })
        : Response.json({
            title: 'Fix login',
            user: { login: 'sam' },
            body: 'secret123',
            head: { ref: 'feature', sha: 'a'.repeat(40) },
            base: { ref: 'main', sha: 'b'.repeat(40) },
            state: 'open',
            changed_files: 1,
            additions: 1,
            deletions: 1,
          });
    },
    'secret123',
  );
  assert.ok('title' in info);
  assert.equal(info.checks, undefined);
  assert.equal(info.description, '[REDACTED]');
  const answer = reviewAnswer(ref, { ...info, files: [], truncated: false });
  assert.deepEqual(pullReference(answer.citations![0].url), ref);
  assert.deepEqual(pullReference('What changed in PR #5?', 'team/hub'), ref);
  assert.equal(pullReference('PR #5'), 'missing');
});
test('PR patches are bounded and unavailable patches have a fallback', async () => {
  const result = await readPull(
    prTools[1].name,
    ref,
    async () => Response.json(Array(51).fill({ filename: 'file', patch: '+'.repeat(25000) })),
    'secret123',
  );
  assert.ok('files' in result && result.truncated);
  assert.equal(result.files.length, 50);
  assert.equal(
    result.files.reduce((n, f) => n + (f.patch?.length ?? 0), 0),
    120000,
  );
  assert.match(diffRows(result.files[49])[0], /No patch/);
  assert.deepEqual(
    diffRows({ ...result.files[0], truncated: false, patch: '@@ -1 +1 @@\n-old\n+<script>' }).slice(1),
    ['-old', '+<script>'],
  );
  await assert.rejects(readPull(prTools[1].name, { ...ref, repo: '..' }, fetch, ''), /Expected/);
});
