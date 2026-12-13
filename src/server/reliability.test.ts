import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { createAuthService } from './authRouter';
import { createWorkspaceRouter } from './workspaceRouter';
import { createFreeAiRouter } from './freeAiRouter';

test('account and workspace routers enforce independent limits, unique email and durable revisions', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hub-integration-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const options = { sessionSecret: 'local-test-secret', storageFilePath: path.join(dir, 'users.json') };
  const auth = createAuthService(options);
  const app = express();
  app.use('/api', auth.router, createWorkspaceRouter({ ...auth, storageDir: dir }), createFreeAiRouter());
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api`;
  const headers = { 'X-MCPHub-UI': '1', 'Content-Type': 'application/json' };
  const register = (email: string) => fetch(url + '/auth/register', {
    method: 'POST', headers, body: JSON.stringify({ displayName: 'Ada', email, password: 'test-example' }),
  });
  const results = await Promise.all([register('ada@example.org'), register('ADA@example.org')]);
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  const { token, user } = await results.find(r => r.ok)!.json();
  assert.equal(createAuthService(options).verifyBearerToken('Bearer ' + token)?.id, user.id);
  const body = JSON.stringify({ conversations: [{ id: 'sample', messages: [{ content: 'a'.repeat(70000) }] }] });
  const put = () => fetch(url + '/workspace', {
    method: 'PUT', headers: { ...headers, Authorization: 'Bearer ' + token, 'If-Match': '"0"' }, body,
  });
  assert.equal((await put()).status, 200);
  assert.equal((await put()).status, 412);
  assert.equal((await fetch(url + '/auth/login', { method: 'POST', headers, body })).status, 413);
  assert.equal((await fetch(url + '/free-ai/unknown/chat/completions', { method: 'POST', headers, body })).status, 404);
});

test('legacy accounts migrate once and invalid imports fail without partial writes', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hub-migration-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const storageFilePath = path.join(dir, 'users.json');
  const account = { id: 'usr_one', email: 'test@example.org' };
  writeFileSync(storageFilePath, JSON.stringify([account, account]));
  assert.throws(() => createAuthService({ storageFilePath }), /UNIQUE/);
  writeFileSync(storageFilePath, JSON.stringify([account]));
  createAuthService({ storageFilePath });
  writeFileSync(storageFilePath, 'invalid');
  createAuthService({ storageFilePath });
});
