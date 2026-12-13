import test from 'node:test';
import assert from 'node:assert/strict';
import { handleGithubVirtualMcp } from './virtualConnectors';
import { approvalChanges } from '../../utils/approvalDiff';

for (const name of ['github_push_file', 'github_push_files_batch']) {
  test(name + ' never creates a duplicate commit for an applied revision', async () => {
    const file = { path: 'file.txt', content: 'hello' };
    const calls: string[] = [];
    const response = await handleGithubVirtualMcp({
      method: 'tools/call',
      secrets: { bearerToken: 'fake-token' },
      rpcParams: { name, arguments: { owner: 'team', repo: 'hub', ...file, files: [file] } },
      fetchFn: async (url, init) => {
        const path = new URL(String(url)).pathname;
        calls.push((init?.method ?? 'GET') + ' ' + path);
        if (path.includes('/contents/'))
          return Response.json({ sha: 'previous', encoding: 'base64', content: 'aGVsbG8=\n' });
        if (path.endsWith('/hub')) return Response.json({ default_branch: 'main' });
        if (path.includes('/git/ref/')) return Response.json({ object: { sha: 'head' } });
        if (path.endsWith('/commits/head')) return Response.json({ tree: { sha: 'tree' } });
        if (path.endsWith('/blobs')) return Response.json({ sha: 'blob' });
        if (path.endsWith('/trees')) return Response.json({ sha: 'tree' });
        throw new Error('Unexpected write');
      },
    });
    assert.match(JSON.stringify(response), /already ?applied/i);
    assert.ok(!calls.some((call) => /^(PUT|PATCH)|POST .*commits/.test(call)));
  });
}
test('creation approvals show the exact target and visibility', () => {
  assert.match(
    approvalChanges({}, { name: 'app', private: true }, {}, 'github_create_repo')[0].name,
    /private/,
  );
  assert.match(
    approvalChanges({}, { repo: 'app', owner: 'team', branch: 'feat' }, {}, 'github_create_branch')[0].next,
    /team\/app.*feat/,
  );
});
