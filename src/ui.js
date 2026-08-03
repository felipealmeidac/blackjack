// DOM renderer. Reads the view model and nothing else — it must never import
// game.js, so the only way data reaches the screen is through view-model.js.

import { ACTION_KEYS } from './view-model.js';

const SUIT_NAME = {
  '♠': 'espadas',
  '♥': 'copas',
  '♦': 'ouros',
  '♣': 'paus',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function cardNode(card) {
  if (card.hidden) {
    const back = el('div', 'card card--hidden');
    back.setAttribute('aria-label', 'Carta virada para baixo');
    return back;
  }

  const node = el('div', card.red ? 'card card--red' : 'card');
  node.append(el('span', 'card__rank', card.rank), el('span', 'card__suit', card.suit));
  node.setAttribute('aria-label', `${card.rank} de ${SUIT_NAME[card.suit] ?? card.suit}`);
  return node;
}

function handNode(hand, index, handCount) {
  const node = el('article', hand.isActive ? 'hand hand--active' : 'hand');

  if (handCount > 1) {
    node.append(el('span', 'seat__name', `Mão ${index + 1}`));
  }

  const cards = el('div', 'cards');
  cards.append(...hand.cards.map(cardNode));
  node.append(cards);

  const meta = el('div', 'hand__meta');
  meta.append(
    el('span', 'hand__total', hand.totalLabel),
    el('span', 'hand__wager', `${hand.wager} fichas`),
  );
  node.append(meta);

  if (hand.statusLabel) {
    node.append(el('span', 'hand__status', hand.statusLabel));
  }

  return node;
}

export function renderTable(view, root) {
  root.querySelector('#dealer-cards').replaceChildren(...view.dealer.cards.map(cardNode));
  root.querySelector('#dealer-total').textContent = view.dealer.totalLabel;

  root.querySelector('#player-hands').replaceChildren(
    ...view.hands.map((hand, index) => handNode(hand, index, view.hands.length)),
  );

  const message = root.querySelector('#message');
  message.textContent = view.message;
  message.className = view.messageTone ? `message message--${view.messageTone}` : 'message';

  root.querySelector('#bankroll').textContent = view.bankroll;

  // An illegal action is unclickable, not rejected after the click.
  for (const key of ACTION_KEYS) {
    const button = root.querySelector(`[data-action="${key}"]`);
    if (button) button.disabled = !view.actions[key];
  }
}

/** The pending wager lives in the composition root, not in the game state. */
export function renderWager(root, amount) {
  root.querySelector('#wager').textContent = amount;
}

export function bindControls(root, handlers) {
  for (const button of root.querySelectorAll('[data-action]')) {
    button.addEventListener('click', () => {
      if (button.disabled) return;
      handlers[button.dataset.action]?.();
    });
  }

  for (const chip of root.querySelectorAll('[data-chip]')) {
    chip.addEventListener('click', () => {
      if (chip.disabled) return;
      handlers.onChip?.(Number(chip.dataset.chip));
    });
  }
}
