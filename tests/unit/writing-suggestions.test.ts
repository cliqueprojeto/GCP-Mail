import { expect, it } from 'vitest';
import { writingCompletion } from '../../src/views/compose/writingSuggestions';

it('completes a unique phrase in the active language and preserves punctuation already typed', () => {
  expect(writingCompletion('Olá! Fico à', 'pt')).toBe(' disposição');
  expect(writingCompletion('Please let', 'en')).toBe(' me know');
  expect(writingCompletion('Quedo a su', 'es')).toBe(' disposición');
  expect(writingCompletion('boa ', 'pt')).toBe('');
  expect(writingCompletion('https://', 'en')).toBe('');
});
