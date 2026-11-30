import type { MessageSummary } from '../../lib/types';

function messageKey(message: MessageSummary): string {
  const id = message.messageId?.trim().replace(/^<|>$/g, '').trim();
  return id ? JSON.stringify([message.accountId, id]) : message.id;
}

export function distinctThreadMessages(messages: MessageSummary[], preferredId?: string): MessageSummary[] {
  const distinct = new Map<string, MessageSummary>();
  for (const message of messages) {
    const key = messageKey(message);
    const previous = distinct.get(key);
    if (!previous) {
      distinct.set(key, message);
      continue;
    }
    const representative = message.id === preferredId ? message : previous;
    distinct.set(key, {
      ...representative,
      seen: previous.seen && message.seen,
      flagged: previous.flagged || message.flagged,
      hasAttachments: previous.hasAttachments || message.hasAttachments,
    });
  }
  return [...distinct.values()];
}

export function groupConversationCopies(messages: MessageSummary[]): MessageSummary[][] {
  const threadOf = (message: MessageSummary) => JSON.stringify([message.accountId, message.threadId]);
  const parents = new Map<string, string>();
  const originalThread = new Map<string, string>();
  function root(thread: string): string {
    while (parents.has(thread)) {
      const parent = parents.get(thread)!;
      const next = parents.get(parent);
      if (next) parents.set(thread, next);
      thread = parent;
    }
    return thread;
  }
  for (const message of messages) {
    const key = messageKey(message);
    const thread = threadOf(message);
    const previous = originalThread.get(key);
    if (!previous) {
      originalThread.set(key, thread);
      continue;
    }
    const first = root(previous);
    const current = root(thread);
    if (first !== current) parents.set(current, first);
  }
  const groups = new Map<string, MessageSummary[]>();
  for (const message of messages) {
    const thread = root(threadOf(message));
    const group = groups.get(thread);
    if (group) group.push(message);
    else groups.set(thread, [message]);
  }
  return [...groups.values()];
}
