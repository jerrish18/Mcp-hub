import test from 'node:test';
import assert from 'node:assert/strict';
import { loginAppAccount, workspaceRequest } from './appAuth';

test('parallel expired workspace requests share one refresh and retry for the same account only', async t => {
  let refreshes = 0;
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    if (path === '/api/auth/login') return Response.json({
      user: { id: 'a', email: 'sample@example.org', displayName: 'Sample' },
      token: 'first', refreshToken: 'rotate',
    });
    if (path === '/api/auth/refresh') {
      refreshes++;
      return Response.json({ token: 'second', refreshToken: 'new' });
    }
    assert.equal(path, '/api/workspace');
    requests++;
    const authorized = new Headers(init.headers).get('Authorization') === 'Bearer second';
    return new Response(null, { status: authorized ? 200 : 401 });
  });
  await loginAppAccount({ email: 'sample@example.org', password: 'fixture' });
  const results = await Promise.all([workspaceRequest('a', {}), workspaceRequest('a', {})]);
  assert.ok(results.every(r => r.ok));
  assert.equal(refreshes, 1);
  assert.equal(requests, 4);
  await assert.rejects(workspaceRequest('b', {}), /Session changed/);
});
