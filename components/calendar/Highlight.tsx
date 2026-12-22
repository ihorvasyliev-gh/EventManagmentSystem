import React from 'react';
import { findWords, searchWords } from '../../utils/searchText';

interface HighlightProps {
  text: string;
  /** The words searched for; nothing is marked without them */
  query?: string;
  /**
   * For text shown on one line: when the match is further in than the line shows, the text starts
   * a few words before it instead, so the reason an event was found is on screen
   */
  snippet?: boolean;
}

/** How far in a match can be and still show on a one-line description */
const SNIPPET_AFTER = 40;
const SNIPPET_LEAD = 24;

/** Text with the searched words marked in it (found the way the search finds them) */
const Highlight: React.FC<HighlightProps> = ({ text, query, snippet = false }) => {
  const words = searchWords(query);
  // A lone letter among longer words ("a", "&") would be marked all over
  const marked = words.some((w) => w.length > 1) ? words.filter((w) => w.length > 1) : words;
  const first = findWords(text, marked)[0]?.[0];
  if (first === undefined) return <>{text}</>;
  let shown = text;
  if (snippet && first > SNIPPET_AFTER) {
    // From the start of a word, a little before the match
    const from = text.lastIndexOf(' ', first - SNIPPET_LEAD);
    if (from > 0) shown = `…${text.slice(from + 1)}`;
  }

  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [from, to] of findWords(shown, marked)) {
    if (from > at) parts.push(shown.slice(at, from));
    at = to;
    parts.push(
      <mark key={from} className="rounded-sm bg-amber-200 text-slate-900 dark:bg-amber-300 dark:text-slate-900 [box-decoration-break:clone] px-0.5 -mx-0.5">
        {shown.slice(from, to)}
      </mark>
    );
  }
  if (at < shown.length) parts.push(shown.slice(at));
  return <>{parts}</>;
};

export default Highlight;
