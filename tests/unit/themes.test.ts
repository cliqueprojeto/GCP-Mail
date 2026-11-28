import { describe, expect, it } from 'vitest';
import { THEMES, contrastPairs, customTheme, resolveTheme } from '../../src/theme/themes';
import { contrast } from '../../src/theme/color';

describe('temas: contraste automático', () => {
  const all = [...THEMES, customTheme({ bg: '#101010', accent: '#222222' }), customTheme({ bg: '#fafafa', accent: '#ffee00' }), customTheme({ bg: '#1a1a2e', accent: '#5e3feb', text: '#2a2a40' })];
  for (const base of all) {
    it(`${base.id} (${base.name})`, () => {
      const r = resolveTheme(base);
      for (const [fg, bg, min, label] of contrastPairs(r)) {
        expect(contrast(fg, bg), `${base.id} ${label}: ${fg} sobre ${bg}`).toBeGreaterThanOrEqual(min - 0.01);
      }
    });
  }
  it('ids únicos', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });
});
