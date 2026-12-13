import { z } from 'zod';
import type { Conversation } from '../../types';
import { historyDb } from './historyDb';

// Backups contain readable transcripts only. Never import model routes, tool
// approvals, executable plans, API credentials or account identifiers.
const transcript = z.object({
  title: z.string().max(1000),
  messages: z.array(z.object({
    content: z.string(), role: z.enum(['user', 'assistant', 'system_notice']),
    createdAt: z.number().nonnegative(),
  })),
});
const archive = z.object({
  format: z.literal('mcphub-transcripts-1'),
  chats: z.array(transcript).min(1),
});

export function exportChats(conversations: Conversation[]) {
  return archive.parse({ format: 'mcphub-transcripts-1', chats: conversations });
}

export function importChats(data: unknown) {
  return archive.parse(data).chats.map(chat => ({
    ...chat, messages: chat.messages.map(message => ({ ...message, id: crypto.randomUUID() })),
  }));
}

type DeletedChat = { chat: Conversation; deletedAt: number };
const key = (scope: string) => 'mcphub:trash:' + scope;
export function retentionDays(scope: string) {
  let days: string | null;
  try { days = globalThis.localStorage?.getItem(key(scope) + ':days'); }
  catch { return 0; }
  return days === '7' || days === '30' ? Number(days) : 0;
}

export async function updateTrash(scope: string, change?: { add?: Conversation; remove?: string; empty?: boolean }) {
  const days = retentionDays(scope);
  const existing = await historyDb.readCanvasRecord<DeletedChat[]>(key(scope)) ?? [];
  const cutoff = Date.now() - days * 86400000;
  const items = days && !change?.empty ? existing.filter(item =>
    item.deletedAt > cutoff && item.chat.id !== change?.remove) : [];
  if (days && change?.add) items.unshift({ chat: change.add, deletedAt: Date.now() });
  if (change || items.length !== existing.length) {
    if (!await historyDb.saveCanvasRecord(key(scope), items.slice(0, 20))) {
      throw new Error('Could not update recently deleted chats. Check device storage.');
    }
  }
  return items.slice(0, 20);
}
