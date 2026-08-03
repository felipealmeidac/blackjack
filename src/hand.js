// Hand evaluation: totals with ace demotion, bust detection and the
// natural-blackjack rule. No DOM, no shoe — pure value logic.

import { cardValue } from './cards.js';

export const HAND_STATUS = {
  LIVE: 'live',
  STOOD: 'stood',
  BUSTED: 'busted',
  SURRENDERED: 'surrendered',
};

export function createHand({ wager = 0, fromSplit = false } = {}) {
  return {
    cards: [],
    wager,
    fromSplit,
    status: HAND_STATUS.LIVE,
  };
}

export function addCard(hand, card) {
  hand.cards.push(card);
  return hand;
}

/**
 * Counts every ace at 11, then demotes one ace at a time while the hand is
 * over 21. Any ace still worth 11 at the end makes the hand soft.
 */
export function handTotal(hand) {
  let total = 0;
  let acesAsEleven = 0;

  for (const card of hand.cards) {
    total += cardValue(card);
    if (card.rank === 'A') acesAsEleven += 1;
  }

  while (total > 21 && acesAsEleven > 0) {
    total -= 10;
    acesAsEleven -= 1;
  }

  return { total, isSoft: acesAsEleven > 0 };
}

export function isBust(hand) {
  return handTotal(hand).total > 21;
}

/**
 * A natural only. A two-card 21 produced by splitting is NOT a blackjack —
 * it settles at 1:1 through the normal win path instead of 3:2.
 */
export function isBlackjack(hand) {
  return (
    hand.cards.length === 2 &&
    !hand.fromSplit &&
    handTotal(hand).total === 21
  );
}
