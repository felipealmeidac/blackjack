// Interface contract: proves the view model produces every field the renderer
// reads, and that the renderer's DOM queries match the markup. These are the
// mismatches unit tests on either side alone cannot catch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createCard } from '../src/cards.js';
import { createBankroll } from '../src/bankroll.js';
import {
  createGame,
  startRound,
  hit,
  split,
  takeInsurance,
} from '../src/game.js';
import { toViewModel, VIEW_MODEL_KEYS, ACTION_KEYS } from '../src/view-model.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const uiSource = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');

const HAND_KEYS = ['cards', 'totalLabel', 'wager', 'isActive', 'statusLabel'];
const DEALER_KEYS = ['cards', 'totalLabel', 'holeHidden'];
const CARD_KEYS = ['rank', 'suit', 'red'];

function stackedGame(ranks, { chips = 1000 } = {}) {
  const scripted = ranks.map((rank) => createCard(rank, '♠')).reverse();
  const filler = Array.from({ length: 120 }, () => createCard('4', '♣'));

  return createGame({
    bankroll: createBankroll(chips),
    shoe: { cards: [...filler, ...scripted], deckCount: 6 },
    rng: () => 0,
  });
}

/** Split hands, insurance taken, one busted hand and one live hand. */
function populatedGame() {
  const game = stackedGame(['8', 'A', '8', '9', '5', 'K', 'K']);
  startRound(game, 100);
  takeInsurance(game);
  split(game);
  hit(game);
  return game;
}

test('the populated fixture really does exercise every branch', () => {
  const game = populatedGame();

  assert.equal(game.hands.length, 2);
  assert.equal(game.insuranceWager, 50);
  assert.equal(toViewModel(game).hands[0].statusLabel, 'Estouro');
});

test('the view model exposes every key the renderer consumes', () => {
  const view = toViewModel(populatedGame());

  assert.deepEqual(Object.keys(view).sort(), [...VIEW_MODEL_KEYS].sort());
  assert.deepEqual(Object.keys(view.dealer).sort(), [...DEALER_KEYS].sort());

  for (const hand of view.hands) {
    assert.deepEqual(Object.keys(hand).sort(), [...HAND_KEYS].sort());
  }
});

test('every rendered card carries a full face or is explicitly hidden', () => {
  const view = toViewModel(populatedGame());
  const cards = [...view.dealer.cards, ...view.hands.flatMap((hand) => hand.cards)];

  assert.ok(cards.length > 0);
  for (const card of cards) {
    if (card.hidden) {
      assert.deepEqual(Object.keys(card), ['hidden']);
    } else {
      assert.deepEqual(Object.keys(card).sort(), [...CARD_KEYS].sort());
    }
  }
});

test('a populated multi-hand state produces one view entry per hand', () => {
  const game = populatedGame();
  const view = toViewModel(game);

  assert.equal(view.hands.length, game.hands.length);
  assert.equal(view.hands.length, 2);
});

test('every action key has a matching control in the markup, and none is orphaned', () => {
  const declared = [...html.matchAll(/data-action="([^"]+)"/g)].map((match) => match[1]);

  assert.deepEqual(declared.sort(), [...ACTION_KEYS].sort());
});

test('every element the renderer queries exists in the markup', () => {
  const queried = new Set(
    [...uiSource.matchAll(/querySelector\('#([\w-]+)'\)/g)].map((match) => match[1]),
  );

  assert.ok(queried.size > 0, 'expected ui.js to query the document by id');
  for (const id of queried) {
    assert.ok(html.includes(`id="${id}"`), `ui.js queries #${id} but index.html has no such element`);
  }
});

test('the renderer never reaches past the view model into the game', () => {
  assert.equal(/from '\.\/game\.js'/.test(uiSource), false, 'ui.js must not import game.js');
});

test('the markup loads the composition root as a module', () => {
  assert.match(html, /<script type="module" src="src\/main\.js"><\/script>/);
});
