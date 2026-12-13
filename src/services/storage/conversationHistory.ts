import type { ChatMessage, Conversation } from '../../types';

// Older clients uploaded only the tail of a chat. A newer edit or regeneration
// can intentionally replace the tail, so only recover an overlapping prefix.
export function mergeConversation(local: Conversation, remote: Conversation): Conversation {
  const [preferred, other] = remote.updatedAt > local.updatedAt ? [remote, local] : [local, remote];
  if (local.updatedAt !== remote.updatedAt) {
    const first = other.messages.findIndex(m => m.id === preferred.messages[0]?.id);
    if (first < 1) return preferred;
    const retained = new Set(preferred.messages.map(m => m.id));
    return { ...preferred, messages: [
      ...other.messages.slice(0, first).filter(m => !retained.has(m.id)), ...preferred.messages,
    ] };
  }
  const longer = preferred.messages.length >= other.messages.length ? preferred : other;
  const messages = new Map(longer.messages.map(m => [m.id, m]));
  for (const message of other.messages) messages.set(message.id, message);
  for (const message of preferred.messages) {
    const previous = messages.get(message.id);
    messages.set(message.id, previous && previous.content.length > message.content.length &&
      previous.content.startsWith(message.content) ? previous : message);
  }
  return { ...preferred, messages: [...messages.values()].sort((a, b) => a.createdAt - b.createdAt) };
}

// Keep the latest page on the parent so legacy readers can still open the chat.
export function messagePages(messages: ChatMessage[]): ChatMessage[][] {
  const pages: ChatMessage[][] = [[]];
  let bytes = 0;
  let total = 0;
  const encoder = new TextEncoder();
  for (const message of messages) {
    const size = encoder.encode(JSON.stringify(message)).length;
    if (size > 600000) throw new Error('A message is too large for cloud sync. Your local copy is unchanged.');
    if (pages.at(-1)!.length === 150 || bytes + size > 600000) {
      pages.push([]);
      bytes = 0;
    }
    pages.at(-1)!.push(message);
    bytes += size;
    total += size;
  }
  if (pages.length > 400 || total > 7000000) {
    throw new Error('Conversation exceeds the cloud transaction size. Export a backup before shortening it.');
  }
  return pages;
}
