// Composition root: builds the game, wires the controls to it, and repaints
// after every action. The only module that knows about both halves.

import { createBankroll, STARTING_CHIPS, MAX_BET } from './bankroll.js';
import { createShoe, shuffle } from './shoe.js';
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
  restart,
} from './game.js';
import { toViewModel } from './view-model.js';
import { renderTable, renderWager, bindControls } from './ui.js';

const root = document.querySelector('.table');

const game = createGame({
  bankroll: createBankroll(STARTING_CHIPS),
  shoe: shuffle(createShoe()),
});

// The wager the player is building on the rail, before it reaches the table.
let pendingWager = 0;

function paint() {
  renderTable(toViewModel(game), root);
  renderWager(root, pendingWager);
}

// Every action repaints, so a rejection reason reaches the message strip
// instead of being swallowed.
function act(action) {
  return () => {
    action(game);
    paint();
  };
}

const handlers = {
  hit: act(hit),
  stand: act(stand),
  double: act(doubleDown),
  split: act(split),
  insurance: act(takeInsurance),
  declineInsurance: act(declineInsurance),
  surrender: act(surrender),

  bet: () => {
    startRound(game, pendingWager);
    // Keep the wager on the rail when it was refused, so it can be adjusted.
    if (!game.rejection) pendingWager = 0;
    paint();
  },

  restart: () => {
    restart(game);
    pendingWager = 0;
    paint();
  },

  onChip: (value) => {
    pendingWager = value === 0 ? 0 : Math.min(pendingWager + value, MAX_BET);
    paint();
  },
};

bindControls(root, handlers);
paint();
