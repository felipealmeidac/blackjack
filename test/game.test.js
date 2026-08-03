import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createCard } from '../src/cards.js';
import { handTotal, HAND_STATUS } from '../src/hand.js';
import { createBankroll } from '../src/bankroll.js';
import { dealerBusted } from '../src/rules.js';
import {
  createGame,
  startRound,
  hit,
  stand,
  doubleDown,
  split,
  takeInsurance,
  declineInsurance,
  surrender,
  PHASE,
} from '../src/game.js';

// draw() pops from the end, so the scripted ranks are reversed onto the top of
// the shoe. Filler below keeps the shoe above the reshuffle threshold so a test
// stack is never rebuilt out from under us.
function stackedGame(ranks, { chips = 1000 } = {}) {
  const scripted = ranks.map((rank) => createCard(rank, '♠')).reverse();
  const filler = Array.from({ length: 120 }, () => createCard('4', '♣'));

  return createGame({
    bankroll: createBankroll(chips),
    shoe: { cards: [...filler, ...scripted], deckCount: 6 },
    rng: () => 0,
  });
}

const totalOf = (hand) => handTotal(hand).total;

// ------------------------------------------------- 5.1 lifecycle + hole card

test('the opening deal gives two player cards and two dealer cards with the hole card hidden', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  assert.equal(game.hands.length, 1);
  assert.equal(game.hands[0].cards.length, 2);
  assert.equal(game.dealer.cards.length, 2);
  assert.equal(game.holeCardHidden, true);
  assert.equal(game.phase, PHASE.PLAYER_TURN);
});

test('a rejected wager holds the phase at betting and deals nothing', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  const before = game.shoe.cards.length;

  startRound(game, 4);

  assert.equal(game.phase, PHASE.BETTING);
  assert.equal(game.hands.length, 0);
  assert.equal(game.rejection, 'below-minimum');
  assert.equal(game.bankroll.chips, 1000);
  assert.equal(game.shoe.cards.length, before);
});

test('dealer blackjack on a ten up card settles before the player acts', () => {
  const game = stackedGame(['9', 'Q', '8', 'A']);
  startRound(game, 100);

  assert.equal(game.phase, PHASE.SETTLED);
  assert.equal(game.results[0].outcome, 'loss');
  assert.equal(game.holeCardHidden, false);
  assert.equal(game.bankroll.chips, 900);
});

test('player blackjack against dealer blackjack settles as a push', () => {
  const game = stackedGame(['A', 'K', 'K', 'A']);
  startRound(game, 100);

  assert.equal(game.results[0].outcome, 'push');
  assert.equal(game.bankroll.chips, 1000);
});

test('a shoe below 78 cards is rebuilt to a full 312 at round start', () => {
  const game = createGame({
    bankroll: createBankroll(1000),
    shoe: { cards: Array.from({ length: 50 }, () => createCard('5', '♠')), deckCount: 6 },
    rng: () => 0,
  });

  startRound(game, 100);

  // 312 rebuilt, minus the four opening cards.
  assert.equal(game.shoe.cards.length, 308);
});

// ------------------------------------------------ 5.2 hit, stand, double down

test('hit adds one card to the active hand', () => {
  const game = stackedGame(['5', '9', '6', 'K', '3']);
  startRound(game, 100);
  hit(game);

  assert.equal(game.hands[0].cards.length, 3);
  assert.equal(totalOf(game.hands[0]), 14);
});

test('a busting hit marks the hand busted and ends the round', () => {
  const game = stackedGame(['K', '9', '8', 'K', '5']);
  startRound(game, 100);
  hit(game);

  assert.equal(game.hands[0].status, HAND_STATUS.BUSTED);
  assert.equal(game.results[0].outcome, 'loss');
});

test('stand ends the hand without drawing', () => {
  const game = stackedGame(['K', '9', '8', 'K']);
  startRound(game, 100);
  stand(game);

  assert.equal(game.hands[0].cards.length, 2);
  assert.equal(game.dealer.cards.length, 2);
  assert.equal(game.results[0].outcome, 'loss');
});

test('double down doubles the wager, draws exactly one card and ends the hand', () => {
  const game = stackedGame(['5', '9', '6', 'K', '9']);
  startRound(game, 100);
  doubleDown(game);

  assert.equal(game.hands[0].wager, 200);
  assert.equal(game.hands[0].cards.length, 3);
  assert.equal(game.hands[0].status, HAND_STATUS.STOOD);
  assert.equal(game.results[0].outcome, 'win');
  assert.equal(game.bankroll.chips, 1200);
});

test('double down on a three-card hand is rejected and mutates nothing', () => {
  const game = stackedGame(['5', '9', '6', 'K', '3']);
  startRound(game, 100);
  hit(game);

  const chips = game.bankroll.chips;
  doubleDown(game);

  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.hands[0].cards.length, 3);
  assert.equal(game.hands[0].wager, 100);
  assert.equal(game.bankroll.chips, chips);
});

test('a double the bankroll cannot cover leaves the balance untouched', () => {
  const game = stackedGame(['5', '9', '6', 'K'], { chips: 100 });
  startRound(game, 100);

  doubleDown(game);

  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.bankroll.chips, 0);
  assert.equal(game.hands[0].wager, 100);
});

// ------------------------------------------------------------------ 5.3 split

test('splitting a pair of eights yields two two-card hands with equal wagers', () => {
  const game = stackedGame(['8', '9', '8', 'K', '3', '4']);
  startRound(game, 100);
  split(game);

  assert.equal(game.hands.length, 2);
  assert.equal(game.hands[0].cards.length, 2);
  assert.equal(game.hands[1].cards.length, 2);
  assert.equal(game.hands[0].wager, 100);
  assert.equal(game.hands[1].wager, 100);
  assert.equal(game.bankroll.chips, 800);
});

test('splitting a pair of aces deals one card each and stands both hands', () => {
  const game = stackedGame(['A', '9', 'A', 'K', '5', '6']);
  startRound(game, 100);
  split(game);

  assert.equal(game.hands[0].cards.length, 2);
  assert.equal(game.hands[1].cards.length, 2);
  assert.equal(game.hands[0].status, HAND_STATUS.STOOD);
  assert.equal(game.hands[1].status, HAND_STATUS.STOOD);
  assert.equal(game.phase, PHASE.SETTLED);
});

test('re-splitting reaches four hands and a fifth split is rejected', () => {
  const game = stackedGame(['8', '9', '8', 'K', '8', '8', '8', '8', '8', '8']);
  startRound(game, 100);

  split(game);
  split(game);
  split(game);

  assert.equal(game.hands.length, 4);
  assert.equal(game.bankroll.chips, 600);

  split(game);
  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.hands.length, 4);
});

test('split hands resolve left to right', () => {
  const game = stackedGame(['8', '9', '8', 'K', '3', '4']);
  startRound(game, 100);
  split(game);

  assert.equal(game.activeIndex, 0);
  stand(game);
  assert.equal(game.activeIndex, 1);
});

test('each split hand settles independently against the dealer total', () => {
  const game = stackedGame(['8', '9', '8', 'K', 'A', '7']);
  startRound(game, 100);
  split(game);

  assert.equal(totalOf(game.hands[0]), 19);
  assert.equal(totalOf(game.hands[1]), 15);

  stand(game);
  stand(game);

  assert.equal(game.results.length, 2);
  assert.equal(game.results[0].outcome, 'push');
  assert.equal(game.results[1].outcome, 'loss');
  assert.equal(game.bankroll.chips, 900);
});

test('a two-card 21 on a split hand pays 1:1, not 3:2', () => {
  const game = stackedGame(['A', '9', 'A', '7', 'K', 'K']);
  startRound(game, 100);
  split(game);

  assert.equal(totalOf(game.hands[0]), 21);
  assert.equal(game.results[0].outcome, 'win');
  assert.equal(game.results[0].credited, 200);
});

// -------------------------------------------------------------- 5.4 insurance

test('a dealer ace pauses the round in the insurance phase', () => {
  const game = stackedGame(['10', 'A', '7', '9']);
  startRound(game, 100);

  assert.equal(game.phase, PHASE.INSURANCE);
  assert.equal(game.insuranceResolved, false);
});

test('taking insurance deducts half the wager and the side bet is kept when the dealer has no blackjack', () => {
  const game = stackedGame(['10', 'A', '7', '9']);
  startRound(game, 100);
  takeInsurance(game);

  assert.equal(game.insuranceWager, 50);
  assert.equal(game.bankroll.chips, 850);
  assert.equal(game.phase, PHASE.PLAYER_TURN);
});

test('dealer blackjack pays the insurance side wager at 2:1', () => {
  const game = stackedGame(['10', 'A', '7', 'K']);
  startRound(game, 100);
  takeInsurance(game);

  const insurance = game.results.find((r) => r.outcome === 'insuranceWin');
  assert.equal(insurance.credited, 150);
  // 1000 - 100 wager - 50 insurance + 150 insurance payout + 0 for the lost hand
  assert.equal(game.bankroll.chips, 1000);
});

test('declining insurance moves straight to the hole-card check', () => {
  const game = stackedGame(['10', 'A', '7', '9']);
  startRound(game, 100);
  declineInsurance(game);

  assert.equal(game.insuranceWager, 0);
  assert.equal(game.bankroll.chips, 900);
  assert.equal(game.phase, PHASE.PLAYER_TURN);
});

test('insurance is not offered on a dealer ten up card', () => {
  const game = stackedGame(['10', 'K', '7', '9']);
  startRound(game, 100);

  assert.notEqual(game.phase, PHASE.INSURANCE);
});

test('insurance is rejected when the bankroll cannot cover half the wager', () => {
  const game = stackedGame(['10', 'A', '7', '9'], { chips: 120 });
  startRound(game, 100);

  takeInsurance(game);

  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.phase, PHASE.INSURANCE);
  assert.equal(game.bankroll.chips, 20);
});

// -------------------------------------------------------------- 5.5 surrender

test('surrender returns half the wager and settles the round', () => {
  const game = stackedGame(['10', '9', '6', 'K']);
  startRound(game, 100);
  surrender(game);

  assert.equal(game.hands[0].status, HAND_STATUS.SURRENDERED);
  assert.equal(game.phase, PHASE.SETTLED);
  assert.equal(game.bankroll.chips, 950);
});

test('surrender does not play the dealer hand', () => {
  const game = stackedGame(['10', '5', '6', '2']);
  startRound(game, 100);
  surrender(game);

  // A dealer showing 7 would otherwise have drawn up to 17.
  assert.equal(game.dealer.cards.length, 2);
});

test('surrender is rejected once the hand has been hit', () => {
  const game = stackedGame(['10', '9', '6', 'K', '2']);
  startRound(game, 100);
  hit(game);
  surrender(game);

  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.hands[0].status, HAND_STATUS.LIVE);
});

test('surrender is rejected once the round holds split hands', () => {
  const game = stackedGame(['8', '9', '8', 'K', '3', '4']);
  startRound(game, 100);
  split(game);
  surrender(game);

  assert.equal(game.rejection, 'action-unavailable');
});

test('dealer blackjack settles the round before surrender becomes reachable', () => {
  const game = stackedGame(['10', 'K', '6', 'A']);
  startRound(game, 100);

  assert.equal(game.phase, PHASE.SETTLED);

  surrender(game);
  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.bankroll.chips, 900);
});

// --------------------------------------------------- 5.6 dealer turn + settle

test('the dealer draws up to 17 and then stands', () => {
  const game = stackedGame(['K', '5', '9', '2', '4', 'K']);
  startRound(game, 100);
  stand(game);

  assert.equal(game.dealer.cards.length, 4);
  assert.equal(totalOf(game.dealer), 21);
});

test('the dealer stands on a soft 17', () => {
  const game = stackedGame(['K', '6', '9', 'A']);
  startRound(game, 100);
  stand(game);

  assert.equal(game.dealer.cards.length, 2);
  assert.equal(totalOf(game.dealer), 17);
  assert.equal(game.results[0].outcome, 'win');
});

test('a dealer bust wins every live hand', () => {
  const game = stackedGame(['K', 'K', '9', '6', 'K']);
  startRound(game, 100);
  stand(game);

  assert.equal(dealerBusted(game.dealer), true);
  assert.equal(game.results[0].outcome, 'win');
});

test('an all-busted round skips the dealer turn entirely', () => {
  const game = stackedGame(['K', '5', '8', '2', 'K']);
  startRound(game, 100);
  hit(game);

  assert.equal(game.hands[0].status, HAND_STATUS.BUSTED);
  assert.equal(game.dealer.cards.length, 2);
  assert.equal(game.results[0].outcome, 'loss');
});

test('a higher player total wins 1:1', () => {
  const game = stackedGame(['K', '9', '9', '8']);
  startRound(game, 100);
  stand(game);

  assert.equal(game.results[0].outcome, 'win');
  assert.equal(game.results[0].credited, 200);
});

test('an equal total is a push', () => {
  const game = stackedGame(['K', '9', '9', 'K']);
  startRound(game, 100);
  stand(game);

  assert.equal(game.results[0].outcome, 'push');
  assert.equal(game.bankroll.chips, 1000);
});

test('a player blackjack against a dealer 20 pays 3:2', () => {
  const game = stackedGame(['A', 'K', 'K', '10']);
  startRound(game, 100);

  assert.equal(game.results[0].outcome, 'blackjack');
  assert.equal(game.results[0].credited, 250);
  assert.equal(game.bankroll.chips, 1150);
});

test('a bankroll below 5 chips ends the session', () => {
  const game = stackedGame(['K', '9', '6', 'K'], { chips: 100 });
  startRound(game, 100);
  stand(game);

  assert.equal(game.bankroll.chips, 0);
  assert.equal(game.phase, PHASE.GAME_OVER);
});

test('no action is available once the round has settled', () => {
  const game = stackedGame(['K', '9', '9', '8']);
  startRound(game, 100);
  stand(game);

  hit(game);
  assert.equal(game.rejection, 'action-unavailable');
  assert.equal(game.hands[0].cards.length, 2);
});
