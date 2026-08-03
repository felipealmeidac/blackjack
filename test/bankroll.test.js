import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createBankroll,
  canBet,
  canAfford,
  placeBet,
  isBroke,
  payout,
  MIN_BET,
  MAX_BET,
  STARTING_CHIPS,
} from '../src/bankroll.js';

test('a session starts with 1000 chips', () => {
  assert.equal(STARTING_CHIPS, 1000);
  assert.equal(createBankroll().chips, 1000);
});

test('the table accepts the minimum and the maximum wager', () => {
  const bankroll = createBankroll();
  assert.equal(MIN_BET, 5);
  assert.equal(MAX_BET, 500);
  assert.equal(canBet(bankroll, MIN_BET), true);
  assert.equal(canBet(bankroll, MAX_BET), true);
});

test('the table rejects wagers outside 5..500', () => {
  const bankroll = createBankroll();
  assert.equal(canBet(bankroll, 4), false);
  assert.equal(canBet(bankroll, 501), false);
});

test('a wager above the balance is rejected without deducting', () => {
  const bankroll = createBankroll(50);
  assert.equal(canBet(bankroll, 100), false);

  const result = placeBet(bankroll, 100);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'insufficient-chips');
  assert.equal(bankroll.chips, 50);
});

test('a wager below the table minimum is rejected with its own reason code', () => {
  const bankroll = createBankroll(1000);

  const result = placeBet(bankroll, 4);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'below-minimum');
  assert.equal(bankroll.chips, 1000);
});

test('placeBet reports rejection instead of throwing', () => {
  const bankroll = createBankroll(1000);
  assert.doesNotThrow(() => placeBet(bankroll, 501));
  assert.equal(bankroll.chips, 1000);
});

test('a valid wager is deducted from the balance', () => {
  const bankroll = createBankroll(1000);

  const result = placeBet(bankroll, 100);
  assert.equal(result.ok, true);
  assert.equal(bankroll.chips, 900);
});

test('isBroke is true at 4 chips and false at 5', () => {
  assert.equal(isBroke(createBankroll(4)), true);
  assert.equal(isBroke(createBankroll(5)), false);
});

test('canAfford checks the balance only, ignoring table limits', () => {
  const bankroll = createBankroll(10);
  // Insurance side bets can legitimately fall below the table minimum.
  assert.equal(canAfford(bankroll, 2), true);
  assert.equal(canBet(bankroll, 2), false);
  assert.equal(canAfford(bankroll, 20), false);
});

test('a side bet skips the table limits but still needs chips', () => {
  const bankroll = createBankroll(10);

  assert.equal(placeBet(bankroll, 2, { tableLimits: false }).ok, true);
  assert.equal(bankroll.chips, 8);

  assert.equal(placeBet(bankroll, 99, { tableLimits: false }).ok, false);
  assert.equal(bankroll.chips, 8);
});

test('a 100 blackjack credits 250 — 3:2 plus the returned stake', () => {
  assert.equal(payout('blackjack', 100), 250);
});

test('a 100 win credits 200 — 1:1 plus the returned stake', () => {
  assert.equal(payout('win', 100), 200);
});

test('a 100 push credits the 100 stake back', () => {
  assert.equal(payout('push', 100), 100);
});

test('a 100 loss credits nothing', () => {
  assert.equal(payout('loss', 100), 0);
});

test('a 100 surrender credits half the stake', () => {
  assert.equal(payout('surrender', 100), 50);
});

test('a 50 insurance side wager credits 150 — 2:1 plus the returned stake', () => {
  assert.equal(payout('insuranceWin', 50), 150);
});

test('a 5 blackjack credits 12 — the half chip is floored away', () => {
  assert.equal(payout('blackjack', 5), 12);
});

test('an unknown outcome throws instead of silently crediting zero', () => {
  assert.throws(() => payout('nonsense', 100));
});
