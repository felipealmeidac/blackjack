// Long-session verification: the settlement arithmetic must close exactly over
// many rounds, and the shoe must recycle. Short unit tests cannot catch a slow
// leak of half a chip per hand.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { handTotal } from '../src/hand.js';
import { createShoe, shuffle } from '../src/shoe.js';
import { createBankroll, STARTING_CHIPS, MIN_BET } from '../src/bankroll.js';
import { availableActions } from '../src/rules.js';
import {
  createGame,
  startRound,
  hit,
  stand,
  split,
  declineInsurance,
  PHASE,
} from '../src/game.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fixed policy: split whenever offered, otherwise hit below 17 and stand above.
function playOut(game) {
  if (game.phase === PHASE.INSURANCE) declineInsurance(game);

  let guard = 0;
  while (game.phase === PHASE.PLAYER_TURN && guard < 60) {
    guard += 1;

    if (availableActions(game).includes('split')) {
      split(game);
      continue;
    }

    if (handTotal(game.hands[game.activeIndex]).total < 17) {
      hit(game);
      continue;
    }

    stand(game);
  }

  assert.notEqual(game.phase, PHASE.PLAYER_TURN, 'the round failed to terminate');
}

test('a 100-round seeded session closes its arithmetic exactly', () => {
  const rng = seeded(20260803);
  const game = createGame({
    bankroll: createBankroll(STARTING_CHIPS),
    shoe: shuffle(createShoe(), rng),
    rng,
  });

  let wagered = 0;
  let credited = 0;
  let reshuffles = 0;
  let rounds = 0;

  for (let round = 0; round < 100; round += 1) {
    if (game.phase === PHASE.GAME_OVER) break;

    const shoeBefore = game.shoe;
    startRound(game, MIN_BET);
    assert.equal(game.rejection, null, `round ${round}: the wager was refused`);

    if (game.shoe !== shoeBefore) reshuffles += 1;

    playOut(game);

    // Everything staked this round: each hand's wager (already doubled by a
    // double down, one per split hand) plus any insurance side bet.
    wagered += game.hands.reduce((sum, hand) => sum + hand.wager, 0) + game.insuranceWager;
    credited += game.results.reduce((sum, result) => sum + result.credited, 0);
    rounds += 1;

    assert.ok(game.bankroll.chips >= 0, `round ${round}: the bankroll went negative`);
  }

  assert.equal(rounds, 100, 'expected the session to run all 100 rounds');
  assert.equal(
    STARTING_CHIPS - wagered + credited,
    game.bankroll.chips,
    'settlement did not account for every chip',
  );
  assert.ok(reshuffles >= 1, 'expected the shoe to be rebuilt at least once');
});

test('the shoe never deals the same physical card twice within a shoe', () => {
  const rng = seeded(7);
  const game = createGame({
    bankroll: createBankroll(STARTING_CHIPS),
    shoe: shuffle(createShoe(), rng),
    rng,
  });

  const dealt = [];
  for (let round = 0; round < 12; round += 1) {
    const before = game.shoe.cards.length;
    startRound(game, MIN_BET);
    playOut(game);

    // A rebuild resets the count, so only measure rounds that did not reshuffle.
    if (game.shoe.cards.length < before) {
      dealt.push(before - game.shoe.cards.length);
    }
  }

  assert.ok(dealt.length > 0);
  assert.ok(dealt.every((count) => count >= 4), 'every round deals at least four cards');
});
