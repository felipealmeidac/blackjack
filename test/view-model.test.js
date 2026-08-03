import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createCard } from '../src/cards.js';
import { createBankroll } from '../src/bankroll.js';
import {
  createGame,
  startRound,
  hit,
  stand,
  split,
  surrender,
  PHASE,
} from '../src/game.js';
import { toViewModel, VIEW_MODEL_KEYS, ACTION_KEYS } from '../src/view-model.js';

function stackedGame(ranks, { chips = 1000 } = {}) {
  const scripted = ranks.map((rank) => createCard(rank, '♠')).reverse();
  const filler = Array.from({ length: 120 }, () => createCard('4', '♣'));

  return createGame({
    bankroll: createBankroll(chips),
    shoe: { cards: [...filler, ...scripted], deckCount: 6 },
    rng: () => 0,
  });
}

// ------------------------------------------------------------- total labels

test('a soft 18 is labelled with both totals', () => {
  const game = stackedGame(['A', '9', '7', 'K']);
  startRound(game, 100);

  assert.equal(toViewModel(game).hands[0].totalLabel, '8 / 18');
});

test('a hard 18 is labelled with a single total', () => {
  const game = stackedGame(['K', '9', '8', '7']);
  startRound(game, 100);

  assert.equal(toViewModel(game).hands[0].totalLabel, '18');
});

// --------------------------------------------------------------- hole card

test('a hidden hole card is emitted without a rank or a suit', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  const view = toViewModel(game);
  assert.equal(view.dealer.holeHidden, true);
  assert.deepEqual(view.dealer.cards[1], { hidden: true });
  assert.equal(JSON.stringify(view.dealer).includes('"K"'), false);
});

test('the dealer total counts only the up card while the hole card is hidden', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  assert.equal(toViewModel(game).dealer.totalLabel, '9');
});

test('the whole dealer hand is revealed once the round settles', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);
  stand(game);

  const view = toViewModel(game);
  assert.equal(view.dealer.holeHidden, false);
  assert.equal(view.dealer.totalLabel, '19');
  assert.equal(view.dealer.cards.every((card) => 'rank' in card), true);
});

// ------------------------------------------------------------- hand status

test('the active hand is the only one flagged active', () => {
  const game = stackedGame(['8', '9', '8', 'K', '3', '4']);
  startRound(game, 100);
  split(game);

  const view = toViewModel(game);
  assert.equal(view.hands[0].isActive, true);
  assert.equal(view.hands[1].isActive, false);
});

test('a busted hand is labelled Estouro', () => {
  const game = stackedGame(['K', '5', '8', '2', 'K']);
  startRound(game, 100);
  hit(game);

  assert.equal(toViewModel(game).hands[0].statusLabel, 'Estouro');
});

test('a natural is labelled Blackjack', () => {
  const game = stackedGame(['A', 'K', 'K', '10']);
  startRound(game, 100);

  assert.equal(toViewModel(game).hands[0].statusLabel, 'Blackjack!');
});

test('a surrendered hand is labelled Desistiu', () => {
  const game = stackedGame(['10', '9', '6', 'K']);
  startRound(game, 100);
  surrender(game);

  assert.equal(toViewModel(game).hands[0].statusLabel, 'Desistiu');
});

// ---------------------------------------------------------------- messages

test('a settled round reports the outcome and the net chip change', () => {
  const game = stackedGame(['K', '9', '9', '8']);
  startRound(game, 100);
  stand(game);

  const view = toViewModel(game);
  assert.match(view.message, /Você venceu/);
  assert.match(view.message, /\+100/);
  assert.equal(view.messageTone, 'gain');
});

test('a lost round reports a negative net change', () => {
  const game = stackedGame(['K', '6', '9', 'K']);
  startRound(game, 100);
  stand(game);

  const view = toViewModel(game);
  assert.match(view.message, /Crupiê venceu/);
  assert.match(view.message, /-100/);
  assert.equal(view.messageTone, 'loss');
});

test('a multi-hand round names each hand in the settlement message', () => {
  const game = stackedGame(['8', '9', '8', 'K', 'A', '7']);
  startRound(game, 100);
  split(game);
  stand(game);
  stand(game);

  const view = toViewModel(game);
  assert.match(view.message, /Mão 1/);
  assert.match(view.message, /Mão 2/);
});

test('a rejected wager is explained in Portuguese, not as a reason code', () => {
  const game = stackedGame(['K', '9', '9', '8']);
  startRound(game, 4);

  const view = toViewModel(game);
  assert.equal(view.message, 'Aposta mínima é 5 fichas.');
  assert.equal(view.message.includes('below-minimum'), false);
});

test('the betting phase invites the player to act', () => {
  const game = stackedGame(['K', '9', '9', '8']);

  assert.equal(toViewModel(game).message, 'Escolha suas fichas e aposte para começar.');
});

test('a settlement message never leaks a raw outcome code', () => {
  const game = stackedGame(['K', '9', '9', '8']);
  startRound(game, 100);
  stand(game);

  const { message } = toViewModel(game);
  assert.equal(/\b(win|loss|push|blackjack|surrender|insuranceWin)\b/.test(message), false);
});

// ----------------------------------------------------------------- actions

test('actions expose one boolean per control the interface renders', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  const { actions } = toViewModel(game);
  assert.deepEqual(Object.keys(actions).sort(), [...ACTION_KEYS].sort());
  for (const key of ACTION_KEYS) {
    assert.equal(typeof actions[key], 'boolean', `${key} must be a boolean`);
  }
});

test('an illegal action is reported as unavailable rather than omitted', () => {
  const game = stackedGame(['5', '9', '6', 'K', '3']);
  startRound(game, 100);
  hit(game);

  const { actions } = toViewModel(game);
  assert.equal(actions.double, false);
  assert.equal(actions.hit, true);
});

test('a busted session offers the restart control and nothing else', () => {
  const game = stackedGame(['K', '9', '6', 'K'], { chips: 100 });
  startRound(game, 100);
  stand(game);

  const { actions } = toViewModel(game);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(actions.restart, true);
  assert.equal(actions.bet, false);
  assert.equal(actions.hit, false);
});

// ------------------------------------------------------------------- shape

test('the view model exposes exactly the documented key set', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  assert.deepEqual(Object.keys(toViewModel(game)).sort(), [...VIEW_MODEL_KEYS].sort());
});

test('the view model carries no reference back to the game objects', () => {
  const game = stackedGame(['10', '9', '7', 'K']);
  startRound(game, 100);

  const view = toViewModel(game);
  view.hands[0].cards.push({ rank: 'X', suit: '♠', red: false });

  assert.equal(game.hands[0].cards.length, 2);
});
