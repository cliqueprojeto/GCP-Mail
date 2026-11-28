import { describe, expect, it } from 'vitest';
import { contactsFromCsv, contactsFromVcf, contactsToCsv, contactsToVcf, NO_REPLY_RE, parseCsv } from '../../src/views/contacts/contactsIO';
import { segmentMembers } from '../../src/lib/contacts';
import type { Contact } from '../../src/lib/types';

describe('contatos: importação e exportação', () => {
  it('lê CSV do Google Contacts', () => {
    const csv = 'First Name,Middle Name,Last Name,Organization Name,Labels,E-mail 1 - Label,E-mail 1 - Value,E-mail 2 - Value,Phone 1 - Value\n'
      + 'Marina,,Costa,Fundação Arte,* myContacts ::: Patrocinadores,* Work,marina@fundacao.org,"m@x.com",+55 31 9999\n'
      + 'Sem,,Email,,,,,,\n';
    const out = contactsFromCsv(csv);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ name: 'Marina Costa', email: 'marina@fundacao.org', org: 'Fundação Arte', tags: ['patrocinadores'], phone: '+55 31 9999' });
    expect(out[0].emails).toEqual(['m@x.com']);
  });
  it('lê CSV do Outlook com ponto e vírgula e aspas', () => {
    const csv = 'Nome;Sobrenome;Endereço de email;Empresa;Categorias\n"Rafael ""Rafa""";Mendes;RAFAEL@eixo.com;Eixo;Fornecedores\n';
    const out = contactsFromCsv(csv);
    expect(out[0]).toMatchObject({ name: 'Rafael "Rafa"', email: 'rafael@eixo.com', org: 'Eixo', tags: ['fornecedores'] });
    expect(parseCsv('a,"b\nc",d')[0]).toEqual(['a', 'b\nc', 'd']);
  });
  it('lê e escreve vCard', () => {
    const vcf = 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ana Albertini\r\nN:Albertini;Ana;;;\r\nitem1.EMAIL;TYPE=home:ana@ex.com\r\nEMAIL:ana2@ex.com\r\nTEL;TYPE=cell:+55 11 1234\r\nORG:Coletivo\\, Raiz;Produção\r\nNOTE:Linha 1\\nLinha 2\r\nCATEGORIES:Família,Amigos\r\nEND:VCARD\r\n';
    const [c] = contactsFromVcf(vcf);
    expect(c).toMatchObject({ name: 'Ana Albertini', email: 'ana@ex.com', emails: ['ana2@ex.com'], phone: '+55 11 1234', org: 'Coletivo, Raiz · Produção', notes: 'Linha 1\nLinha 2', tags: ['família', 'amigos'] });
    const full: Contact = { id: '1', source: 'import', createdAt: '', ...c, emails: c.emails } as Contact;
    const [back] = contactsFromVcf(contactsToVcf([full]));
    expect(back).toMatchObject({ name: 'Ana Albertini', email: 'ana@ex.com', tags: ['família', 'amigos'] });
    const [csvBack] = contactsFromCsv(contactsToCsv([full]));
    expect(csvBack).toMatchObject({ name: 'Ana Albertini', email: 'ana@ex.com', emails: ['ana2@ex.com'], tags: ['família', 'amigos'] });
  });
  it('ignora remetentes automáticos e calcula segmentos', () => {
    expect(NO_REPLY_RE.test('naoresponda@cultura.gov.br')).toBe(true);
    expect(NO_REPLY_RE.test('marina@fundacao.org')).toBe(false);
    const cs: Contact[] = [
      { id: 'a', name: 'A', email: 'a@x.com', tags: ['vip'], source: 'manual', createdAt: '' },
      { id: 'b', name: 'B', email: 'b@y.com', tags: [], source: 'manual', createdAt: '' },
      { id: 'c', name: 'C', email: 'c@x.com', tags: ['vip'], source: 'manual', createdAt: '', unsubscribed: true },
    ];
    const ids = segmentMembers({ id: 's', name: 's', color: '', matchAll: true, rules: [{ field: 'domain', op: 'equals', value: 'x.com' }], contactIds: ['b'] }, cs).map((c) => c.id);
    expect(ids).toEqual(['a', 'b']);
  });
});
