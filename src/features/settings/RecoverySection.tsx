import { useEffect, useState } from 'react';
import { Archive } from 'lucide-react';
import { getAccountScope } from '../../services/storage/accountSync';
import { exportChats, importChats, retentionDays, updateTrash } from '../../services/storage/chatRecovery';
import { useHubStore } from '../../store/useHubStore';
import { AccordionSection } from '../../ui/AccordionSection';

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function RecoverySection() {
  const scope = useHubStore(state => getAccountScope(state.authUser));
  const restore = useHubStore(state => state.restoreChats);
  const [trash, setTrash] = useState<Awaited<ReturnType<typeof updateTrash>>>([]);
  const [days, setDays] = useState(0);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setTrash([]);
    setNotice('');
    setDays(retentionDays(scope));
    void updateTrash(scope).then(items => { if (active) setTrash(items); })
      .catch(() => { if (active) setNotice('Recently deleted chats are unavailable.'); });
    return () => { active = false; };
  }, [scope]);

  async function perform(action: () => Promise<string>) {
    setBusy(true);
    try { setNotice(await action()); }
    catch { setNotice('Action failed. Check the file format and available storage.'); }
    finally { setBusy(false); }
  }

  const diagnostics = () => {
    const state = useHubStore.getState();
    download('mcp-hub-diagnostics.json', {
      online: navigator.onLine,
      sync: state.syncStatus,
      conversations: state.conversations.length,
      servers: state.servers.length,
      providers: Object.values(state.providerValidation).map(({ provider, status }) => ({ provider, status })),
    });
  };

  return <AccordionSection title="Chat backup and recovery" icon={<Archive className="size-4" />}
    subtitle="Export transcripts, restore chats or save diagnostics">
    <div className="space-y-3 text-sm">
      <p>Exports contain unencrypted message text and titles. Keep the file private. Attachments, tools and settings are excluded. Restoring creates new chats.</p>
      <div className="flex flex-wrap gap-2">
        <button className="workspace-secondary" onClick={() => download('mcp-hub-chats.json', exportChats(useHubStore.getState().conversations))}>Export transcripts</button>
        <button className="workspace-secondary" onClick={diagnostics}>Download diagnostics</button>
      </div>
      <label className="block">Restore transcripts
        <input type="file" accept=".json" disabled={busy} className="block max-w-full py-2"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            void perform(async () => {
              const chats = importChats(JSON.parse(await file.text()));
              if (getAccountScope(useHubStore.getState().authUser) !== scope) throw new Error();
              await restore(chats);
              return `Restored ${chats.length} chats.`;
            });
          }} />
      </label>
      <label>Keep up to 20 deleted chats on this device
        <select value={days} disabled={busy} className="ml-2 rounded-lg p-2 bg-[var(--m3-surface-container)]"
          onChange={event => {
            const next = Number(event.target.value);
            if (next < days && trash.length && !confirm('Remove chats outside the new retention period?')) return;
            void perform(async () => {
              localStorage.setItem('mcphub:trash:' + scope + ':days', String(next));
              setDays(next);
              setTrash(await updateTrash(scope));
              return 'Retention updated.';
            });
          }}>
          <option value={0}>Off</option><option value={7}>7 days</option><option value={30}>30 days</option>
        </select>
      </label>
      {trash.map(({ chat }) => <div key={chat.id} className="flex items-center justify-between gap-2">
        <span className="truncate">{chat.title}</span>
        <button disabled={busy} className="workspace-secondary" onClick={() => void perform(async () => {
          await restore([chat]);
          setTrash(await updateTrash(scope, { remove: chat.id }));
          return 'Chat restored.';
        })}>Restore</button>
      </div>)}
      {trash.length > 0 && <button disabled={busy} className="workspace-secondary" onClick={() => {
        if (confirm('Permanently remove all recently deleted chats?')) void perform(async () => {
          setTrash(await updateTrash(scope, { empty: true }));
          return 'Recently deleted chats removed.';
        });
      }}>Empty recently deleted</button>}
      <p role="status">{notice}</p>
    </div>
  </AccordionSection>;
}
