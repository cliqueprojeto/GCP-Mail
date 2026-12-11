import { describe, expect, it } from 'vitest';
import { buildIndex, emptyModel, firstWord, learn, ownText, suggest, type Phrase } from '../../src/lib/writing/model';

const now = new Date().toISOString();
const mine: Phrase[] = [
  { id: 'p1', text: 'Fico à disposição para ajustar o cronograma do projeto.', category: 'encerramentos', uses: 3, createdAt: now },
  { id: 'p2', text: 'Atenciosamente,\nAna Ribeiro', trigger: 'att', category: 'assinatura', uses: 0, createdAt: now },
];

describe('previsão de escrita', () => {
  const m = emptyModel();
  for (let i = 0; i < 4; i++) learn(m, 'Segue o orçamento revisado da cenografia. Segue o orçamento revisado com as oficinas gratuitas.');
  learn(m, 'Precisamos confirmar a contrapartida social com a Fundação.');
  learn(m, 'A contrapartida social entra no cronograma físico.');
  learn(m, 'A contrapartida aparece no relatório.');
  const idx = buildIndex(m, mine, 'pt');

  it('completa frases que o usuário escreve sempre', () => {
    const s = suggest('Olá Marina, segue o orç', m, idx);
    expect(s?.source).toBe('learned');
    expect('segue o orç' + s!.insert).toMatch(/^segue o orçamento revisado/);
  });

  it('prioriza as frases próprias', () => {
    const s = suggest('Obrigada! Fico à disp', m, idx);
    expect(s?.source).toBe('mine');
    expect(s?.phraseId).toBe('p1');
    expect(s?.insert.startsWith('osição para ajustar')).toBe(true);
  });

  it('continuar a própria frase vem antes do atalho com o mesmo começo', () => {
    const m2 = emptyModel();
    const ph: Phrase[] = [{ id: 'c', text: 'Segue o cronograma revisado', trigger: 'crono', category: 'other', uses: 0, createdAt: now }];
    const i2 = buildIndex(m2, ph, 'pt');
    expect(suggest('Bom dia! Segue o crono', m2, i2)).toMatchObject({ source: 'mine', insert: 'grama revisado' });
    expect(suggest('Bom dia! crono', m2, i2)).toMatchObject({ source: 'trigger', replace: 5 });
  });

  it('expande atalhos', () => {
    const s = suggest('Até logo. att', m, idx);
    expect(s).toMatchObject({ source: 'trigger', replace: 3, insert: 'Atenciosamente,\nAna Ribeiro' });
  });

  it('completa palavras frequentes e prevê a próxima', () => {
    const w = suggest('Vamos rever esta contrap', m, idx);
    expect(['word', 'learned']).toContain(w?.source);
    expect(('contrap' + w!.insert).startsWith('contrapartida')).toBe(true);
    const n = suggest('Sobre a contrapartida ', m, idx);
    expect(n?.insert).toBe('social');
  });

  it('não sugere coisas aleatórias', () => {
    expect(suggest('xyz', m, idx)).toBeNull();
    expect(suggest('', m, idx)).toBeNull();
    expect(suggest('Ligue 123', m, idx)).toBeNull();
  });

  it('usa frases prontas do idioma quando não aprendeu nada', () => {
    const e = emptyModel();
    const s = suggest('Desde já agra', e, buildIndex(e, [], 'pt'));
    expect(s?.insert).toBe('deço');
  });

  it('respeita maiúsculas', () => {
    const s = suggest('SEGUE O ORÇ', m, idx);
    expect(s?.insert).toBe(s?.insert.toUpperCase());
  });

  it('Ctrl+→ aceita só a próxima palavra', () => {
    expect(firstWord(' revisado da cenografia')).toBe(' revisado');
  });

  it('ignora a parte citada de respostas', () => {
    expect(ownText('Oi!\nTudo certo.\n\nEm 10 de dez., Marina escreveu:\n> texto antigo')).toBe('Oi!\nTudo certo.\n');
  });

  it('fica pequeno mesmo aprendendo muito', () => {
    const big = emptyModel();
    for (let i = 0; i < 3000; i++) learn(big, `palavra${i} termo${i % 50} outra${i % 7} coisa${i}`);
    expect(Object.keys(big.words).length).toBeLessThanOrEqual(5000);
    expect(Object.keys(big.phrases).length).toBeLessThanOrEqual(2000);
    const t0 = performance.now();
    const bi = buildIndex(big, mine, 'pt');
    for (let i = 0; i < 200; i++) suggest('Segue o orçamento revis', big, bi);
    expect((performance.now() - t0) / 200).toBeLessThan(5);
  });
});
