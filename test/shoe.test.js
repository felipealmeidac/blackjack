import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RANKS } from '../src/cards.js';
import {
  createShoe,
  shuffle,
  draw,
  needsReshuffle,
  EmptyShoeError,
} from '../src/shoe.js';

// Deterministic generator (mulberry32) so shuffle order is reproducible in tests.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('a fresh shoe holds 312 cards', () => {
  assert.equal(createShoe().cards.length, 312);
});

test('a fresh shoe holds exactly 24 of each rank', () => {
  const shoe = createShoe();
  for (const rank of RANKS) {
    const count = shoe.cards.filter((card) => card.rank === rank).length;
    assert.equal(count, 24, `expected 24 cards of rank ${rank}`);
  }
});

test('drawing removes the card from the shoe', () => {
  const shoe = createShoe();
  const before = shoe.cards.length;
  const card = draw(shoe);

  assert.ok(card.rank);
  assert.equal(shoe.cards.length, before - 1);
});

test('needsReshuffle is false at 79 cards and true at 77', () => {
  const high = createShoe();
  high.cards.length = 79;
  assert.equal(needsReshuffle(high), false);

  const low = createShoe();
  low.cards.length = 77;
  assert.equal(needsReshuffle(low), true);
});

test('a seeded shuffle is deterministic', () => {
  const first = shuffle(createShoe(), seeded(42));
  const second = shuffle(createShoe(), seeded(42));

  const asIds = (shoe) => shoe.cards.map((c) => `${c.rank}${c.suit}`).join(',');
  assert.equal(asIds(first), asIds(second));
});

test('a shuffle reorders the shoe without losing cards', () => {
  const ordered = createShoe();
  const orderedIds = ordered.cards.map((c) => `${c.rank}${c.suit}`).join(',');

  const shuffled = shuffle(createShoe(), seeded(7));
  const shuffledIds = shuffled.cards.map((c) => `${c.rank}${c.suit}`).join(',');

  assert.notEqual(shuffledIds, orderedIds);
  assert.equal(shuffled.cards.length, 312);
});

test('drawing from an empty shoe throws EmptyShoeError', () => {
  const shoe = createShoe();
  shoe.cards.length = 0;

  assert.throws(() => draw(shoe), EmptyShoeError);
});
