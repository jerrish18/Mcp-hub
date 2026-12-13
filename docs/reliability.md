# Storage migration and release checks

## Before upgrading

1. Stop writers and back up the entire persistent `.data` directory, including any SQLite WAL files. Keep the current signing secret. Losing the directory on redeploy loses app accounts, workspaces and control state.
2. For Google sync, publish `firestore.rules` to the **named database** configured by `firestoreDatabaseId` in `firebase-applet-config.json` before releasing the web client. The new client reads deletion records even for empty accounts. Verify the target project and database in Firebase. The emulator test never deploys rules.
3. Build with `npm ci && npm run build`. Run `NODE_ENV=production npm start` on persistent local storage with `AUTH_SESSION_SECRET` configured. Use one server instance. SQLite WAL and the remaining control files assume a shared local process environment. Avoid ephemeral or network filesystems.
4. Verify one existing account and workspace, then test a new registration, reload, edit and deletion. Check Settings for sync errors before resuming normal traffic.

The first startup imports account and unexpired revocation records from the old JSON files into `.data/app-users.json.sqlite` in one transaction. Duplicate emails or malformed files stop the import. Resolve duplicates on a backup by checking account IDs and workspace ownership before retrying. Workspace snapshots migrate into `.data/workspaces/workspaces.sqlite` on their next successful save. The legacy files stay untouched. Old binaries cannot see newer SQLite writes.

For rollback, stop the service and save the new database directory separately. Restore the original application and pre-upgrade backup together. Recover any intervening writes from the saved SQLite copy before reopening to users. Older clients cannot reconstruct paged history. Avoid rolling back Firestore rules while new clients are active.

## Data boundaries

- App accounts use a 4 MiB snapshot limit and a maximum of 200 conversations. An oversized request fails visibly. A stale revision receives HTTP 412 and the client fetches the remote state before retrying.
- Google accounts read collections in pages of 30. The latest message page stays on the conversation document. Earlier pages are written alongside it in a transaction. A single message above 600,000 serialized bytes or a conversation above the local transaction budget fails sync. Firestore document size limits still apply to metadata and attachments.
- A local queue records pending generations and deletion IDs separately per account. Failed sync retries up to five times with increasing delays and on reconnect. Keep the local site data until sync succeeds. Clearing it can discard unsynced changes.
- Chat recovery is device-local and opt-in. Expired records are pruned when the recovery list is opened or updated. Exported transcripts preserve roles, timestamps, message text and titles. They exclude attachments, tool traces, settings and provider credentials. Text can still include secrets a user pasted into a chat.
- The service worker caches the shell and main tabs on install. Optional renderers and export tools require one online use before offline reuse.

## Checks

Run from the repository root on Linux with Node, npm and Java 21.

```sh
npm ci
npm run lint
npm test
npm run test:firestore
npm run build
npm run check:bundle
npx playwright install --with-deps chromium
npm run test:e2e
npm ci --prefix mobile
npm run typecheck --prefix mobile
(cd mobile && npx expo export --platform android --max-workers 2 --output-dir dist)
(cd mobile && npx expo export --platform ios --max-workers 2 --output-dir dist-ios)
```

The Firestore test uses a checksum-pinned emulator JAR on loopback port 8491. The browser suite uses port 43861. Set `CHROMIUM_PATH` for a system Chromium executable. Expo exports validate JavaScript bundling only. Test biometric unlocking, device storage, backgrounding, notifications and OAuth redirects on real devices before distributing native builds.
