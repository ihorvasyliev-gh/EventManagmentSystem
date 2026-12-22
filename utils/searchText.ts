/**
 * How the search box reads text: every word typed has to be somewhere in the event, in any order,
 * whatever the capitals, accents (é = e) and quote marks (’ = ').
 */

/** One character as the search compares it; always one character, so positions in the text still hold */
const foldChar = (char: string): string => {
  if (/[‘’ʼ`´]/.test(char)) return "'";
  if (/[“”]/.test(char)) return '"';
  const plain = char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return plain.length === 1 ? plain : char;
};

/** The text as the search compares it, the same length as the original */
export const foldText = (text: string): string => {
  let folded = '';
  for (let i = 0; i < text.length; i++) folded += foldChar(text[i]);
  return folded;
};

/** The words searched for */
export const searchWords = (query: string | undefined): string[] =>
  Array.from(new Set(foldText(query ?? '').split(/\s+/).filter(Boolean)));

/** Whether every word is in at least one of the texts */
export const matchesWords = (texts: Array<string | undefined>, words: string[]): boolean => {
  const all = foldText(texts.filter(Boolean).join('\n'));
  return words.every((word) => all.includes(word));
};

/** Where the words are in the text, in order, overlapping ones joined: [from, to) */
export const findWords = (text: string, words: string[]): Array<[number, number]> => {
  const folded = foldText(text);
  const found: Array<[number, number]> = [];
  for (const word of words) {
    for (let i = folded.indexOf(word); i !== -1; i = folded.indexOf(word, i + word.length)) found.push([i, i + word.length]);
  }
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const joined: Array<[number, number]> = [];
  for (const [from, to] of found) {
    const last = joined[joined.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined;
};
