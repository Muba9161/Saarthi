import { describe, expect, it } from 'vitest';
import { LANGUAGE_CATALOGUE } from '@saarthi/shared';
import { greetingLetters } from './greeting-letters';

describe('greeting letters', () => {
  it('keeps vowel signs and joined consonants with their letter', () => {
    expect(greetingLetters('नमस्ते', 'hi-IN')).toEqual([['न', 'म', 'स्ते']]);
    expect(greetingLetters('வணக்கம்', 'ta-IN')).toEqual([['வ', 'ண', 'க்க', 'ம்']]);
  });

  it('leaves a word in a joined-up script whole', () => {
    expect(greetingLetters('خوش آمدید', 'ur-IN')).toEqual([['خوش'], ['آمدید']]);
  });

  it('loses nothing from any greeting', () => {
    for (const { code, greeting } of LANGUAGE_CATALOGUE) {
      const words = greetingLetters(greeting, code).map((word) => word.join(''));
      expect(words.join(' ')).toBe(greeting);
    }
  });
});
