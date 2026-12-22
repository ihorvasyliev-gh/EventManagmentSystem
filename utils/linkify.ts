/** Web and email addresses in plain text (a description), so they can be shown as links */
export interface TextPart {
  text: string;
  /** Where the part links to; plain text when absent */
  href?: string;
}

const ADDRESS = /\b(?:https?:\/\/|www\.)[^\s<>"]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;

/** Punctuation that ends the sentence, not the address; a closing bracket only when it was opened outside */
const trimEnd = (address: string): string => {
  let end = address;
  for (;;) {
    const last = end[end.length - 1];
    if (/[.,;:!?'’”*]/.test(last)) end = end.slice(0, -1);
    else if (last === ')' && end.split(')').length > end.split('(').length) end = end.slice(0, -1);
    else return end;
  }
};

export const linkify = (text: string): TextPart[] => {
  const parts: TextPart[] = [];
  let at = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const address = trimEnd(match[0]);
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    const href = /^https?:/i.test(address) ? address : /^www\./i.test(address) ? `https://${address}` : `mailto:${address}`;
    parts.push({ text: address, href });
    at = match.index + address.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
};

/** Held online ("Online (Zoom)", "MS Teams"): there is no place to look up on a map */
export const isOnlinePlace = (place: string): boolean =>
  /^\s*(?:on-?line|virtual(?:ly)?|zoom|webinar|(?:ms |microsoft )?teams)(?![\w-])/i.test(place) && !/[,;/&+]|\band\b/i.test(place);
