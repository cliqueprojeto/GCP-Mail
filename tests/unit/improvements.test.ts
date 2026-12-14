import { describe, expect, it } from 'vitest';
import { defaultSettings, useApp } from '../../src/store/app';
import { reuseRows, sameMessageSummary } from '../../src/views/mail/MailView';
import { canPreview, previewKind } from '../../src/ui/FilePreview';
import type { MessageSummary } from '../../src/lib/types';

function makeMsg(id: string, patch: Partial<MessageSummary> = {}): MessageSummary {
  return {
    id,
    accountId: 'acc-1',
    folder: 'INBOX',
    uid: 1,
    threadId: `th-${id}`,
    subject: `Assunto ${id}`,
    from: { name: 'Remetente', email: 'rem@exemplo.com' },
    to: [{ email: 'dest@exemplo.com' }],
    cc: [],
    date: '2026-12-14T12:00:00Z',
    snippet: 'Trecho de exemplo',
    seen: false,
    flagged: false,
    answered: false,
    hasAttachments: false,
    category: 'principal',
    tags: [],
    archived: false,
    attachmentNames: [],
    ...patch,
  };
}

describe('melhorias de fluidez, seleção inicial e anexos', () => {
  it('inicia sempre com Todas as contas selecionado (caixa unificada)', () => {
    expect(defaultSettings.activeAccountId).toBeNull();
    const state = useApp.getState();
    expect(state.mailbox.scope).toBe('all');
    expect(state.mailbox.role).toBe('inbox');
  });

  it('reaproveita referências de mensagens inalteradas sem alocar JSON e roda rápido com 500 itens', () => {
    const prev = Array.from({ length: 500 }, (_, i) => makeMsg(`m-${i}`, { tags: ['t1'], attachmentNames: ['conta.pdf'] }));
    const sameCopy = prev.map((m) => ({ ...m, tags: [...m.tags], attachmentNames: [...(m.attachmentNames ?? [])] }));

    const t0 = performance.now();
    const reused = reuseRows(prev, sameCopy);
    const dt = performance.now() - t0;

    expect(reused).toBe(prev);
    expect(dt).toBeLessThan(25);

    const mutated = sameCopy.map((m, i) => (i === 10 ? { ...m, seen: true } : m));
    const next = reuseRows(prev, mutated);
    expect(next).not.toBe(prev);
    expect(next[0]).toBe(prev[0]);
    expect(next[10]).not.toBe(prev[10]);
    expect(sameMessageSummary(prev[10], next[10])).toBe(false);
  });

  it('identifica corretamente tipos de anexos para o modal com navegação', () => {
    expect(previewKind('Conta_LUZ_Nivan-253,19.pdf', 'application/pdf')).toBe('pdf');
    expect(canPreview('Conta_LUZ_Nivan-253,19.pdf', 'application/pdf')).toBe(true);
    expect(previewKind('foto.png', 'image/png')).toBe('image');
    expect(previewKind('tabela.csv', 'text/csv')).toBe('csv');
    expect(previewKind('arquivo.zip', 'application/zip')).toBe('other');
    expect(canPreview('arquivo.zip', 'application/zip')).toBe(false);
  });
});
