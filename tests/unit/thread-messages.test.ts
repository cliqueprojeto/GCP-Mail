import { expect, it } from 'vitest';
import type { MessageSummary } from '../../src/lib/types';
import { distinctThreadMessages, groupConversationCopies } from '../../src/views/mail/threadMessages';

function message(id: string, threadId: string, messageId: string, accountId = 'first'): MessageSummary {
  return {
    id, threadId, messageId, accountId, folder: id.split(':')[0], uid: 1, subject: 'Mesmo assunto',
    from: { email: 'mail@example.invalid' }, to: [], date: '2026-11-23T18:17:00Z',
    snippet: 'Mesmo texto', seen: true, flagged: false, answered: false,
    hasAttachments: false, category: 'principal', tags: [],
  };
}

it('coalesces inbox and sent copies in the same account even when thread IDs differ', () => {
  const inbox = message('INBOX:1', 'first root', '<message@example.invalid>');
  const archived = { ...message('All:2', 'second root', 'message@example.invalid'), seen: false };
  const sent = message('Sent:3', 'second root', 'reply@example.invalid');
  const sentCopy = { ...message('All:4', 'second root', 'reply@example.invalid'), flagged: true };
  const [group, ...others] = groupConversationCopies([inbox, archived, sent, sentCopy]);
  expect(others).toHaveLength(0);
  expect(group).toHaveLength(4);
  const visible = distinctThreadMessages(group, inbox.id);
  expect(visible.map(({ id }) => id)).toEqual([inbox.id, sent.id]);
  expect(visible[0].seen).toBe(false);
  expect(visible[1].flagged).toBe(true);
});

it('keeps different messages and different accounts separate even with matching subjects and timestamps', () => {
  const first = message('INBOX:1', 'first root', 'first@example.invalid');
  const different = message('INBOX:2', 'second root', 'second@example.invalid');
  const otherAccount = message('INBOX:3', 'first root', 'first@example.invalid', 'second');
  expect(groupConversationCopies([first, different, otherAccount])).toHaveLength(3);
  expect(distinctThreadMessages([first, different, otherAccount])).toHaveLength(3);
});
