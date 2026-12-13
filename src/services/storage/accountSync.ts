import { mergeConversation, messagePages } from './conversationHistory';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  limit,
  startAfter,
  runTransaction,
  type QueryDocumentSnapshot,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { DEFAULT_SETTINGS } from '../../store/defaults';
import type {
  AgentProfile,
  AppSettings,
  Conversation,
  McpServerConfig,
  ModelConfig,
  ProjectProfile,
  SavedPrompt,
} from '../../types';
import type { SavedStudyNote } from '../../utils/studyTools';
import { workspaceRequest, type AuthUser } from '../auth/appAuth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/client';
import {
  chunkArray,
  computeConversationSignature,
  computeDirtySyncPlan,
  computeStateSignature,
  computeStudyNoteSignature,
  FIRESTORE_BATCH_LIMIT,
  sanitizeConversationForSync,
  sanitizeDocId,
  sanitizeProjectsForSync,
  sanitizeSavedPromptsForSync,
  sanitizeServersForSync,
  sanitizeSettingsForSync,
  sanitizeStudyNoteForSync,
  stripUndefined,
  type DirtySyncPlan,
  type RemoteSyncBaseline,
} from './syncDiff';

export {
  chunkArray,
  computeConversationSignature,
  computeDirtySyncPlan,
  computeStateSignature,
  computeStudyNoteSignature,
  sanitizeConversationForSync,
  sanitizeServersForSync,
  sanitizeSettingsForSync,
  sanitizeStudyNoteForSync,
  stripUndefined,
  type DirtySyncPlan,
  type RemoteSyncBaseline,
};

export interface WorkspaceSnapshot {
  removed?: string[];
  settings: AppSettings;
  agents: AgentProfile[];
  servers: McpServerConfig[];
  dynamicModels: ModelConfig[];
  dismissedDefaultServerIds: string[];
  savedPrompts?: SavedPrompt[];
  projects?: ProjectProfile[];
  conversations: Conversation[];
  savedStudyNotes: SavedStudyNote[];
  updatedAt: number;
}

const remoteConversationVersions = new Map<string, unknown>();
const workspaceRevisions = new Map<string, number>();
const remoteBaselines = new Map<string, RemoteSyncBaseline>();
const hydratedUids = new Set<string>();

export function resetRemoteSyncBaseline(uid?: string): void {
  if (uid) {
    remoteBaselines.delete(uid);
    hydratedUids.delete(uid);
  } else {
    remoteBaselines.clear();
    hydratedUids.clear();
  }
}

export function getOrCreateBaseline(uid: string): RemoteSyncBaseline {
  let baseline = remoteBaselines.get(uid);
  if (!baseline) {
    baseline = {
      stateExists: false,
      stateSignature: null,
      convSignatures: new Map(),
      noteSignatures: new Map(),
    };
    remoteBaselines.set(uid, baseline);
  }
  return baseline;
}

export function getAccountScope(user: AuthUser | null): string {
  if (!user) return 'guest';
  return `${user.provider}:${user.id}`;
}

/**
 * Merges local scoped cache with remote account database snapshot using ID union and updatedAt winners.
 */
export function mergeWorkspaceSnapshots(
  local: WorkspaceSnapshot,
  remote: Partial<WorkspaceSnapshot> | null
): WorkspaceSnapshot {
  if (!remote) {
    return local;
  }

  const remoteUpdated = Number(remote.updatedAt) || 0;
  const localUpdated = Number(local.updatedAt) || 0;
  const preferRemote = remoteUpdated >= localUpdated;

  const settings = sanitizeSettingsForSync({
    ...DEFAULT_SETTINGS,
    ...(preferRemote ? local.settings : remote.settings),
    ...(preferRemote ? remote.settings : local.settings),
    onboardingCompleted: Boolean(
      local.settings.onboardingCompleted || remote.settings?.onboardingCompleted
    ),
  });

  // Merge agents by id (newest updatedAt wins)
  const agentMap = new Map<string, AgentProfile>();
  for (const a of local.agents) {
    agentMap.set(a.id, a);
  }
  for (const a of remote.agents ?? []) {
    const existing = agentMap.get(a.id);
    if (!existing || (a.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      agentMap.set(a.id, a);
    }
  }

  // Merge servers by id
  const serverMap = new Map<string, McpServerConfig>();
  const primaryServers = preferRemote ? (remote.servers ?? []) : local.servers;
  const secondaryServers = preferRemote ? local.servers : (remote.servers ?? []);
  for (const srv of secondaryServers) {
    serverMap.set(srv.id, srv);
  }
  for (const srv of primaryServers) {
    serverMap.set(srv.id, srv);
  }

  // Merge dismissed default server IDs
  const dismissedSet = new Set<string>(
    preferRemote
      ? (remote.dismissedDefaultServerIds ?? local.dismissedDefaultServerIds)
      : local.dismissedDefaultServerIds
  );

  // Merge dynamic models by id
  const modelMap = new Map<string, ModelConfig>();
  for (const m of local.dynamicModels) modelMap.set(m.id, m);
  for (const m of remote.dynamicModels ?? []) modelMap.set(m.id, m);

  // Merge conversations by id (newest updatedAt wins)
  const convMap = new Map<string, Conversation>();
  for (const c of local.conversations) {
    convMap.set(c.id, c);
  }
  for (const c of remote.conversations ?? []) {
    const existing = convMap.get(c.id);
    convMap.set(c.id, existing ? mergeConversation(existing, c) : c);
  }
  const removed = new Set(remote.removed ?? []);
  const conversations = Array.from(convMap.values()).filter(c => !removed.has('conversation_' + c.id)).sort((a, b) => b.updatedAt - a.updatedAt);

  // Merge saved study notes by id / messageId
  const noteMap = new Map<string, SavedStudyNote>();
  for (const n of local.savedStudyNotes) {
    noteMap.set(n.id, n);
  }
  for (const n of remote.savedStudyNotes ?? []) {
    const existingById = noteMap.get(n.id);
    if (!existingById || n.createdAt >= existingById.createdAt) {
      noteMap.set(n.id, n);
    }
  }
  const savedStudyNotes = Array.from(noteMap.values()).filter(n => !removed.has('note_' + n.id))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 80);

  // Merge saved prompt macros by id (newest updatedAt wins)
  const promptMap = new Map<string, SavedPrompt>();
  for (const p of local.savedPrompts ?? []) {
    promptMap.set(p.id, p);
  }
  for (const p of remote.savedPrompts ?? []) {
    const existing = promptMap.get(p.id);
    if (!existing || (p.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      promptMap.set(p.id, p);
    }
  }
  const savedPrompts = Array.from(promptMap.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 100);

  // Merge projects by id (newest updatedAt wins)
  const projectMap = new Map<string, ProjectProfile>();
  for (const proj of local.projects ?? []) {
    projectMap.set(proj.id, proj);
  }
  for (const proj of remote.projects ?? []) {
    const existing = projectMap.get(proj.id);
    if (!existing || (proj.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      projectMap.set(proj.id, proj);
    }
  }
  const projects = Array.from(projectMap.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 50);

  return {
    settings,
    agents: Array.from(agentMap.values()),
    servers: Array.from(serverMap.values()),
    dynamicModels: Array.from(modelMap.values()),
    dismissedDefaultServerIds: Array.from(dismissedSet),
    savedPrompts,
    projects,
    conversations,
    savedStudyNotes,
    updatedAt: Math.max(localUpdated, remoteUpdated, Date.now()),
  };
}

async function readCollection(uid: string, name: string) {
  const base = query(collection(db, 'users', uid, name), where('ownerId', '==', uid));
  const docs: QueryDocumentSnapshot[] = [];
  for (;;) {
    const last = docs.at(-1);
    const page = await getDocs(last ? query(base, startAfter(last), limit(30)) : query(base, limit(30)));
    docs.push(...page.docs);
    if (page.size < 30) return docs;
  }
}

export async function fetchRemoteWorkspace(
  user: AuthUser
): Promise<Partial<WorkspaceSnapshot> | null> {
  if (user.provider === 'app') {
    const res = await workspaceRequest(user.id, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`Workspace load failed (${res.status})`);
    }
    const body = (await res.json()) as { workspace: Partial<WorkspaceSnapshot> | null };
    workspaceRevisions.set(user.id, body.workspace?.updatedAt ?? 0);
    return body.workspace ?? null;
  }

  // Google account via Firestore
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== user.id || !fbUser.emailVerified) {
    return null;
  }
  const uid = fbUser.uid;
  const statePath = `users/${uid}/workspace/state`;
  let stateSnap;
  try {
    stateSnap = await getDoc(doc(db, 'users', uid, 'workspace', 'state'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, statePath);
  }

  const convsPath = `users/${uid}/conversations`;
  let convDocs;
  try {
    convDocs = await readCollection(uid, 'conversations');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, convsPath);
  }

  const notesPath = `users/${uid}/studyNotes`;
  let noteDocs;
  try {
    noteDocs = await readCollection(uid, 'studyNotes');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, notesPath);
  }

  const removed = (await readCollection(uid, 'deletions')).map(item => item.id);
  const stateData = stateSnap?.exists() ? stateSnap.data() : null;
  const baseline = getOrCreateBaseline(uid);
  baseline.stateExists = Boolean(stateData);
  baseline.convSignatures.clear();
  baseline.noteSignatures.clear();

  const conversations: Conversation[] = await Promise.all(convDocs.map(async (d: QueryDocumentSnapshot) => {
    const data = d.data();
    const conv: Conversation = {
      id: String(data.id ?? d.id),
      title: String(data.title ?? 'New Chat'),
      agentId: String(data.agentId ?? 'agent_general'),
      modelId: String(data.modelId ?? 'cloud-auto'),
      effort: (data.effort ?? 'medium') as Conversation['effort'],
      chatMode: (data.chatMode ?? 'professional') as Conversation['chatMode'],
      knowledgeSource: (data.knowledgeSource ?? 'auto') as Conversation['knowledgeSource'],
      studyInstructions: String(data.studyInstructions ?? ''),
      projectId: typeof data.projectId === 'string' ? data.projectId : data.projectId === null ? null : undefined,
      ...(data.forkedFrom && typeof data.forkedFrom === 'object'
        ? { forkedFrom: data.forkedFrom as Conversation['forkedFrom'] }
        : {}),
      ...(data.codingSession && typeof data.codingSession === 'object'
        ? { codingSession: data.codingSession as Conversation['codingSession'] }
        : {}),
      messages: Array.isArray(data.messages) ? (data.messages as Conversation['messages']) : [],
      createdAt: Number(data.clientCreatedAt ?? Date.now()),
      updatedAt: Number(data.clientUpdatedAt ?? Date.now()),
    };
    remoteConversationVersions.set(d.ref.path, data.updatedAt);
    const count = data.historyPages ?? 0;
    if (!Number.isInteger(count) || count < 0 || count >= 400) throw new Error('Invalid chat page count');
    const earlier: Conversation['messages'] = [];
    for (let i = 0; i < count; i++) {
      const page = (await getDoc(doc(d.ref, 'pages', String(i)))).data();
      if (!page || !Array.isArray(page.messages) || !page.updatedAt?.isEqual(data.updatedAt)) {
        throw new Error('Chat changed while loading. Sync again to refresh it.');
      }
      earlier.push(...page.messages);
    }
    conv.messages = earlier.concat(conv.messages);
    const sanitized = sanitizeConversationForSync(conv);
    baseline.convSignatures.set(sanitized.id, computeConversationSignature(sanitized));
    return conv;
  }));

  const savedStudyNotes: SavedStudyNote[] = noteDocs.map((d: QueryDocumentSnapshot) => {
    const data = d.data();
    const note: SavedStudyNote = {
      id: String(data.id ?? d.id),
      title: String(data.title ?? 'Study Note'),
      content: String(data.content ?? ''),
      modelLabel: typeof data.modelLabel === 'string' ? data.modelLabel : undefined,
      messageId: typeof data.messageId === 'string' ? data.messageId : undefined,
      createdAt: Number(data.clientCreatedAt ?? Date.now()),
    };
    const sanitized = sanitizeStudyNoteForSync(note);
    baseline.noteSignatures.set(sanitized.id, computeStudyNoteSignature(sanitized));
    return note;
  });

  if (stateData) {
    baseline.stateSignature = computeStateSignature({
      settings: sanitizeSettingsForSync({
        ...DEFAULT_SETTINGS,
        ...((stateData.settings as Partial<AppSettings>) ?? {}),
      }),
      agents: stripUndefined(
        (Array.isArray(stateData.agents) ? (stateData.agents as AgentProfile[]) : []).slice(0, 50)
      ),
      servers: sanitizeServersForSync(
        Array.isArray(stateData.servers) ? (stateData.servers as McpServerConfig[]) : []
      ),
      dynamicModels: stripUndefined(
        (Array.isArray(stateData.dynamicModels)
          ? (stateData.dynamicModels as ModelConfig[])
          : []
        ).slice(0, 100)
      ),
      dismissedDefaultServerIds: Array.isArray(stateData.dismissedDefaultServerIds)
        ? (stateData.dismissedDefaultServerIds as string[]).slice(0, 50)
        : [],
      ...(Array.isArray(stateData.savedPrompts)
        ? {
            savedPrompts: sanitizeSavedPromptsForSync(stateData.savedPrompts as SavedPrompt[]),
          }
        : {}),
      ...(Array.isArray(stateData.projects)
        ? {
            projects: sanitizeProjectsForSync(stateData.projects as ProjectProfile[]),
          }
        : {}),
    });
  } else {
    baseline.stateSignature = null;
  }
  hydratedUids.add(uid);

  if (!stateData && !removed.length && conversations.length === 0 && savedStudyNotes.length === 0) {
    return null;
  }

  const updatedAtMillis =
    stateData?.updatedAt && typeof stateData.updatedAt.toMillis === 'function'
      ? Number(stateData.updatedAt.toMillis())
      : conversations.reduce((max, c) => Math.max(max, c.updatedAt), 0);

  return {
    removed,
    settings: stateData?.settings as AppSettings | undefined,
    agents: Array.isArray(stateData?.agents) ? (stateData.agents as AgentProfile[]) : undefined,
    servers: Array.isArray(stateData?.servers) ? (stateData.servers as McpServerConfig[]) : undefined,
    dynamicModels: Array.isArray(stateData?.dynamicModels)
      ? (stateData.dynamicModels as ModelConfig[])
      : undefined,
    dismissedDefaultServerIds: Array.isArray(stateData?.dismissedDefaultServerIds)
      ? (stateData.dismissedDefaultServerIds as string[])
      : undefined,
    savedPrompts: Array.isArray(stateData?.savedPrompts)
      ? (stateData.savedPrompts as SavedPrompt[])
      : undefined,
    projects: Array.isArray(stateData?.projects)
      ? sanitizeProjectsForSync(stateData.projects as ProjectProfile[])
      : undefined,
    conversations,
    savedStudyNotes,
    updatedAt: updatedAtMillis,
  };
}

interface BatchWriteItem {
  op: 'create' | 'update';
  ref: DocumentReference;
  createData: Record<string, unknown>;
  updateData: Record<string, unknown>;
  onCommitted: () => void;
}

export async function pushRemoteWorkspace(
  user: AuthUser,
  snapshot: WorkspaceSnapshot
): Promise<number> {
  const cleanPayload = {
    settings: sanitizeSettingsForSync(snapshot.settings),
    agents: stripUndefined(snapshot.agents.slice(0, 50)),
    servers: sanitizeServersForSync(snapshot.servers),
    dynamicModels: stripUndefined(snapshot.dynamicModels.slice(0, 100)),
    dismissedDefaultServerIds: snapshot.dismissedDefaultServerIds
      .filter((id): id is string => typeof id === 'string')
      .map((id) => id.slice(0, 128))
      .slice(0, 50),
    savedPrompts: sanitizeSavedPromptsForSync(snapshot.savedPrompts ?? []),
    projects: sanitizeProjectsForSync(snapshot.projects ?? []),
    conversations: snapshot.conversations.map(sanitizeConversationForSync),
    savedStudyNotes: snapshot.savedStudyNotes.slice(0, 80).map(sanitizeStudyNoteForSync),
  };

  if (user.provider === 'app') {
    const revision = workspaceRevisions.get(user.id);
    if (revision === undefined) throw new Error('Load the remote workspace before saving changes.');
    const res = await workspaceRequest(user.id, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-MCPHub-UI': '1',
        'If-Match': `"${revision}"`,
      },
      body: JSON.stringify({ ...cleanPayload, removed: snapshot.removed }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error ?? `Workspace save failed (${res.status})`);
    }
    const body = (await res.json()) as { updatedAt?: number };
    if (!body.updatedAt) throw new Error('Missing workspace revision');
    workspaceRevisions.set(user.id, body.updatedAt);
    return body.updatedAt;
  }

  // Only changed chats need transactional conflict checks.
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== user.id || !fbUser.emailVerified) {
    throw new Error('Sign in with a verified Google account to sync.');
  }
  const uid = fbUser.uid;
  if (!hydratedUids.has(uid)) {
    // Populate remote baseline before deciding create vs update so existing docs are never overwritten with set()+createdAt.
    await fetchRemoteWorkspace(user);
  }
  const baseline = getOrCreateBaseline(uid);
  const plan = computeDirtySyncPlan(cleanPayload, baseline);
  const writeItems: BatchWriteItem[] = [];

  if (plan.stateOp) {
    const stateRef = doc(db, 'users', uid, 'workspace', 'state');
    const sharedStateFields = {
      settings: cleanPayload.settings,
      agents: cleanPayload.agents,
      servers: cleanPayload.servers,
      dynamicModels: cleanPayload.dynamicModels,
      dismissedDefaultServerIds: cleanPayload.dismissedDefaultServerIds,
      savedPrompts: cleanPayload.savedPrompts,
      projects: cleanPayload.projects,
      updatedAt: serverTimestamp(),
    };
    writeItems.push({
      op: plan.stateOp,
      ref: stateRef,
      createData: { ownerId: uid, ...sharedStateFields, createdAt: serverTimestamp() },
      updateData: sharedStateFields,
      onCommitted: () => {
        baseline.stateExists = true;
        baseline.stateSignature = plan.stateSignature;
      },
    });
  }

  for (const item of plan.dirtyConversations) {
    const conv = item.conv;
    const convRef = doc(db, 'users', uid, 'conversations', conv.id);
    const clientUpdatedAt =
      Number.isFinite(conv.updatedAt) && conv.updatedAt > 0 ? conv.updatedAt : Date.now();
    const clientCreatedAt =
      Number.isFinite(conv.createdAt) && conv.createdAt > 0 ? conv.createdAt : clientUpdatedAt;
    const pages = messagePages(conv.messages);
    const latest = pages.pop()!;
    const mutableFields: Record<string, unknown> = {
      title: conv.title,
      agentId: conv.agentId,
      modelId: conv.modelId,
      effort: conv.effort,
      chatMode: conv.chatMode,
      knowledgeSource: conv.knowledgeSource,
      studyInstructions: conv.studyInstructions,
      projectId: conv.projectId ? conv.projectId : null,
      forkedFrom: conv.forkedFrom ?? null,
      codingSession: conv.codingSession ?? null,
      messages: latest,
      clientUpdatedAt,
      updatedAt: serverTimestamp(),
    };
    const expectedRevision = remoteConversationVersions.get(convRef.path);
    await runTransaction(db, async tx => {
      const current = await tx.get(convRef);
      const old = current.data();
      if (current.exists() !== (item.op === 'update') ||
          (old && !old.updatedAt?.isEqual(expectedRevision))) {
        throw new Error('Chat changed on another device. Sync again to merge changes.');
      }
      const oldCount = old?.historyPages ?? 0;
      if (!Number.isInteger(oldCount) || oldCount < 0 || oldCount >= 400) throw new Error('Invalid chat page count');
      if (pages.length || oldCount) mutableFields.historyPages = pages.length;
      pages.forEach((messages, i) => tx.set(doc(convRef, 'pages', String(i)), { messages, updatedAt: serverTimestamp() }));
      for (let i = pages.length; i < oldCount; i++) tx.delete(doc(convRef, 'pages', String(i)));
      if (old) tx.update(convRef, mutableFields);
      else tx.set(convRef, { ownerId: uid, id: conv.id, ...mutableFields, clientCreatedAt, createdAt: serverTimestamp() });
    });
    const committed = await getDoc(convRef);
    remoteConversationVersions.set(convRef.path, committed.data()?.updatedAt);
    baseline.convSignatures.set(conv.id, item.signature);
  }

  for (const item of plan.dirtyNotes) {
    const note = item.note;
    const noteRef = doc(db, 'users', uid, 'studyNotes', note.id);
    const noteCreatedAt =
      Number.isFinite(note.createdAt) && note.createdAt > 0 ? note.createdAt : Date.now();
    const mutableFields: Record<string, unknown> = {
      title: note.title,
      content: note.content,
      updatedAt: serverTimestamp(),
    };
    if (note.modelLabel) mutableFields.modelLabel = note.modelLabel.slice(0, 120);
    if (note.messageId) mutableFields.messageId = note.messageId.slice(0, 128);
    writeItems.push({
      op: item.op,
      ref: noteRef,
      createData: {
        ownerId: uid,
        id: note.id,
        ...mutableFields,
        clientCreatedAt: noteCreatedAt,
        createdAt: serverTimestamp(),
      },
      updateData: mutableFields,
      onCommitted: () => {
        baseline.noteSignatures.set(note.id, item.signature);
      },
    });
  }

  const dedupedItems = Array.from(
    new Map(writeItems.map((item) => [item.ref.path, item])).values()
  );

  const chunks = chunkArray(dedupedItems, FIRESTORE_BATCH_LIMIT);
  for (const chunk of chunks) {
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (item.op === 'create') {
        batch.set(item.ref, item.createData);
      } else {
        batch.update(item.ref, item.updateData);
      }
    }
    try {
      await batch.commit();
      for (const item of chunk) {
        item.onCommitted();
      }
    } catch (err) {
      // A failed write is never evidence that the old document can be discarded.
      hydratedUids.delete(uid);
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/workspace_batch`);
    }
  }

  return Date.now();
}

export async function deleteRemoteConversation(user: AuthUser, convId: string): Promise<void> {
  if (user.provider !== 'google') return;
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== user.id) throw new Error('Sign in again to finish deleting chats.');
  const safeId = sanitizeDocId(convId, 'conv');
  const ref = doc(db, 'users', user.id, 'conversations', safeId);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    tx.set(doc(db, 'users', user.id, 'deletions', 'conversation_' + safeId), {
      ownerId: user.id, deletedAt: serverTimestamp(),
    });
    if (!snapshot.exists()) return;
    const count = snapshot.data().historyPages ?? 0;
    if (!Number.isInteger(count) || count < 0 || count >= 400) throw new Error('Invalid chat page count');
    for (let i = 0; i < count; i++) tx.delete(doc(ref, 'pages', String(i)));
    tx.delete(ref);
  });
  remoteConversationVersions.delete(ref.path);
  remoteBaselines.get(user.id)?.convSignatures.delete(safeId);
}

export async function deleteRemoteStudyNote(user: AuthUser, noteId: string): Promise<void> {
  if (user.provider !== 'google') return;
  if (auth.currentUser?.uid !== user.id) throw new Error('Sign in again to finish deleting notes.');
  const safeId = sanitizeDocId(noteId, 'snote');
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', user.id, 'deletions', 'note_' + safeId), {
    ownerId: user.id, deletedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'users', user.id, 'studyNotes', safeId));
  await batch.commit();
  remoteBaselines.get(user.id)?.noteSignatures.delete(safeId);
}
