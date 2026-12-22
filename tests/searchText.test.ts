import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findWords, foldText, matchesWords, searchWords } from '../utils/searchText.ts';
import { filterEvents } from '../utils/filterEvents.ts';
import type { Event, UserRole } from '../types.ts';

const event = (over: Partial<Event>): Event => ({
  id: 'a', title: 'Coffee morning', description: '', date: new Date(2026, 10, 5, 10), location: 'Mahon Library',
  status: 'published', createdAt: new Date(2026, 0, 1), ...over
});
const found = (search: string, over: Partial<Event>) => filterEvents([event(over)], { search }, 'staff' as UserRole).length === 1;

test('words are found in any order and across title, place and contact, and all of them must be there', () => {
  assert.ok(found('mahon coffee', {}));
  assert.ok(found('  Morning   ada ', { submitterName: 'Ada Byrne' }));
  assert.ok(!found('coffee mayfield', {}));
});

test('a straight apostrophe finds a curly one, and accents don’t matter either way', () => {
  assert.ok(found("women's", { title: 'Women’s Shed' }));
  assert.ok(found('women’s', { title: "Women's Shed" }));
  assert.ok(found('cafe', { title: 'Repair Café' }));
  assert.ok(found('Seán', { title: 'Talk with Sean' }));
});

test('folding keeps the length, so what is marked is what matched', () => {
  const text = 'İstanbul Café – Women’s “Shed” ﬁne 😀';
  assert.equal(foldText(text).length, text.length);
  const line = 'Repair Café, café bar';
  assert.deepEqual(findWords(line, searchWords('cafe')).map(([a, b]) => line.slice(a, b)), ['Café', 'café']);
});

test('overlapping words are marked once, and no words match everything', () => {
  assert.deepEqual(findWords('coffee', searchWords('coff offee')), [[0, 6]]);
  assert.ok(matchesWords(['anything'], searchWords('  ')));
});
