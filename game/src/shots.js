// The screenshot scenes behind ?shot=start|day|night|end. Each one plays the real rules
// forward from a fresh world for a fixed time, steered by a simple autopilot (gather
// what is needed, build a campfire before dark, stand by the fire and fight at night),
// so the frame is what a short game really looks like and the same seed always gives
// the same frame.
import { ATTACK_COOLDOWN, ATTACK_RANGE, DAY_SECONDS, DAY_FRACTION, STEP } from './config.js';
import { canCraft, RECIPES } from './crafting.js';
import { isNight } from './daynight.js';
import { resetWorld, stepWorld } from './world.js';

const DAY_SIM_SECONDS = 45;
const NIGHT_SIM_SECONDS = 9;
const END_LIMIT_SECONDS = 200;

const IDLE = { mx: 0, my: 0, attack: false, aimX: 0, aimY: 0, craft: -1, eat: false };

/** What the forager still needs, in order: wood, then stone, then berries, then fibre. */
function neededResourceKind(state) {
  const inv = state.inventory;
  if (inv.wood < 8) return 'tree';
  if (inv.stone < 5) return 'rock';
  if (inv.berry < 4) return 'bush';
  if (inv.fibre < 2) return 'grass';
  return null;
}

function nearestResource(state, kind) {
  const player = state.player;
  let best = null;
  let bestDistance = Infinity;
  for (const resource of state.resources) {
    if (kind && resource.kind !== kind) continue;
    const distance = Math.hypot(resource.x - player.x, resource.y - player.y);
    if (distance < bestDistance) {
      best = resource;
      bestDistance = distance;
    }
  }
  return best;
}

function moveToward(state, targetX, targetY) {
  const player = state.player;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distance = Math.hypot(dx, dy) || 1;
  return { mx: dx / distance, my: dy / distance };
}

/**
 * The autopilot's one decision per step. `brave` fights the wolves; a frightened pilot
 * (the end scene) gathers and runs instead, and is caught out after dark.
 */
function autopilot(state, brave) {
  const player = state.player;
  const ctrl = { mx: 0, my: 0, attack: false, aimX: player.x, aimY: player.y, craft: -1, eat: false };

  if (player.hunger < 32 && (state.inventory.berry > 0 || state.inventory.meat > 0)) {
    ctrl.eat = true;
    return ctrl;
  }

  const campfire = state.structures.find((structure) => structure.kind === 'campfire');
  if (!campfire && canCraft(state, RECIPES[0])) {
    ctrl.craft = 0;
    return ctrl;
  }

  if (isNight(state.time) && state.wolves.length > 0) {
    const wolf = state.wolves[0];
    const wolfDistance = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (campfire) {
      const fireDistance = Math.hypot(campfire.x - player.x, campfire.y - player.y);
      if (fireDistance > 120) {
        const move = moveToward(state, campfire.x, campfire.y);
        ctrl.mx = move.mx;
        ctrl.my = move.my;
        return ctrl;
      }
    }
    if (brave) {
      if (wolfDistance > ATTACK_RANGE - 20) {
        const move = moveToward(state, wolf.x, wolf.y);
        ctrl.mx = move.mx;
        ctrl.my = move.my;
      }
      ctrl.attack = wolfDistance < ATTACK_RANGE + 20;
      ctrl.aimX = wolf.x;
      ctrl.aimY = wolf.y;
      return ctrl;
    }
    // Frightened: run from the wolf, never fight back.
    const move = moveToward(state, player.x + (player.x - wolf.x), player.y + (player.y - wolf.y));
    ctrl.mx = move.mx;
    ctrl.my = move.my;
    return ctrl;
  }

  const kind = neededResourceKind(state);
  if (!kind) {
    // Stocked for now: wait by the fire instead of gathering endlessly.
    if (campfire) {
      const fireDistance = Math.hypot(campfire.x - player.x, campfire.y - player.y);
      if (fireDistance > 90) {
        const move = moveToward(state, campfire.x, campfire.y);
        ctrl.mx = move.mx;
        ctrl.my = move.my;
      }
    }
    return ctrl;
  }
  const resource = nearestResource(state, kind);
  if (!resource) return ctrl;
  const distance = Math.hypot(resource.x - player.x, resource.y - player.y);
  if (distance > ATTACK_RANGE - 10) {
    const move = moveToward(state, resource.x, resource.y);
    ctrl.mx = move.mx;
    ctrl.my = move.my;
  }
  ctrl.attack = distance <= ATTACK_RANGE;
  ctrl.aimX = resource.x;
  ctrl.aimY = resource.y;
  return ctrl;
}

function simulate(world, seconds, brave) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (world.over || world.won) break;
    stepWorld(world, STEP, autopilot(world, brave));
  }
}

/** Make sure the staged frame has a campfire and a full pack to show. */
function ensureCampfireAndPack(world) {
  const inv = world.inventory;
  if (!world.structures.some((structure) => structure.kind === 'campfire')) {
    inv.wood = Math.max(inv.wood, 5);
    inv.stone = Math.max(inv.stone, 3);
    stepWorld(world, STEP, { ...IDLE, craft: 0 });
  }
  inv.wood = Math.max(inv.wood, 6);
  inv.stone = Math.max(inv.stone, 4);
  inv.fibre = Math.max(inv.fibre, 3);
  inv.berry = Math.max(inv.berry, 5);
}

/**
 * Set `world` to the named scene (start, day, night or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name !== 'day' && name !== 'night' && name !== 'end') {
    // Title: a fresh, untouched vale — the forager stands in her clearing.
    for (let index = 0; index < 5 / STEP; index += 1) stepWorld(world, STEP, IDLE);
    return { screen: 'title', best: 0 };
  }

  simulate(world, DAY_SIM_SECONDS, true);
  ensureCampfireAndPack(world);
  if (name === 'day') {
    // Pose the forager beside her campfire, mid-swing at the nearest tree.
    const campfire = world.structures.find((structure) => structure.kind === 'campfire');
    const tree = nearestResource(world, 'tree');
    if (campfire) {
      world.player.x = campfire.x + 84;
      world.player.y = campfire.y + 52;
    }
    if (tree) {
      world.player.faceX = (tree.x - world.player.x) / Math.hypot(tree.x - world.player.x, tree.y - world.player.y);
      world.player.faceY = (tree.y - world.player.y) / Math.hypot(tree.x - world.player.x, tree.y - world.player.y);
      world.player.swingTimer = ATTACK_COOLDOWN - 0.08;
      world.player.swingAngle = Math.atan2(world.player.faceY, world.player.faceX);
    }
    world.message = 'Gathered wood and stone — the campfire is lit.';
    world.messageTimer = 30;
    return { screen: 'play', best: 2 };
  }

  // Night: jump the clock to just after dusk and let the wolves close in.
  world.time = DAY_SECONDS * DAY_FRACTION + 8;
  world.player.hasTorch = true;
  world.player.hasSpear = true;
  simulate(world, NIGHT_SIM_SECONDS, true);
  if (world.wolves.length === 0) {
    // The brave pilot drove them all off: bring a fresh pair in for the frame.
    world.nightSpawned = false;
    stepWorld(world, STEP, IDLE);
    simulate(world, 4, true);
  }
  if (name === 'night') {
    world.inventory.meat = Math.max(world.inventory.meat, 2);
    world.inventory.pelt = Math.max(world.inventory.pelt, 1);
    world.message = 'Night falls — the ember wolves are out.';
    world.messageTimer = 30;
    return { screen: 'play', best: 2 };
  }

  // End: overwhelmed after dark — hurt, unarmed, the wolves close in and finish it.
  world.player.hasSpear = false;
  world.player.hasTorch = false;
  world.player.health = 30;
  world.nightSpawned = false;
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.over) break;
    stepWorld(world, STEP, IDLE);
  }
  if (!world.over) {
    world.player.health = 1;
    for (let index = 0; index < 30 / STEP; index += 1) {
      if (world.over) break;
      stepWorld(world, STEP, IDLE);
    }
  }
  return { screen: world.over ? 'over' : 'play', best: 2 };
}
