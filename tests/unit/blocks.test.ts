import { describe, expect, it } from 'vitest';
import { applyMerge, designToText, renderEmail, surveyLink, youtubeId } from '../../src/lib/blocks/render';
import { newBlock, newRow, emptyDesign, normalizeDesign, LAYOUT_SPECS, ratiosFromSpec, type BlockType } from '../../src/lib/blocks/model';
import { PRESETS } from '../../src/lib/blocks/presets';

const TYPES: BlockType[] = ['heading', 'text', 'image', 'button', 'divider', 'spacer', 'social', 'logo', 'hero', 'card', 'quote', 'video', 'html', 'footer', 'event', 'menu', 'shape', 'table', 'products', 'plans', 'survey', 'icons'];

describe('renderizador de e-mail', () => {
  it('renderiza todos os tipos de bloco em tabela com estilos inline', () => {
    const d = emptyDesign();
    d.settings.preheader = 'Prévia da caixa de entrada';
    for (const t of TYPES) d.rows.push(newRow(1, [[newBlock(t)]]));
    const html = renderEmail(d);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('role="presentation"');
    expect(html).toContain('Prévia da caixa de entrada');
    expect(html).toContain('max-width:600px');
    expect(html).toContain('<!--[if mso]>');
    expect(html).not.toContain('data-block');
    expect(html).not.toMatch(/<td style="[^"]*"\s+style=/); // sem atributos style duplicados
    expect((html.match(/<table/g) ?? []).length).toBeGreaterThan(TYPES.length);
  });

  it('empilha colunas no celular com media query', () => {
    const d = emptyDesign();
    d.rows.push(newRow(2, [[newBlock('text')], [newBlock('image')]]));
    const html = renderEmail(d);
    expect(html).toMatch(/@media only screen and \(max-width:620px\)/);
    expect(html).toContain('class="col"');
    expect(renderEmail(d, { mobile: true })).toContain('.col{display:block!important');
  });

  it('marca blocos para o canvas apenas na prévia', () => {
    const d = emptyDesign();
    const blk = newBlock('button');
    d.rows.push(newRow(1, [[blk]]));
    expect(renderEmail(d, { forPreview: true })).toContain(`data-block="${blk.id}"`);
  });

  it('aplica variáveis de personalização e escapa HTML', () => {
    const out = applyMerge('Olá {{primeiro_nome}} ({{email}}) <a href="{{unsubscribe}}">sair</a> {{empresa}}', { nome: 'Ana <b>Lima</b>', email: 'ana@x.com', unsubscribe: 'mailto:a@b.com?subject=unsubscribe', empresa: 'Vale' });
    expect(out).toBe('Olá Ana (ana@x.com) <a href="mailto:a@b.com?subject=unsubscribe">sair</a> Vale');
    expect(applyMerge('{{nome}}', { nome: '<script>' })).toBe('&lt;script&gt;');
  });

  it('rodapé sempre leva o link de descadastro', () => {
    const d = emptyDesign();
    d.rows.push(newRow(1, [[newBlock('footer')]]));
    expect(renderEmail(d)).toContain('href="{{unsubscribe}}"');
    expect(renderEmail(d, { mergeData: { unsubscribe: 'https://t.example/u/1' } })).toContain('href="https://t.example/u/1"');
  });

  it('modelos prontos geram HTML e texto', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      const d = p.design();
      expect(renderEmail(d).length, p.id).toBeGreaterThan(1000);
      expect(designToText(d).length, p.id).toBeGreaterThan(10);
    }
  });

  it('cada modelo tem nome, ícone, cor e categoria', () => {
    for (const p of PRESETS) {
      expect(p.name.length, p.id).toBeGreaterThan(2);
      expect(p.icon, p.id).toMatch(/^[a-z0-9-]+$/);
      expect(p.color, p.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.category, p.id).toBeTruthy();
    }
  });

  it('layouts de 1 a 5 colunas com proporções que somam 100', () => {
    expect(LAYOUT_SPECS.length).toBe(20);
    for (const l of LAYOUT_SPECS) {
      const r = ratiosFromSpec(l.spec);
      expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 1);
      const d = emptyDesign();
      d.rows.push(newRow(l.spec.length, undefined, r));
      d.rows[0].cells.forEach((c) => c.push(newBlock('text')));
      expect((renderEmail(d).match(/class="col"/g) ?? []).length, l.key).toBe(l.spec.length > 1 ? l.spec.length : 0);
    }
  });

  it('designs antigos continuam válidos', () => {
    const d = emptyDesign();
    d.rows.push({ id: 'x', columns: 2, ratios: [50, 50], padding: 16, cells: [[newBlock('text')], [newBlock('image')]] });
    const n = normalizeDesign({ version: 1, settings: { width: 600, background: '#fff', contentBackground: '#fff', fontFamily: 'Arial', textColor: '#333', linkColor: '#00f', preheader: '' }, rows: d.rows });
    expect(n.settings.headingColor).toBe('#333');
    expect(renderEmail(n)).toContain('class="col"');
  });

  it('tabela de orçamento com cabeçalho e total geral', () => {
    const d = emptyDesign();
    d.rows.push(newRow(1, [[newBlock('table')]]));
    const html = renderEmail(d);
    expect(html).toContain('<th');
    expect(html).toContain('Total geral');
    expect(html).toContain('colspan="3"');
  });

  it('pesquisa gera links mailto/URL com a resposta', () => {
    expect(surveyLink('mailto:eu@x.com', 'Nota?', '5')).toBe('mailto:eu@x.com?subject=Resposta%3A%20Nota%3F&body=Minha%20resposta%3A%205');
    expect(surveyLink('https://f.example/r?id=1', 'Q', 'Sim')).toBe('https://f.example/r?id=1&r=Sim');
    const d = emptyDesign();
    d.rows.push(newRow(1, [[{ ...newBlock('survey'), mode: 'nps' } as never]]));
    expect((renderEmail(d).match(/mailto:/g) ?? []).length).toBe(11);
  });

  it('miniatura do YouTube e play no vídeo', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://vimeo.com/1')).toBeNull();
  });

  it('inclui o link do Google Fonts quando uma fonte web é usada', () => {
    const d = emptyDesign();
    d.settings.fontFamily = "'Poppins', Arial, Helvetica, sans-serif";
    d.rows.push(newRow(1, [[newBlock('text')]]));
    expect(renderEmail(d)).toContain('fonts.googleapis.com/css2?family=Poppins');
    d.settings.fontFamily = 'Arial, Helvetica, sans-serif';
    expect(renderEmail(d)).not.toContain('fonts.googleapis.com');
  });

  it('ícones e planos renderizam sem recursos externos', () => {
    const d = emptyDesign();
    d.rows.push(newRow(1, [[newBlock('icons'), newBlock('plans'), newBlock('products'), newBlock('menu'), newBlock('shape')]]));
    const html = renderEmail(d);
    expect(html).toContain('🎭');
    expect(html).toContain('Para quem é');
    expect(html).toContain('&#10003;');
    expect(html).not.toMatch(/<script|<link[^>]+stylesheet(?![^>]*googleapis)/);
  });
});
