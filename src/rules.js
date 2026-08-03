// Rules engine: which actions are legal right now, and the dealer's fixed
// policy. Reads state, never mutates it.

import { cardValue } from './cards.js';
import { HAND_STATUS, handTotal, isBust } from './hand.js';
import { canBet, canAfford } from './bankroll.js';

export const MAX_HANDS = 4;

// S17: the dealer stands on every 17, soft ones included.
export const DEALER_STANDS_AT = 17;

/** Half the wager, floored — insurance never costs a fraction of a chip. */
export function insuranceCost(hand) {
  return Math.floor(hand.wager / 2);
}

function upCard(dealer) {
  return dealer?.cards?.[0];
}

/**
 * Returns a fresh array of the actions the player may take on the active hand.
 * An empty array means the hand is not actionable at all.
 */
export function availableActions(state) {
  const { hands, activeIndex, bankroll, dealer } = state;
  const hand = hands?.[activeIndex];

  if (!hand || hand.status !== HAND_STATUS.LIVE) return [];

  // An undecided insurance offer blocks the rest of the turn: the player
  // either takes it or declines it before anything else becomes legal.
  if (upCard(dealer)?.rank === 'A' && !state.insuranceResolved) {
    const offer = ['declineInsurance'];
    if (canAfford(bankroll, insuranceCost(hand))) offer.unshift('insurance');
    return offer;
  }

  const actions = ['hit', 'stand'];
  const twoCards = hand.cards.length === 2;

  // Double is allowed on split hands too — this table plays DAS.
  if (twoCards && canBet(bankroll, hand.wager)) {
    actions.push('double');
  }

  if (
    twoCards &&
    hands.length < MAX_HANDS &&
    cardValue(hand.cards[0]) === cardValue(hand.cards[1]) &&
    canBet(bankroll, hand.wager)
  ) {
    actions.push('split');
  }

  // Late surrender: only after the hole-card check, and never on a split round.
  if (state.holeCardChecked && twoCards && hands.length === 1) {
    actions.push('surrender');
  }

  return actions;
}

export function dealerShouldHit(hand) {
  return handTotal(hand).total < DEALER_STANDS_AT;
}

export function dealerBusted(hand) {
  return isBust(hand);
}
