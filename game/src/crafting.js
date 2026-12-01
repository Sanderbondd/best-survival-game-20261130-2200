// Crafting: the four things the forager can make from what she gathers. A campfire is
// the answer to the night: its light and warmth keep the ember wolves at bay.
import { SCORE_BUILD } from './config.js';
export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    hint: 'Wolves keep away from its light.',
  },
  {
    id: 'torch',
    name: 'Torch',
    cost: { wood: 2, fibre: 1 },
    hint: 'Carry light with you.',
  },
  {
    id: 'spear',
    name: 'Spear',
    cost: { wood: 3, stone: 2 },
    hint: 'Hit twice as hard.',
  },
  {
    id: 'stew',
    name: 'Berry stew',
    cost: { berry: 3 },
    needsFire: true,
    hint: '+55 hunger · needs fire.',
  },
];

export const ITEM_NAMES = {
  wood: 'Wood',
  stone: 'Stone',
  fibre: 'Fibre',
  berry: 'Berries',
  meat: 'Meat',
  pelt: 'Pelt',
};

/** A readable cost line, e.g. "5 wood · 3 stone". */
export function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([item, count]) => `${count} ${ITEM_NAMES[item].toLowerCase()}`)
    .join(' · ');
}

/** Whether the inventory can pay for the recipe (and a fire is near for stew). */
export function canCraft(state, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) {
    if ((state.inventory[item] ?? 0) < count) return false;
  }
  if (recipe.needsFire && !nearCampfire(state)) return false;
  return true;
}

/** True when a lit campfire stands within 220 px of the player. */
export function nearCampfire(state) {
  for (const structure of state.structures) {
    if (structure.kind === 'campfire' && structure.lit) {
      const dx = structure.x - state.player.x;
      const dy = structure.y - state.player.y;
      if (Math.hypot(dx, dy) <= 220) return true;
    }
  }
  return false;
}

function pay(state, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) {
    state.inventory[item] -= count;
  }
}

/**
 * Make the recipe, spending its cost. Returns a message for the toast line, or null
 * when it cannot be made (the caller checks canCraft first and shows its own hint).
 */
export function applyCraft(state, recipe) {
  if (!canCraft(state, recipe)) return null;
  pay(state, recipe);
  const player = state.player;
  if (recipe.id === 'campfire') {
    state.structures.push({
      kind: 'campfire',
      x: player.x + player.faceX * 56,
      y: player.y + player.faceY * 56,
      lit: true,
      flicker: 0,
    });
    state.stats.built += 1;
    state.score += SCORE_BUILD;
    return 'Campfire built — the wolves will think twice.';
  }
  if (recipe.id === 'torch') {
    player.hasTorch = true;
    state.stats.built += 1;
    state.score += SCORE_BUILD;
    return 'Torch lit — you carry light now.';
  }
  if (recipe.id === 'spear') {
    player.hasSpear = true;
    state.stats.built += 1;
    state.score += SCORE_BUILD;
    return 'Spear ready — two hits bring a wolf down.';
  }
  if (recipe.id === 'stew') {
    player.hunger = Math.min(100, player.hunger + 55);
    return 'Berry stew eaten — warm and filling.';
  }
  return null;
}
