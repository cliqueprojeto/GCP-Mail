import { describe, expect, it } from 'vitest';
import { parseNumber } from '../../src/views/compose/chart';
import { supportsSkinTone, withSkinTone, SKIN_TONES } from '../../src/lib/iconBank';
import { youtubeId, fmtDuration } from '../../src/views/compose/mediaTools';

describe('gráficos: leitura de números', () => {
  it('aceita formatos brasileiros e internacionais', () => {
    expect(parseNumber('1.200')).toBe(1200);
    expect(parseNumber('R$ 1.234,56')).toBeCloseTo(1234.56);
    expect(parseNumber('1,234.56')).toBeCloseTo(1234.56);
    expect(parseNumber('45%')).toBe(45);
    expect(parseNumber('3,5')).toBeCloseTo(3.5);
    expect(parseNumber('-12')).toBe(-12);
    expect(parseNumber('BH')).toBeNull();
  });
});

describe('emojis: tons de pele', () => {
  it('aplica o modificador só em emojis que aceitam', () => {
    expect(supportsSkinTone('👋')).toBe(true);
    expect(supportsSkinTone('🎉')).toBe(false);
    expect(withSkinTone('👋', SKIN_TONES[3])).toBe('👋\u{1F3FD}');
    expect(withSkinTone('🎉', SKIN_TONES[3])).toBe('🎉');
    expect(withSkinTone('✌️', SKIN_TONES[1])).toBe('✌\u{1F3FB}'); // remove FE0F
    expect(withSkinTone('👍', '')).toBe('👍');
  });
});

describe('mídia', () => {
  it('reconhece links do YouTube', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=3')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://vimeo.com/123')).toBeNull();
  });
  it('formata duração', () => {
    expect(fmtDuration(65_000)).toBe('1:05');
    expect(fmtDuration(0)).toBe('0:00');
  });
});
