/**
 * A greeting cut into the pieces the splash brings up one after another, word
 * by word so a long one can still wrap between words.
 *
 * Cut by what a reader sees as one letter, never by code point: a vowel sign
 * parted from its consonant is drawn as a stray mark on a dotted circle.
 */

/** Marks that bind a letter to the next one. Parted, the pair changes shape. */
const BINDS_NEXT = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D\u200D]$/;

/** Written joined up, so a word only looks right whole. */
const JOINED_SCRIPT = /\p{Script=Arabic}/u;

function lettersOf(word: string, locale: string): string[] {
  if (JOINED_SCRIPT.test(word) || typeof Intl.Segmenter !== 'function') return [word];

  const letters: string[] = [];
  for (const { segment } of new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(word)) {
    const previous = letters.at(-1);
    if (previous && BINDS_NEXT.test(previous)) letters[letters.length - 1] = previous + segment;
    else letters.push(segment);
  }
  return letters;
}

export function greetingLetters(greeting: string, locale: string): string[][] {
  return greeting.split(' ').map((word) => lettersOf(word, locale));
}
