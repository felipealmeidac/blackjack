// Presentation view model: turns game state into render-ready Portuguese
// strings and flags. Pure data, no DOM — this is the only module that knows
// the player's language, and the only one the renderer is allowed to read.

import { handTotal, isBlackjack, HAND_STATUS } from './hand.js';
import { availableActions } from './rules.js';
import { PHASE } from './game.js';

export const VIEW_MODEL_KEYS = [
  'bankroll',
  'message',
  'messageTone',
  'dealer',
  'hands',
  'actions',
];

export const ACTION_KEYS = [
  'hit',
  'stand',
  'double',
  'split',
  'insurance',
  'declineInsurance',
  'surrender',
  'bet',
  'restart',
];

const RED_SUITS = new Set(['♥', '♦']);

const OUTCOME_LABEL = {
  blackjack: 'Blackjack!',
  win: 'Você venceu',
  loss: 'Crupiê venceu',
  push: 'Empate',
  surrender: 'Desistiu',
  insuranceWin: 'Seguro pago',
};

const REJECTION_LABEL = {
  'below-minimum': 'Aposta mínima é 5 fichas.',
  'above-maximum': 'Aposta máxima é 500 fichas.',
  'insufficient-chips': 'Fichas insuficientes para essa aposta.',
  'action-unavailable': 'Essa jogada não está disponível agora.',
};

const PHASE_MESSAGE = {
  [PHASE.BETTING]: 'Escolha suas fichas e aposte para começar.',
  [PHASE.INSURANCE]: 'O crupiê mostra um Ás. Aceita seguro?',
  [PHASE.PLAYER_TURN]: 'Sua vez.',
};

function cardView(card) {
  return { rank: card.rank, suit: card.suit, red: RED_SUITS.has(card.suit) };
}

function totalLabel(hand) {
  if (!hand.cards.length) return '';

  const { total, isSoft } = handTotal(hand);
  return isSoft ? `${total - 10} / ${total}` : `${total}`;
}

function statusLabelFor(hand) {
  if (hand.status === HAND_STATUS.BUSTED) return 'Estouro';
  if (hand.status === HAND_STATUS.SURRENDERED) return 'Desistiu';
  if (isBlackjack(hand)) return 'Blackjack!';
  return null;
}

function dealerView(game) {
  const holeHidden = game.holeCardHidden && game.dealer.cards.length > 1;

  const cards = game.dealer.cards.map((card, index) =>
    (holeHidden && index === 1 ? { hidden: true } : cardView(card)));

  // While the hole card is down, only the up card counts toward the total.
  const scored = holeHidden ? { cards: [game.dealer.cards[0]] } : game.dealer;

  return { cards, totalLabel: totalLabel(scored), holeHidden };
}

function netChange(game) {
  const wagered =
    game.hands.reduce((sum, hand) => sum + hand.wager, 0) + game.insuranceWager;
  const credited = game.results.reduce((sum, result) => sum + result.credited, 0);

  return credited - wagered;
}

function settlementMessage(game) {
  const multiHand = game.hands.length > 1;

  const parts = game.results.map((result) => {
    const label = OUTCOME_LABEL[result.outcome] ?? '';
    if (result.handIndex === null) return label;
    return multiHand ? `Mão ${result.handIndex + 1}: ${label}` : label;
  });

  const net = netChange(game);
  const signed = net > 0 ? `+${net}` : `${net}`;

  return `${parts.join(' · ')} · ${signed} fichas`;
}

function messageFor(game) {
  if (game.rejection) {
    return REJECTION_LABEL[game.rejection] ?? REJECTION_LABEL['action-unavailable'];
  }

  if (game.phase === PHASE.GAME_OVER) {
    return 'Suas fichas acabaram. Recomece para jogar de novo.';
  }

  if (game.phase === PHASE.SETTLED) {
    return game.results.length ? settlementMessage(game) : '';
  }

  return PHASE_MESSAGE[game.phase] ?? '';
}

function toneFor(game) {
  if (game.rejection) return null;
  if (game.phase !== PHASE.SETTLED) return null;

  const net = netChange(game);
  if (net > 0) return 'gain';
  if (net < 0) return 'loss';
  return null;
}

function actionsFor(game) {
  const legal = new Set(availableActions(game));
  const canDeal = game.phase === PHASE.BETTING || game.phase === PHASE.SETTLED;

  return {
    hit: legal.has('hit'),
    stand: legal.has('stand'),
    double: legal.has('double'),
    split: legal.has('split'),
    insurance: legal.has('insurance'),
    declineInsurance: legal.has('declineInsurance'),
    surrender: legal.has('surrender'),
    bet: canDeal,
    restart: game.phase === PHASE.GAME_OVER,
  };
}

export function toViewModel(game) {
  return {
    bankroll: game.bankroll.chips,
    message: messageFor(game),
    messageTone: toneFor(game),
    dealer: dealerView(game),
    hands: game.hands.map((hand, index) => ({
      cards: hand.cards.map(cardView),
      totalLabel: totalLabel(hand),
      wager: hand.wager,
      isActive: index === game.activeIndex && game.phase === PHASE.PLAYER_TURN,
      statusLabel: statusLabelFor(hand),
    })),
    actions: actionsFor(game),
  };
}
