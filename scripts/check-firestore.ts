import assert from 'node:assert/strict';
import { connectFirestoreEmulator, doc, getDoc, terminate } from 'firebase/firestore';
import { auth, db } from '../src/services/firebase/client';
import { DEFAULT_SETTINGS } from '../src/store/defaults';
import {
  fetchRemoteWorkspace, pushRemoteWorkspace, deleteRemoteConversation, type WorkspaceSnapshot,
} from '../src/services/storage/accountSync';

const id = 'test_' + crypto.randomUUID();
const user = { id, email: 'local@example.org', displayName: 'Local', provider: 'google' as const };
connectFirestoreEmulator(db, '127.0.0.1', 8491, { mockUserToken: { sub: id, email_verified: true } });
await auth.authStateReady();
Object.defineProperty(auth, 'currentUser', { value: { uid: id, emailVerified: true } });
const snapshot: WorkspaceSnapshot = {
  agents: [], servers: [], dynamicModels: [], dismissedDefaultServerIds: [], savedStudyNotes: [],
  updatedAt: Date.now(), settings: DEFAULT_SETTINGS,
  projects: [{id:'proj_1',name:'Hub',instructions:'',description:'',pinnedFiles:[],repo:'team/hub',
    branch:'main',lastDecision:'Use local drafts',nextStep:'Review changes',updatedAt:Date.now()}],
  conversations: [{
    id: 'testchat', agentId: 'agent_general', title: 'Long conversation', modelId: 'demo-sandbox',
    effort: 'medium', chatMode: 'general', knowledgeSource: 'auto', studyInstructions: '',
    createdAt: Date.now(), updatedAt: Date.now(),
    messages: Array.from({ length: 501 }, (_, i) => ({
      id: 'm' + i, role: 'user', content: 'message ' + i, createdAt: Date.now() + i,
    })),
  }],
};
try {
  await assert.rejects(getDoc(doc(db, 'users', 'another', 'conversations', 'testchat')), /permission/i);
  await pushRemoteWorkspace(user, snapshot);
  const loaded = await fetchRemoteWorkspace(user);
  assert.equal(loaded?.projects?.[0].nextStep,'Review changes');
  delete snapshot.projects![0].nextStep;
  assert.deepEqual(loaded?.conversations?.[0].messages.map(m => m.id), snapshot.conversations[0].messages.map(m => m.id));
  snapshot.conversations[0].messages.splice(49);
  snapshot.conversations[0].updatedAt++;
  await pushRemoteWorkspace(user, snapshot);
  assert.equal((await fetchRemoteWorkspace(user))?.projects?.[0].nextStep,undefined);
  assert.equal((await fetchRemoteWorkspace(user))?.conversations?.[0].messages.length, 49);
  assert.equal((await getDoc(doc(db, 'users', id, 'conversations', 'testchat', 'pages', '0'))).exists(), false);
  await deleteRemoteConversation(user, 'testchat');
  assert.equal((await fetchRemoteWorkspace(user))?.conversations?.length, 0);
  assert.deepEqual((await fetchRemoteWorkspace(user))?.removed, ['conversation_testchat']);
  console.log('Firestore owner isolation, history pagination, edit and deletion passed');
} finally {
  await terminate(db);
}
