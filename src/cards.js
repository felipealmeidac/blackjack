// Card model: ranks, suits and blackjack card values.
// Deliberately free of shuffling and dealing concerns — see shoe.js for those.

export const SUITS = ['♠', '♥', '♦', '♣'];

export const RANKS = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

const TEN_VALUED = new Set(['10', 'J', 'Q', 'K']);

export function createCard(rank, suit) {
  return { rank, suit };
}

/**
 * Base blackjack value of a card. An ace reports 11; demoting it to 1 is the
 * hand layer's job, since it depends on the rest of the hand.
 */
export function cardValue(card) {
  if (card.rank === 'A') return 11;
  if (TEN_VALUED.has(card.rank)) return 10;
  return Number(card.rank);
}
