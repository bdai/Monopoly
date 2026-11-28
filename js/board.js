/*
 * Rules data: the 40-space board economics and the card decks.
 *
 * This file knows nothing about how a space LOOKS. A theme (see js/themes/)
 * supplies the names, icons, colours and card wording for each position, so
 * every theme plays by exactly the same rules and prices.
 */
(function (root) {
  'use strict';

  const P = (group, price, rent, houseCost) => ({ type: 'property', group, price, rent, houseCost });
  const T = () => ({ type: 'railroad', price: 200 }); // "transport" spaces (4 on the board)
  const U = () => ({ type: 'utility', price: 150 }); // 2 utility spaces

  // rent = [base, 1 house, 2 houses, 3 houses, 4 houses, hotel]
  const SPACES = [
    { type: 'go' },                                            // 0
    P('g1', 60, [2, 10, 30, 90, 160, 250], 50),                // 1
    { type: 'chest' },                                         // 2
    P('g1', 60, [4, 20, 60, 180, 320, 450], 50),               // 3
    { type: 'tax', amount: 200 },                              // 4
    T(),                                                       // 5
    P('g2', 100, [6, 30, 90, 270, 400, 550], 50),              // 6
    { type: 'chance' },                                        // 7
    P('g2', 100, [6, 30, 90, 270, 400, 550], 50),              // 8
    P('g2', 120, [8, 40, 100, 300, 450, 600], 50),             // 9
    { type: 'jail' },                                          // 10
    P('g3', 140, [10, 50, 150, 450, 625, 750], 100),           // 11
    U(),                                                       // 12
    P('g3', 140, [10, 50, 150, 450, 625, 750], 100),           // 13
    P('g3', 160, [12, 60, 180, 500, 700, 900], 100),           // 14
    T(),                                                       // 15
    P('g4', 180, [14, 70, 200, 550, 750, 950], 100),           // 16
    { type: 'chest' },                                         // 17
    P('g4', 180, [14, 70, 200, 550, 750, 950], 100),           // 18
    P('g4', 200, [16, 80, 220, 600, 800, 1000], 100),          // 19
    { type: 'parking' },                                       // 20
    P('g5', 220, [18, 90, 250, 700, 875, 1050], 150),          // 21
    { type: 'chance' },                                        // 22
    P('g5', 220, [18, 90, 250, 700, 875, 1050], 150),          // 23
    P('g5', 240, [20, 100, 300, 750, 925, 1100], 150),         // 24
    T(),                                                       // 25
    P('g6', 260, [22, 110, 330, 800, 975, 1150], 150),         // 26
    P('g6', 260, [22, 110, 330, 800, 975, 1150], 150),         // 27
    U(),                                                       // 28
    P('g6', 280, [24, 120, 360, 850, 1025, 1200], 150),        // 29
    { type: 'gotojail' },                                      // 30
    P('g7', 300, [26, 130, 390, 900, 1100, 1275], 200),        // 31
    P('g7', 300, [26, 130, 390, 900, 1100, 1275], 200),        // 32
    { type: 'chest' },                                         // 33
    P('g7', 320, [28, 150, 450, 1000, 1200, 1400], 200),       // 34
    T(),                                                       // 35
    { type: 'chance' },                                        // 36
    P('g8', 350, [35, 175, 500, 1100, 1300, 1500], 200),       // 37
    { type: 'tax', amount: 100 },                              // 38
    P('g8', 400, [50, 200, 600, 1400, 1700, 2000], 200),       // 39
  ];

  const RULES = {
    startCash: 1500,
    goSalary: 200,
    jailPos: 10,
    jailFine: 50,
    maxJailTurns: 3,
    houses: 32,
    hotels: 12,
    railRent: [25, 50, 100, 200],
    utilityMultiplier: [4, 10],
    mortgageInterest: 0.1,
  };

  const RAILROADS = [5, 15, 25, 35];
  const UTILITIES = [12, 28];

  const GROUPS = {};
  SPACES.forEach((sp, i) => {
    if (sp.type === 'property') (GROUPS[sp.group] = GROUPS[sp.group] || []).push(i);
  });
  const GROUP_ORDER = Object.keys(GROUPS); // g1..g8, cheapest first

  /*
   * Card effects are fixed; `text` is the default wording, which a theme may
   * replace per card id. Placeholders: {s:N} space name, {$:N} money.
   */
  const C = (id, deck, effect, text) => ({ id, deck, effect, text });
  const CARDS = [
    C('c_go', 'chance', { type: 'advance', to: 0 }, 'Advance to {s:0}. Collect {$:200}.'),
    C('c_24', 'chance', { type: 'advance', to: 24 }, 'Advance to {s:24}. If you pass {s:0}, collect {$:200}.'),
    C('c_11', 'chance', { type: 'advance', to: 11 }, 'Advance to {s:11}. If you pass {s:0}, collect {$:200}.'),
    C('c_util', 'chance', { type: 'nearest', kind: 'utility' }, 'Advance to the nearest utility. If unowned, you may buy it. If owned, roll the dice and pay the owner 10 times the roll.'),
    C('c_rail1', 'chance', { type: 'nearest', kind: 'railroad' }, 'Advance to the nearest transport space. If unowned, you may buy it. If owned, pay the owner twice the rent.'),
    C('c_rail2', 'chance', { type: 'nearest', kind: 'railroad' }, 'Advance to the nearest transport space. If unowned, you may buy it. If owned, pay the owner twice the rent.'),
    C('c_div', 'chance', { type: 'money', amount: 50 }, 'The bank pays you a dividend of {$:50}.'),
    C('c_free', 'chance', { type: 'jailFree' }, 'Get out of {s:10} free. Keep this card until it is needed or traded.'),
    C('c_back3', 'chance', { type: 'back', n: 3 }, 'Go back 3 spaces.'),
    C('c_jail', 'chance', { type: 'jail' }, 'Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.'),
    C('c_repairs', 'chance', { type: 'repairs', house: 25, hotel: 100 }, 'Make general repairs on all your property: pay {$:25} per house and {$:100} per hotel.'),
    C('c_fine', 'chance', { type: 'money', amount: -15 }, 'Pay a fine of {$:15}.'),
    C('c_5', 'chance', { type: 'advance', to: 5 }, 'Take a trip to {s:5}. If you pass {s:0}, collect {$:200}.'),
    C('c_39', 'chance', { type: 'advance', to: 39 }, 'Advance to {s:39}.'),
    C('c_chair', 'chance', { type: 'payEach', amount: 50 }, 'You have been elected chairperson of the board. Pay each player {$:50}.'),
    C('c_loan', 'chance', { type: 'money', amount: 150 }, 'Your building loan matures. Collect {$:150}.'),

    C('e_go', 'chest', { type: 'advance', to: 0 }, 'Advance to {s:0}. Collect {$:200}.'),
    C('e_error', 'chest', { type: 'money', amount: 200 }, 'Bank error in your favour. Collect {$:200}.'),
    C('e_doctor', 'chest', { type: 'money', amount: -50 }, "Doctor's fee. Pay {$:50}."),
    C('e_stock', 'chest', { type: 'money', amount: 50 }, 'From sale of stock you get {$:50}.'),
    C('e_free', 'chest', { type: 'jailFree' }, 'Get out of {s:10} free. Keep this card until it is needed or traded.'),
    C('e_jail', 'chest', { type: 'jail' }, 'Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.'),
    C('e_holiday', 'chest', { type: 'money', amount: 100 }, 'Holiday fund matures. Collect {$:100}.'),
    C('e_refund', 'chest', { type: 'money', amount: 20 }, 'Income tax refund. Collect {$:20}.'),
    C('e_bday', 'chest', { type: 'collectEach', amount: 10 }, 'It is your birthday. Collect {$:10} from every player.'),
    C('e_life', 'chest', { type: 'money', amount: 100 }, 'Life insurance matures. Collect {$:100}.'),
    C('e_hospital', 'chest', { type: 'money', amount: -100 }, 'Pay hospital fees of {$:100}.'),
    C('e_school', 'chest', { type: 'money', amount: -50 }, 'Pay school fees of {$:50}.'),
    C('e_consult', 'chest', { type: 'money', amount: 25 }, 'Receive a {$:25} consultancy fee.'),
    C('e_street', 'chest', { type: 'repairs', house: 40, hotel: 115 }, 'You are assessed for street repairs: pay {$:40} per house and {$:115} per hotel.'),
    C('e_contest', 'chest', { type: 'money', amount: 10 }, 'You won second prize in a contest. Collect {$:10}.'),
    C('e_inherit', 'chest', { type: 'money', amount: 100 }, 'You inherit {$:100}.'),
  ];
  const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

  const Board = { SPACES, RULES, RAILROADS, UTILITIES, GROUPS, GROUP_ORDER, CARDS, CARD_BY_ID };

  if (typeof module !== 'undefined' && module.exports) module.exports = Board;
  else (root.EE = root.EE || {}).Board = Board;
})(this);
