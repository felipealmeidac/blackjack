import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createCard } from '../src/cards.js';
import { createHand, addCard, HAND_STATUS } from '../src/hand.js';
import { createBankroll } from '../src/bankroll.js';
import {
  availableActions,
  dealerShouldHit,
  dealerBusted,
  insuranceCost,
  MAX_HANDS,
} from '../src/rules.js';

function buildHand(ranks, { wager = 100, fromSplit = false, status } = {}) {
  const hand = createHand({ wager, fromSplit });
  for (const rank of ranks) addCard(hand, createCard(rank, '♠'));
  if (status) hand.status = status;
  return hand;
}

function buildState({
  hands = [buildHand(['10', '6'])],
  activeIndex = 0,
  chips = 1000,
  dealerRanks = ['9', 'K'],
  insuranceResolved = true,
  holeCardChecked = true,
} = {}) {
  return {
    hands,
    activeIndex,
    bankroll: createBankroll(chips),
    dealer: buildHand(dealerRanks, { wager: 0 }),
    insuranceResolved,
    holeCardChecked,
  };
}

// ---------------------------------------------------------------- double down

test('double is offered on a fresh two-card hand', () => {
  assert.ok(availableActions(buildState()).includes('double'));
});

test('double is withheld once the hand holds three cards', () => {
  const state = buildState({ hands: [buildHand(['5', '4', '3'])] });
  assert.equal(availableActions(state).includes('double'), false);
});

test('double is offered on a hand created by a split (DAS)', () => {
  const state = buildState({
    hands: [buildHand(['8', '3'], { fromSplit: true }), buildHand(['8', '9'], { fromSplit: true })],
  });
  assert.ok(availableActions(state).includes('double'));
});

test('double is withheld when the bankroll cannot cover the second wager', () => {
  const state = buildState({ chips: 50 });
  assert.equal(availableActions(state).includes('double'), false);
});

// --------------------------------------------------------------------- split

test('split is offered on a pair of eights', () => {
  const state = buildState({ hands: [buildHand(['8', '8'])] });
  assert.ok(availableActions(state).includes('split'));
});

test('split is offered on K+Q — equal blackjack value, unequal rank', () => {
  const state = buildState({ hands: [buildHand(['K', 'Q'])] });
  assert.ok(availableActions(state).includes('split'));
});

test('split is withheld on a mismatched pair', () => {
  const state = buildState({ hands: [buildHand(['9', '8'])] });
  assert.equal(availableActions(state).includes('split'), false);
});

test('split is withheld once the round already holds four hands', () => {
  const state = buildState({
    hands: [
      buildHand(['8', '8']),
      buildHand(['8', '5'], { fromSplit: true }),
      buildHand(['8', '6'], { fromSplit: true }),
      buildHand(['8', '7'], { fromSplit: true }),
    ],
  });
  assert.equal(MAX_HANDS, 4);
  assert.equal(availableActions(state).includes('split'), false);
});

// ----------------------------------------------------------------- insurance

test('insurance is offered when the dealer shows an ace', () => {
  const state = buildState({ dealerRanks: ['A', 'K'], insuranceResolved: false });
  assert.ok(availableActions(state).includes('insurance'));
});

test('insurance is not offered on a dealer ten up card', () => {
  const state = buildState({ dealerRanks: ['K', 'A'], insuranceResolved: false });
  assert.equal(availableActions(state).includes('insurance'), false);
});

test('insurance is withheld when the bankroll is under half the wager', () => {
  const state = buildState({
    dealerRanks: ['A', 'K'],
    insuranceResolved: false,
    chips: 10,
    hands: [buildHand(['10', '6'], { wager: 100 })],
  });
  assert.equal(insuranceCost(state.hands[0]), 50);
  assert.equal(availableActions(state).includes('insurance'), false);
});

test('a pending insurance decision blocks every other action but declining', () => {
  const state = buildState({ dealerRanks: ['A', 'K'], insuranceResolved: false });
  const actions = availableActions(state);

  assert.deepEqual(actions.sort(), ['declineInsurance', 'insurance']);
});

test('insurance costs half the wager, floored to a whole chip', () => {
  assert.equal(insuranceCost(buildHand(['10', '6'], { wager: 25 })), 12);
});

// ----------------------------------------------------------------- surrender

test('surrender is offered on a single two-card hand after the hole-card check', () => {
  assert.ok(availableActions(buildState()).includes('surrender'));
});

test('surrender is withheld before the hole-card check has run', () => {
  const state = buildState({ holeCardChecked: false });
  assert.equal(availableActions(state).includes('surrender'), false);
});

test('surrender is withheld once the round holds split hands', () => {
  const state = buildState({
    hands: [buildHand(['8', '3'], { fromSplit: true }), buildHand(['8', '9'], { fromSplit: true })],
  });
  assert.equal(availableActions(state).includes('surrender'), false);
});

test('surrender is withheld once the hand holds three cards', () => {
  const state = buildState({ hands: [buildHand(['5', '4', '3'])] });
  assert.equal(availableActions(state).includes('surrender'), false);
});

// -------------------------------------------------------------- hit and stand

test('hit and stand are offered on a live hand', () => {
  const actions = availableActions(buildState());
  assert.ok(actions.includes('hit'));
  assert.ok(actions.includes('stand'));
});

test('hit, stand and double are withheld on a completed split-ace hand', () => {
  const state = buildState({
    hands: [buildHand(['A', '9'], { fromSplit: true, status: HAND_STATUS.STOOD })],
  });
  const actions = availableActions(state);

  assert.deepEqual(actions, []);
});

test('availableActions returns a fresh array and never mutates the state', () => {
  const state = buildState();
  const snapshot = JSON.stringify(state);

  const first = availableActions(state);
  first.push('tampered');

  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(availableActions(state).includes('tampered'), false);
});

// ------------------------------------------------------------- dealer policy

test('the dealer hits a hard 16', () => {
  assert.equal(dealerShouldHit(buildHand(['10', '6'])), true);
});

test('the dealer stands on a hard 17', () => {
  assert.equal(dealerShouldHit(buildHand(['10', '7'])), false);
});

test('the dealer stands on a soft 17 — the S17 rule', () => {
  assert.equal(dealerShouldHit(buildHand(['A', '6'])), false);
});

test('the dealer stands on a soft 18', () => {
  assert.equal(dealerShouldHit(buildHand(['A', '7'])), false);
});

test('the dealer hits a soft 16', () => {
  assert.equal(dealerShouldHit(buildHand(['A', '5'])), true);
});

test('dealerBusted is true at 22', () => {
  assert.equal(dealerBusted(buildHand(['K', 'Q', '2'])), true);
  assert.equal(dealerBusted(buildHand(['K', 'Q'])), false);
});
