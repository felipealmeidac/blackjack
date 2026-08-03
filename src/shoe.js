// Six-deck shoe: construction, Fisher-Yates shuffle, dealing and the
// reshuffle threshold that models casino penetration.

import { RANKS, SUITS, createCard } from './cards.js';

export const DECK_COUNT = 6;
export const CARDS_PER_DECK = 52;

// 75% penetration of a 312-card shoe: rebuild once fewer than 78 cards remain.
export const RESHUFFLE_THRESHOLD = 78;

export class EmptyShoeError extends Error {
  constructor() {
    super('The shoe is empty — rebuild it before dealing.');
    this.name = 'EmptyShoeError';
  }
}

export function createShoe(deckCount = DECK_COUNT) {
  const cards = [];
  for (let deck = 0; deck < deckCount; deck += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push(createCard(rank, suit));
      }
    }
  }
  return { cards, deckCount };
}

/**
 * Fisher-Yates over an injected generator so tests can seed the order.
 * Shuffles in place and returns the same shoe for convenient chaining.
 */
export function shuffle(shoe, rng = Math.random) {
  const { cards } = shoe;
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return shoe;
}

/**
 * Removes and returns the next card. Throws rather than returning undefined:
 * callers rebuild between rounds via needsReshuffle, never mid-deal, so an
 * empty shoe here is a bug worth surfacing loudly.
 */
export function draw(shoe) {
  if (shoe.cards.length === 0) throw new EmptyShoeError();
  return shoe.cards.pop();
}

export function needsReshuffle(shoe) {
  return shoe.cards.length < RESHUFFLE_THRESHOLD;
}
