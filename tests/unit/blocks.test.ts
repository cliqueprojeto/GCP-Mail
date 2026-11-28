import { describe, expect, it } from 'vitest';
import { applyMerge, designToText, renderEmail } from '../../src/lib/blocks/render';
import { newBlock, newRow, emptyDesign, type BlockType } from '../../src/lib/blocks/model';
import { PRESETS } from '../../src/lib/blocks/presets';

const TYPES: BlockType[] = ['heading', 'text', 'image', 'button', 'divider', 'spacer', 'social', 'logo', 'hero', 'card', 'quote', 'video', 'html', 'footer', 'event'];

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
    expect(PRESETS.length).toBeGreaterThanOrEqual(10);
    for (const p of PRESETS) {
      const d = p.design();
      expect(renderEmail(d).length, p.id).toBeGreaterThan(1000);
      expect(designToText(d).length, p.id).toBeGreaterThan(10);
    }
  });
});
