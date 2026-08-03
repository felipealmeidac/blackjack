import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SUITS, RANKS, createCard, cardValue } from '../src/cards.js';

test('number cards score their face value', () => {
  for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10']) {
    assert.equal(cardValue(createCard(rank, '♠')), Number(rank));
  }
});

test('jack, queen and king score 10', () => {
  for (const rank of ['J', 'Q', 'K']) {
    assert.equal(cardValue(createCard(rank, '♥')), 10);
  }
});

test('an ace scores 11 as its base value', () => {
  assert.equal(cardValue(createCard('A', '♦')), 11);
});

test('the rank and suit product yields 52 distinct cards', () => {
  assert.equal(SUITS.length, 4);
  assert.equal(RANKS.length, 13);

  const ids = new Set();
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      ids.add(`${rank}${suit}`);
    }
  }
  assert.equal(ids.size, 52);
});

test('createCard keeps the rank and suit it was given', () => {
  const card = createCard('Q', '♣');
  assert.equal(card.rank, 'Q');
  assert.equal(card.suit, '♣');
});
