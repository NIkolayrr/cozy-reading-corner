import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeReadingRoomUrl } from '../../src/routes.ts';

test('moves the old reading-room query and anchor into the router URL', () => {
  const original = new URL('https://example.com/library/index.html?book=a%26b&utm_source=example#reading-timer');
  assert.equal(normalizeReadingRoomUrl(original).href, 'https://example.com/library/?utm_source=example#/?book=a%26b#reading-timer');
});

test('keeps a canonical bookshelf link intact', () => {
  const original = new URL('https://example.com/#/bookshelf?book=123');
  assert.equal(normalizeReadingRoomUrl(original).href, original.href);
});
