import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createCard } from '../src/cards.js';
import {
  createHand,
  addCard,
  handTotal,
  isBust,
  isBlackjack,
} from '../src/hand.js';

// Suit is irrelevant to hand value, so every helper hand is built from spades.
function hand(ranks, options = {}) {
  const built = createHand({ wager: 10, ...options });
  for (const rank of ranks) addCard(built, createCard(rank, '♠'));
  return built;
}

test('A+7 is a soft 18', () => {
  assert.deepEqual(handTotal(hand(['A', '7'])), { total: 18, isSoft: true });
});

test('A+7+K is a hard 18 — the ace demotes to 1', () => {
  assert.deepEqual(handTotal(hand(['A', '7', 'K'])), { total: 18, isSoft: false });
});

test('A+A is a soft 12 — only one ace stays at 11', () => {
  assert.deepEqual(handTotal(hand(['A', 'A'])), { total: 12, isSoft: true });
});

test('A+A+9 is a soft 21', () => {
  assert.deepEqual(handTotal(hand(['A', 'A', '9'])), { total: 21, isSoft: true });
});

test('A+A+9+K is a hard 21 — every ace demotes', () => {
  assert.deepEqual(handTotal(hand(['A', 'A', '9', 'K'])), { total: 21, isSoft: false });
});

test('four aces total a soft 14', () => {
  assert.deepEqual(handTotal(hand(['A', 'A', 'A', 'A'])), { total: 14, isSoft: true });
});

test('10+6 is a hard 16 and never reported as soft', () => {
  assert.deepEqual(handTotal(hand(['10', '6'])), { total: 16, isSoft: false });
});

test('K+Q+2 busts at 22', () => {
  const busted = hand(['K', 'Q', '2']);
  assert.equal(handTotal(busted).total, 22);
  assert.equal(isBust(busted), true);
});

test('a hand of exactly 21 does not bust', () => {
  assert.equal(isBust(hand(['K', 'A'])), false);
});

test('A+K is a blackjack', () => {
  assert.equal(isBlackjack(hand(['A', 'K'])), true);
});

test('A+K reached through a split is not a blackjack', () => {
  assert.equal(isBlackjack(hand(['A', 'K'], { fromSplit: true })), false);
});

test('7+7+7 totals 21 but is not a blackjack', () => {
  const three = hand(['7', '7', '7']);
  assert.equal(handTotal(three).total, 21);
  assert.equal(isBlackjack(three), false);
});

test('A+9 is not a blackjack', () => {
  assert.equal(isBlackjack(hand(['A', '9'])), false);
});

test('createHand records the wager, the split origin and an empty card list', () => {
  const fresh = createHand({ wager: 25, fromSplit: true });
  assert.equal(fresh.wager, 25);
  assert.equal(fresh.fromSplit, true);
  assert.deepEqual(fresh.cards, []);
});
