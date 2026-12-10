// Need labels and "what happened next" tags. Ids are stored with each clip; keep them stable.
export const NEEDS = [
  { id: 'food', name: 'Food', emoji: '🍽️' },
  { id: 'more-food', name: 'More food', emoji: '🍗' },
  { id: 'outside', name: 'Outside', emoji: '🚪' },
  { id: 'pets', name: 'Pets', emoji: '✋' },
  { id: 'attention', name: 'Attention', emoji: '👀' },
  { id: 'unknown', name: 'Unknown', emoji: '❓' },
];

export const NEXT = [
  { id: 'got-pets', name: 'Got pets' },
  { id: 'got-food', name: 'Got food' },
  { id: 'door-opened', name: 'Door opened' },
  { id: 'nothing', name: 'Nothing' },
];

export const TARGET_PER_NEED = 20;

export const needName = (id) => (NEEDS.find((n) => n.id === id) || {}).name || id;
export const nextName = (id) => (NEXT.find((n) => n.id === id) || {}).name || id;
