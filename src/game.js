// Round state machine: wager, deal, hole-card check, player actions,
// dealer turn and settlement. Pure logic — no DOM, no Portuguese.

import { cardValue } from './cards.js';
import { createShoe, shuffle, draw, needsReshuffle } from './shoe.js';
import {
  createHand,
  addCard,
  handTotal,
  isBust,
  isBlackjack,
  HAND_STATUS,
} from './hand.js';
import {
  STARTING_CHIPS,
  placeBet,
  payout,
  isBroke,
} from './bankroll.js';
import {
  availableActions,
  dealerShouldHit,
  dealerBusted,
  insuranceCost,
} from './rules.js';

export const PHASE = {
  BETTING: 'betting',
  INSURANCE: 'insurance',
  PLAYER_TURN: 'playerTurn',
  SETTLED: 'settled',
  GAME_OVER: 'gameOver',
};

export const REJECTION_UNAVAILABLE = 'action-unavailable';

export function createGame({ bankroll, shoe, rng = Math.random }) {
  return {
    bankroll,
    shoe,
    rng,
    phase: PHASE.BETTING,
    hands: [],
    activeIndex: 0,
    dealer: createHand({ wager: 0 }),
    holeCardHidden: true,
    holeCardChecked: false,
    insuranceResolved: true,
    insuranceWager: 0,
    results: [],
    rejection: null,
    lastWager: 0,
  };
}

function reject(game, reason) {
  game.rejection = reason;
  return game;
}

function activeHand(game) {
  return game.hands[game.activeIndex];
}

function can(game, action) {
  return availableActions(game).includes(action);
}

// ---------------------------------------------------------------- round start

export function startRound(game, wager) {
  game.rejection = null;

  if (game.phase !== PHASE.BETTING && game.phase !== PHASE.SETTLED) {
    return reject(game, REJECTION_UNAVAILABLE);
  }

  const bet = placeBet(game.bankroll, wager);
  if (!bet.ok) return reject(game, bet.reason);

  if (needsReshuffle(game.shoe)) {
    game.shoe = shuffle(createShoe(), game.rng);
  }

  const hand = createHand({ wager });
  game.hands = [hand];
  game.activeIndex = 0;
  game.dealer = createHand({ wager: 0 });
  game.holeCardHidden = true;
  game.holeCardChecked = false;
  game.insuranceWager = 0;
  game.results = [];
  game.lastWager = wager;

  addCard(hand, draw(game.shoe));
  addCard(game.dealer, draw(game.shoe));
  addCard(hand, draw(game.shoe));
  addCard(game.dealer, draw(game.shoe));

  const up = game.dealer.cards[0];

  // Insurance is decided first, then the hole card is checked.
  if (up.rank === 'A') {
    game.insuranceResolved = false;
    game.phase = PHASE.INSURANCE;
    return game;
  }

  game.insuranceResolved = true;

  if (cardValue(up) === 10) return resolveHoleCard(game);

  return enterPlayerTurn(game);
}

/** Peek for dealer blackjack. Settles the round straight away when it is there. */
function resolveHoleCard(game) {
  game.holeCardChecked = true;

  if (!isBlackjack(game.dealer)) return enterPlayerTurn(game);

  game.holeCardHidden = false;

  if (game.insuranceWager > 0) {
    const credited = payout('insuranceWin', game.insuranceWager);
    game.bankroll.chips += credited;
    game.results.push({
      handIndex: null,
      outcome: 'insuranceWin',
      credited,
      wager: game.insuranceWager,
    });
  }

  return settle(game);
}

function enterPlayerTurn(game) {
  game.holeCardChecked = true;

  // A natural has nothing left to decide — stand it and go to the dealer.
  const hand = game.hands[0];
  if (game.hands.length === 1 && isBlackjack(hand)) {
    hand.status = HAND_STATUS.STOOD;
    return playDealer(game);
  }

  game.phase = PHASE.PLAYER_TURN;
  return game;
}

// -------------------------------------------------------------- player action

export function hit(game) {
  game.rejection = null;
  if (!can(game, 'hit')) return reject(game, REJECTION_UNAVAILABLE);

  const hand = activeHand(game);
  addCard(hand, draw(game.shoe));

  if (isBust(hand)) {
    hand.status = HAND_STATUS.BUSTED;
    return advance(game);
  }
  return game;
}

export function stand(game) {
  game.rejection = null;
  if (!can(game, 'stand')) return reject(game, REJECTION_UNAVAILABLE);

  activeHand(game).status = HAND_STATUS.STOOD;
  return advance(game);
}

export function doubleDown(game) {
  game.rejection = null;
  if (!can(game, 'double')) return reject(game, REJECTION_UNAVAILABLE);

  const hand = activeHand(game);
  const bet = placeBet(game.bankroll, hand.wager);
  if (!bet.ok) return reject(game, bet.reason);

  hand.wager *= 2;
  addCard(hand, draw(game.shoe));
  hand.status = isBust(hand) ? HAND_STATUS.BUSTED : HAND_STATUS.STOOD;

  return advance(game);
}

export function split(game) {
  game.rejection = null;
  if (!can(game, 'split')) return reject(game, REJECTION_UNAVAILABLE);

  const hand = activeHand(game);
  const bet = placeBet(game.bankroll, hand.wager);
  if (!bet.ok) return reject(game, bet.reason);

  const moved = hand.cards.pop();
  const created = createHand({ wager: hand.wager, fromSplit: true });
  addCard(created, moved);

  // The original hand is a split hand too, so a 21 on it is not a blackjack.
  hand.fromSplit = true;
  game.hands.splice(game.activeIndex + 1, 0, created);

  addCard(hand, draw(game.shoe));
  addCard(created, draw(game.shoe));

  // Split aces take one card each and are done — this also prevents re-splitting them.
  if (moved.rank === 'A') {
    hand.status = HAND_STATUS.STOOD;
    created.status = HAND_STATUS.STOOD;
    return advance(game);
  }

  return game;
}

export function surrender(game) {
  game.rejection = null;
  if (!can(game, 'surrender')) return reject(game, REJECTION_UNAVAILABLE);

  const hand = activeHand(game);
  const credited = payout('surrender', hand.wager);
  game.bankroll.chips += credited;
  hand.status = HAND_STATUS.SURRENDERED;
  game.results.push({
    handIndex: game.activeIndex,
    outcome: 'surrender',
    credited,
    wager: hand.wager,
  });

  // No further cards, and the dealer never plays.
  return settle(game);
}

// ------------------------------------------------------------------ insurance

export function takeInsurance(game) {
  game.rejection = null;
  if (!can(game, 'insurance')) return reject(game, REJECTION_UNAVAILABLE);

  const cost = insuranceCost(activeHand(game));
  const bet = placeBet(game.bankroll, cost, { tableLimits: false });
  if (!bet.ok) return reject(game, bet.reason);

  game.insuranceWager = cost;
  game.insuranceResolved = true;
  return resolveHoleCard(game);
}

export function declineInsurance(game) {
  game.rejection = null;
  if (game.phase !== PHASE.INSURANCE) return reject(game, REJECTION_UNAVAILABLE);

  game.insuranceResolved = true;
  return resolveHoleCard(game);
}

// ------------------------------------------------------- dealer + settlement

function advance(game) {
  const next = game.hands.findIndex(
    (hand, index) => index > game.activeIndex && hand.status === HAND_STATUS.LIVE,
  );

  if (next !== -1) {
    game.activeIndex = next;
    return game;
  }

  return playDealer(game);
}

export function playDealer(game) {
  const anyStanding = game.hands.some((hand) => hand.status === HAND_STATUS.STOOD);

  // Every hand busted or surrendered — the dealer does not play.
  if (anyStanding) {
    game.holeCardHidden = false;
    while (dealerShouldHit(game.dealer)) {
      addCard(game.dealer, draw(game.shoe));
    }
  }

  return settle(game);
}

function outcomeFor(hand, { dealerTotal, dealerHasBlackjack, dealerIsBust }) {
  if (hand.status === HAND_STATUS.BUSTED) return 'loss';

  const playerHasBlackjack = isBlackjack(hand);
  const total = handTotal(hand).total;

  if (playerHasBlackjack && dealerHasBlackjack) return 'push';
  if (playerHasBlackjack) return 'blackjack';
  if (dealerHasBlackjack) return 'loss';
  if (dealerIsBust) return 'win';
  if (total > dealerTotal) return 'win';
  if (total === dealerTotal) return 'push';
  return 'loss';
}

export function settle(game) {
  // The round is over, so no hand stays live and no action stays legal.
  for (const hand of game.hands) {
    if (hand.status === HAND_STATUS.LIVE) hand.status = HAND_STATUS.STOOD;
  }

  const context = {
    dealerTotal: handTotal(game.dealer).total,
    dealerHasBlackjack: isBlackjack(game.dealer),
    dealerIsBust: dealerBusted(game.dealer),
  };

  game.hands.forEach((hand, handIndex) => {
    // A surrendered hand was already credited when it folded.
    if (hand.status === HAND_STATUS.SURRENDERED) return;

    const outcome = outcomeFor(hand, context);
    const credited = payout(outcome, hand.wager);
    game.bankroll.chips += credited;
    game.results.push({ handIndex, outcome, credited, wager: hand.wager });
  });

  game.holeCardHidden = false;
  game.phase = isBroke(game.bankroll) ? PHASE.GAME_OVER : PHASE.SETTLED;
  return game;
}

/** Restarts a busted session at the opening bankroll (R3.4). */
export function restart(game) {
  game.bankroll.chips = STARTING_CHIPS;
  game.phase = PHASE.BETTING;
  game.hands = [];
  game.activeIndex = 0;
  game.dealer = createHand({ wager: 0 });
  game.results = [];
  game.rejection = null;
  game.insuranceWager = 0;
  game.insuranceResolved = true;
  game.holeCardHidden = true;
  game.holeCardChecked = false;
  return game;
}
