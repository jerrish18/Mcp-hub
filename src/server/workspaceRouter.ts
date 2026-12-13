import fs from 'node:fs';
import { openDatabase } from './accountDatabase.ts';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { z } from 'zod';
import type { PublicAppUser } from './authRouter';

export interface CreateWorkspaceRouterOptions {
  verifyBearerToken: (authHeader?: string) => PublicAppUser | null;
  storageDir?: string;
}

const WorkspacePayloadSchema = z.object({
  removed: z.array(z.string().min(1).max(160)).max(10000).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  agents: z.array(z.record(z.string(), z.unknown())).max(60).optional(),
  servers: z.array(z.record(z.string(), z.unknown())).max(60).optional(),
  dynamicModels: z.array(z.record(z.string(), z.unknown())).max(150).optional(),
  dismissedDefaultServerIds: z.array(z.string().max(128)).max(60).optional(),
  savedPrompts: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
  projects: z.array(z.record(z.string(), z.unknown())).max(60).optional(),
  conversations: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
  savedStudyNotes: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
});

export interface StoredWorkspaceSnapshot {
  ownerId: string;
  removed?: string[];
  settings?: Record<string, unknown>;
  agents?: Array<Record<string, unknown>>;
  servers?: Array<Record<string, unknown>>;
  dynamicModels?: Array<Record<string, unknown>>;
  dismissedDefaultServerIds?: string[];
  savedPrompts?: Array<Record<string, unknown>>;
  projects?: Array<Record<string, unknown>>;
  conversations?: Array<Record<string, unknown>>;
  savedStudyNotes?: Array<Record<string, unknown>>;
  updatedAt: number;
}

function resolveSafeUserWorkspacePath(baseDir: string, userId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(userId)) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, `${userId}.json`);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function createWorkspaceRouter(options: CreateWorkspaceRouterOptions): Router {
  const router = express.Router();
  router.use('/workspace', express.json({ limit: '4mb' }));

  const baseDir = options.storageDir ?? path.resolve(process.cwd(), '.data', 'workspaces');

  const db = openDatabase(path.join(baseDir, 'workspaces.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS snapshots(owner TEXT PRIMARY KEY, revision INTEGER, data TEXT NOT NULL)');
  const read = db.prepare('SELECT data FROM snapshots WHERE owner=?');
  const save = db.prepare(`INSERT INTO snapshots VALUES (?, ?, ?)
    ON CONFLICT(owner) DO UPDATE SET data=excluded.data, revision=excluded.revision
    WHERE snapshots.revision=?`);
  function load(owner: string, legacyFile: string): StoredWorkspaceSnapshot | null {
    const row = read.get(owner);
    if (row) return JSON.parse(String(row.data));
    if (!fs.existsSync(legacyFile)) return null;
    const legacy = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
    if (legacy.ownerId !== owner || !Number.isSafeInteger(legacy.updatedAt)) throw new Error('Invalid workspace');
    return legacy;
  }

  const requireAuthenticatedAppUser = (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const originHeader = req.get('origin');
    const hostHeader = (req.get('x-forwarded-host') ?? req.get('host') ?? '').split(',')[0].trim();
    if (originHeader && hostHeader) {
      try {
        if (new URL(originHeader).host.toLowerCase() !== hostHeader.toLowerCase()) {
          res.status(403).json({ error: 'Cross-origin workspace request rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.' });
        return;
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.get('x-mcphub-ui') !== '1') {
      res.status(403).json({ error: 'Missing required UI request header.' });
      return;
    }

    const user = options.verifyBearerToken(req.get('authorization'));
    if (!user) {
      res.status(401).json({ error: 'Authentication required to access workspace database.' });
      return;
    }
    (req as Request & { authUser?: PublicAppUser }).authUser = user;
    next();
  };

  router.get('/workspace', requireAuthenticatedAppUser, (req, res) => {
    const user = (req as Request & { authUser: PublicAppUser }).authUser;
    const targetFile = resolveSafeUserWorkspacePath(baseDir, user.id);
    if (!targetFile) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }

    try {
      res.json({ workspace: load(user.id, targetFile) });
    } catch {
      res.status(500).json({ error: 'Unable to read saved workspace.' });
    }
  });

  router.put('/workspace', requireAuthenticatedAppUser, (req, res) => {
    const user = (req as Request & { authUser: PublicAppUser }).authUser;
    const targetFile = resolveSafeUserWorkspacePath(baseDir, user.id);
    if (!targetFile) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }

    const parsed = WorkspacePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid workspace payload.',
      });
      return;
    }

    let existing: StoredWorkspaceSnapshot | null;
    try {
      existing = load(user.id, targetFile);
    } catch {
      res.status(500).json({ error: 'Unable to read existing workspace. No changes saved.' });
      return;
    }
    const revision = existing?.updatedAt ?? 0;
    if (req.get('if-match') && req.get('if-match') !== `"${revision}"`) {
      res.status(412).json({ error: 'Workspace changed on another device. Sync again to merge changes.' });
      return;
    }

    const removed = new Set([...(existing?.removed ?? []), ...(parsed.data.removed ?? [])]);
    const nextSnapshot: StoredWorkspaceSnapshot = {
      removed: [...removed],
      ownerId: user.id,
      settings: parsed.data.settings ?? existing?.settings,
      agents: parsed.data.agents ?? existing?.agents,
      servers: parsed.data.servers ?? existing?.servers,
      dynamicModels: parsed.data.dynamicModels ?? existing?.dynamicModels,
      dismissedDefaultServerIds:
        parsed.data.dismissedDefaultServerIds ?? existing?.dismissedDefaultServerIds,
      savedPrompts: parsed.data.savedPrompts ?? existing?.savedPrompts,
      projects: parsed.data.projects ?? existing?.projects,
      conversations: (parsed.data.conversations ?? existing?.conversations)?.filter(c => !removed.has('conversation_' + c.id)),
      savedStudyNotes: (parsed.data.savedStudyNotes ?? existing?.savedStudyNotes)?.filter(n => !removed.has('note_' + n.id)),
      updatedAt: Math.max(Date.now(), revision + 1),
    };

    try {
      if (!save.run(user.id, nextSnapshot.updatedAt, JSON.stringify(nextSnapshot), revision).changes) {
        res.status(412).json({ error: 'Workspace changed. Sync again to merge changes.' });
        return;
      }
      res.json({ ok: true, updatedAt: nextSnapshot.updatedAt });
    } catch {
      res.status(500).json({ error: 'Unable to persist workspace to database.' });
    }
  });

  return router;
}
