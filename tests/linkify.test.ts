import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOnlinePlace, linkify } from '../utils/linkify.ts';

const links = (text: string) => linkify(text).filter((p) => p.href).map((p) => [p.text, p.href]);

test('web and email addresses become links, without the punctuation that ends the sentence', () => {
  assert.deepEqual(links('Book at https://ccp.ie/a?b=1&c=2, or www.eventbrite.ie/x. Ask ada@partnershipcork.ie!'), [
    ['https://ccp.ie/a?b=1&c=2', 'https://ccp.ie/a?b=1&c=2'],
    ['www.eventbrite.ie/x', 'https://www.eventbrite.ie/x'],
    ['ada@partnershipcork.ie', 'mailto:ada@partnershipcork.ie']
  ]);
  assert.deepEqual(links('(see https://en.wikipedia.org/wiki/Cork_(city))'), [
    ['https://en.wikipedia.org/wiki/Cork_(city)', 'https://en.wikipedia.org/wiki/Cork_(city)']
  ]);
});

test('the text stays as it was, and nothing else is linked', () => {
  const text = 'Tea at 10.30.\n• javascript:alert(1) • 021-4302310 • www. • x@y';
  assert.equal(linkify(text).map((p) => p.text).join(''), text);
  assert.deepEqual(links(text), []);
});

test('an online event is not looked up on a map; a venue that is also online is', () => {
  for (const place of ['Online', 'online (Zoom)', 'Zoom', 'MS Teams', 'Virtual event']) assert.ok(isOnlinePlace(place), place);
  for (const place of ['Heron House', 'Heron House and online', 'Online & Mahon Library', 'Teamsters Hall']) assert.ok(!isOnlinePlace(place), place);
});
