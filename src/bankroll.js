// Bankroll: chip balance, wager gating and settlement payouts.
// Deliberately language-free — rejections are reason codes that the view model
// translates, so the logic layer never carries player-facing Portuguese.

export const STARTING_CHIPS = 1000;
export const MIN_BET = 5;
export const MAX_BET = 500;

export const BET_REJECTION = {
  BELOW_MINIMUM: 'below-minimum',
  ABOVE_MAXIMUM: 'above-maximum',
  INSUFFICIENT_CHIPS: 'insufficient-chips',
};

// Credit returned to the player, stake included. A caller adds the result
// straight to the balance without re-adding the stake.
const PAYOUT_MULTIPLIER = {
  blackjack: 2.5,
  win: 2,
  push: 1,
  loss: 0,
  surrender: 0.5,
  insuranceWin: 3,
};

export function createBankroll(chips = STARTING_CHIPS) {
  return { chips };
}

/** Affordability only — no table limits. Side bets such as insurance use this. */
export function canAfford(bankroll, amount) {
  return Number.isFinite(amount) && amount > 0 && amount <= bankroll.chips;
}

/** Affordability plus the table limits that govern a main wager. */
export function canBet(bankroll, amount) {
  return amount >= MIN_BET && amount <= MAX_BET && canAfford(bankroll, amount);
}

function rejectionReason(amount, tableLimits) {
  if (tableLimits && amount < MIN_BET) return BET_REJECTION.BELOW_MINIMUM;
  if (tableLimits && amount > MAX_BET) return BET_REJECTION.ABOVE_MAXIMUM;
  return BET_REJECTION.INSUFFICIENT_CHIPS;
}

/**
 * Never throws. On rejection the balance is untouched and the caller is
 * expected to hold the round where it is and surface the reason.
 */
export function placeBet(bankroll, amount, { tableLimits = true } = {}) {
  const allowed = tableLimits
    ? canBet(bankroll, amount)
    : canAfford(bankroll, amount);

  if (!allowed) {
    return { ok: false, reason: rejectionReason(amount, tableLimits) };
  }

  bankroll.chips -= amount;
  return { ok: true, amount };
}

export function isBroke(bankroll) {
  return bankroll.chips < MIN_BET;
}

/** Floors to a whole chip, so a 5-chip blackjack credits 12 rather than 12.5. */
export function payout(outcome, wager) {
  const multiplier = PAYOUT_MULTIPLIER[outcome];
  if (multiplier === undefined) {
    throw new Error(`Unknown settlement outcome: ${outcome}`);
  }
  return Math.floor(wager * multiplier);
}
