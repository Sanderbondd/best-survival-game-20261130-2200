// The vale itself: the forager, what she gathers, what she builds, the wolves, the
// hunger and the clock. One fixed step (1/60 s) advances everything; the renderer and
// the screenshot autopilot both drive the world through this one function.
import {
  ATTACK_COOLDOWN,
  ATTACK_RANGE,
  DAY_SECONDS,
  EVENT_CRAFT,
  EVENT_HIT,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_WIN,
  FED_REGEN,
  HUNGER_DRAIN,
  MAX_HEALTH,
  MAX_HUNGER,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SCORE_BUILD,
  SCORE_DAY,
  SCORE_GATHER,
  SCORE_KILL,
  STARVE_DAMAGE,
  WIN_DAY,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { createRandom } from './random.js';
import { applyCraft, canCraft, RECIPES } from './crafting.js';
import { dayNumber, isNight } from './daynight.js';
import { spawnNightWolves, updateWolves } from './enemies.js';

export { EVENT_HIT, EVENT_OVER, EVENT_WIN, EVENT_PICKUP, EVENT_CRAFT };

// What one hit takes from each kind of gathering spot, and what it gives.
const RESOURCE_KINDS = {
  tree: { hp: 3, radius: 26, item: 'wood', yield: 1, bonus: 2, label: 'Wood' },
  rock: { hp: 4, radius: 24, item: 'stone', yield: 1, bonus: 2, label: 'Stone' },
  bush: { hp: 2, radius: 22, item: 'berry', yield: 1, bonus: 2, label: 'Berries' },
  grass: { hp: 1, radius: 18, item: 'fibre', yield: 1, bonus: 1, label: 'Fibre' },
};

const RESOURCE_COUNTS = { tree: 26, rock: 14, bush: 12, grass: 18 };

/** A fresh world for `seed`: the same seed always grows the same vale. */
export function createWorld(seed) {
  const world = {
    seed,
    time: 0,
    day: 1,
    player: null,
    inventory: null,
    resources: [],
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    spawnQueue: [],
    decor: [],
    stars: [],
    pond: null,
    weather: { raining: false, timer: 24, duration: 0 },
    message: '',
    messageTimer: 0,
    stats: { gathered: 0, built: 0, kills: 0 },
    score: 0,
    events: 0,
    nightSpawned: false,
    won: false,
    over: false,
  };
  resetWorld(world);
  return world;
}

function randomPoint(random, margin) {
  return {
    x: random.range(margin, WORLD_WIDTH - margin),
    y: random.range(margin, WORLD_HEIGHT - margin),
  };
}

function farFromPond(point, pond) {
  if (!pond) return true;
  const dx = (point.x - pond.x) / pond.rx;
  const dy = (point.y - pond.y) / pond.ry;
  return dx * dx + dy * dy > 1.4;
}

/** Grow the vale again from the world's seed: resources, pond, decoration, the forager. */
export function resetWorld(world) {
  const random = createRandom(world.seed);
  world.time = 0;
  world.day = 1;
  world.player = {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    health: MAX_HEALTH,
    hunger: MAX_HUNGER,
    faceX: 0,
    faceY: 1,
    hasTorch: false,
    hasSpear: false,
    swingTimer: 0,
    swingAngle: 0,
    hurtFlash: 0,
  };
  world.inventory = { wood: 0, stone: 0, fibre: 0, berry: 0, meat: 0, pelt: 0 };
  world.resources = [];
  world.structures = [];
  world.wolves = [];
  world.particles = [];
  world.floaters = [];
  world.spawnQueue = [];
  world.message = '';
  world.messageTimer = 0;
  world.stats = { gathered: 0, built: 0, kills: 0 };
  world.score = 0;
  world.events = 0;
  world.nightSpawned = false;
  world.won = false;
  world.over = false;
  world.weather = { raining: false, timer: random.range(18, 40), duration: 0 };

  world.pond = { x: random.range(500, WORLD_WIDTH - 500), y: random.range(420, WORLD_HEIGHT - 420), rx: 210, ry: 130 };
  // Keep the pond away from the forager's starting clearing.
  if (Math.hypot(world.pond.x - world.player.x, world.pond.y - world.player.y) < 420) {
    world.pond.x = world.player.x < WORLD_WIDTH / 2 ? WORLD_WIDTH - 420 : 420;
  }

  for (const [kind, count] of Object.entries(RESOURCE_COUNTS)) {
    for (let index = 0; index < count; index += 1) {
      let point = randomPoint(random, 90);
      for (let attempt = 0; attempt < 8 && !farFromPond(point, world.pond); attempt += 1) point = randomPoint(random, 90);
      const def = RESOURCE_KINDS[kind];
      world.resources.push({
        kind,
        x: point.x,
        y: point.y,
        hp: def.hp,
        maxHp: def.hp,
        radius: def.radius,
        seed: random.range(0, Math.PI * 2),
      });
    }
  }

  for (let index = 0; index < 260; index += 1) world.decor.push({ kind: 'tuft', ...randomPoint(random, 30), seed: random.range(0, Math.PI * 2) });
  for (let index = 0; index < 60; index += 1) world.decor.push({ kind: 'flower', ...randomPoint(random, 30), seed: random.range(0, Math.PI * 2) });
  for (let index = 0; index < 40; index += 1) world.decor.push({ kind: 'pebble', ...randomPoint(random, 30), seed: random.range(0, Math.PI * 2) });
  for (let index = 0; index < 110; index += 1) world.stars.push({ x: random.range(0, WORLD_WIDTH), y: random.range(0, WORLD_HEIGHT), r: random.range(0.6, 1.8) });
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color: color ?? '#fff8e0', life: 1.4 });
}

function burst(world, x, y, color, count) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 70;
    world.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

/** Eat the best food at hand: a berry first, then meat. */
function eatFood(world) {
  const player = world.player;
  if (world.inventory.berry > 0) {
    world.inventory.berry -= 1;
    player.hunger = Math.min(MAX_HUNGER, player.hunger + 18);
    addFloater(world, player.x, player.y - 30, '+18 hunger', '#ffb84d');
    return 'Ate a berry. Sweet and sharp.';
  }
  if (world.inventory.meat > 0) {
    world.inventory.meat -= 1;
    player.hunger = Math.min(MAX_HUNGER, player.hunger + 8);
    addFloater(world, player.x, player.y - 30, '+8 hunger', '#ff9d9d');
    return 'Ate raw meat. It will do.';
  }
  return 'Nothing to eat — gather berries from the bushes.';
}

/** Swing at the nearest wolf, else the nearest gathering spot in range. */
function swing(world, aimX, aimY) {
  const player = world.player;
  player.swingTimer = ATTACK_COOLDOWN;
  player.swingAngle = Math.atan2(aimY - player.y, aimX - player.x);
  player.faceX = Math.cos(player.swingAngle);
  player.faceY = Math.sin(player.swingAngle);

  // A wolf in reach is the first concern.
  let targetWolf = null;
  let wolfDistance = Infinity;
  for (const wolf of world.wolves) {
    const distance = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (distance < ATTACK_RANGE + 26 && distance < wolfDistance) {
      targetWolf = wolf;
      wolfDistance = distance;
    }
  }
  if (targetWolf) {
    const damage = player.hasSpear ? 2 : 1;
    targetWolf.hp -= damage;
    burst(world, targetWolf.x, targetWolf.y, '#ff7a3c', 8);
    addFloater(world, targetWolf.x, targetWolf.y - 26, `-${damage}`, '#ffd27a');
    if (targetWolf.hp <= 0) {
      world.wolves = world.wolves.filter((wolf) => wolf !== targetWolf);
      world.inventory.meat += 2;
      world.inventory.pelt += 1;
      world.stats.kills += 1;
      world.score += SCORE_KILL;
      addFloater(world, targetWolf.x, targetWolf.y - 40, '+2 meat · +1 pelt', '#ffe9b0');
      world.message = 'Wolf down — meat and pelt for the pack.';
      world.messageTimer = 2.4;
    }
    return;
  }

  // Otherwise gather: the spot nearest the aim point, within reach.
  let target = null;
  let targetDistance = Infinity;
  for (const resource of world.resources) {
    const distance = Math.hypot(resource.x - player.x, resource.y - player.y);
    if (distance > ATTACK_RANGE + resource.radius) continue;
    const aimDistance = Math.hypot(resource.x - aimX, resource.y - aimY);
    const score = aimDistance < 90 ? aimDistance : 1000 + distance;
    if (score < targetDistance) {
      target = resource;
      targetDistance = score;
    }
  }
  if (!target) return;
  const def = RESOURCE_KINDS[target.kind];
  target.hp -= 1;
  world.inventory[def.item] += def.yield;
  world.stats.gathered += def.yield;
  world.score += SCORE_GATHER * def.yield;
  burst(world, target.x, target.y, def.item === 'wood' ? '#c98a4b' : def.item === 'stone' ? '#9aa3ad' : def.item === 'berry' ? '#e05656' : '#8fce62', 6);
  addFloater(world, target.x, target.y - target.radius - 6, `+${def.yield} ${def.label}`, '#fff8e0');
  world.events |= EVENT_PICKUP;
  if (target.hp <= 0) {
    world.inventory[def.item] += def.bonus;
    world.stats.gathered += def.bonus;
    world.score += SCORE_GATHER * def.bonus;
    world.resources = world.resources.filter((resource) => resource !== target);
    world.spawnQueue.push({ kind: target.kind, timer: 15 + Math.random() * 10 });
    addFloater(world, target.x, target.y - target.radius - 24, `+${def.bonus} bonus ${def.label}`, '#ffe9b0');
  }
}

function pushOutOfSolids(world) {
  const player = world.player;
  for (const resource of world.resources) {
    if (resource.kind !== 'tree' && resource.kind !== 'rock') continue;
    const dx = player.x - resource.x;
    const dy = player.y - resource.y;
    const distance = Math.hypot(dx, dy);
    const minDistance = PLAYER_RADIUS + resource.radius * 0.55;
    if (distance > 0 && distance < minDistance) {
      player.x = resource.x + (dx / distance) * minDistance;
      player.y = resource.y + (dy / distance) * minDistance;
    }
  }
}

/**
 * Advance the world one step. `ctrl` carries the frame's input: { mx, my } movement,
 * attack (held), aimX/aimY (world point the swing is aimed at), craft (recipe index or
 * -1), eat (one-shot). Returns the events bitmask for this step.
 */
export function stepWorld(world, dt, ctrl) {
  world.events = 0;
  if (world.over || world.won) return world.events;
  const player = world.player;
  world.time += dt;
  const day = dayNumber(world.time);

  // A new day dawns: the night is survived, and the fourth dawn is the win.
  if (day !== world.day) {
    world.day = day;
    world.nightSpawned = false;
    world.score += SCORE_DAY;
    if (day >= WIN_DAY) {
      world.won = true;
      world.events |= EVENT_WIN;
      return world.events;
    }
    world.message = `Day ${day} — you survived the night.`;
    world.messageTimer = 3;
  }

  // Night falls: the wolves come in, once per night.
  if (isNight(world.time) && !world.nightSpawned) {
    world.nightSpawned = true;
    spawnNightWolves(world, createRandom(world.seed + world.day * 7919));
    world.message = 'Night falls — the ember wolves are out.';
    world.messageTimer = 3;
  }

  // Weather: rain comes and goes on its own clock.
  const weather = world.weather;
  weather.timer -= dt;
  if (weather.timer <= 0) {
    if (weather.raining) {
      weather.raining = false;
      weather.timer = 22 + Math.random() * 26;
    } else {
      weather.raining = Math.random() < 0.45;
      weather.duration = 18 + Math.random() * 18;
      weather.timer = weather.raining ? weather.duration : 20 + Math.random() * 24;
    }
  }

  // Move, facing where she walks.
  const length = Math.hypot(ctrl.mx, ctrl.my);
  if (length > 0.01) {
    player.x += (ctrl.mx / length) * PLAYER_SPEED * dt;
    player.y += (ctrl.my / length) * PLAYER_SPEED * dt;
    player.faceX = ctrl.mx / length;
    player.faceY = ctrl.my / length;
  }
  player.x = Math.max(PLAYER_RADIUS, Math.min(WORLD_WIDTH - PLAYER_RADIUS, player.x));
  player.y = Math.max(PLAYER_RADIUS, Math.min(WORLD_HEIGHT - PLAYER_RADIUS, player.y));
  pushOutOfSolids(world);

  // Swing, craft, eat.
  player.swingTimer = Math.max(0, player.swingTimer - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  if (ctrl.attack && player.swingTimer <= 0) swing(world, ctrl.aimX, ctrl.aimY);
  if (ctrl.craft >= 0 && ctrl.craft < RECIPES.length) {
    const recipe = RECIPES[ctrl.craft];
    if (canCraft(world, recipe)) {
      world.message = applyCraft(world, recipe);
      world.messageTimer = 2.6;
      world.events |= EVENT_CRAFT;
    } else {
      const missing = Object.entries(recipe.cost)
        .filter(([item, count]) => (world.inventory[item] ?? 0) < count)
        .map(([item, count]) => `${count - (world.inventory[item] ?? 0)} more ${item}`)
        .join(', ');
      world.message = recipe.needsFire && !missing
        ? 'Berry stew needs a campfire nearby.'
        : `Cannot craft ${recipe.name} — need ${missing}.`;
      world.messageTimer = 2.2;
    }
  }
  if (ctrl.eat) {
    world.message = eatFood(world);
    world.messageTimer = 2.2;
  }

  // Hunger and health: hunger drains, starvation bites, a full belly heals.
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN * dt);
  if (player.hunger <= 0) {
    player.health -= STARVE_DAMAGE * dt;
    if (Math.random() < dt * 0.5) {
      world.message = 'Starving! Eat something.';
      world.messageTimer = 1.6;
    }
  } else if (player.hunger > 60 && player.health < MAX_HEALTH) {
    player.health = Math.min(MAX_HEALTH, player.health + FED_REGEN * dt);
  }

  updateWolves(world, dt);
  if (world.events & EVENT_HIT) player.hurtFlash = 0.35;

  // Gathering spots grow back elsewhere.
  for (const queued of world.spawnQueue) queued.timer -= dt;
  const ready = world.spawnQueue.filter((queued) => queued.timer <= 0);
  world.spawnQueue = world.spawnQueue.filter((queued) => queued.timer > 0);
  for (const queued of ready) {
    const random = createRandom(world.seed + Math.floor(world.time * 60) + world.resources.length);
    let point = randomPoint(random, 90);
    for (let attempt = 0; attempt < 8 && !farFromPond(point, world.pond); attempt += 1) point = randomPoint(random, 90);
    const def = RESOURCE_KINDS[queued.kind];
    world.resources.push({ kind: queued.kind, x: point.x, y: point.y, hp: def.hp, maxHp: def.hp, radius: def.radius, seed: random.range(0, Math.PI * 2) });
  }

  // Particles, floating pickups and the toast line fade out.
  for (const particle of world.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 60 * dt;
    particle.life -= dt;
  }
  world.particles = world.particles.filter((particle) => particle.life > 0);
  for (const floater of world.floaters) {
    floater.y -= 26 * dt;
    floater.life -= dt;
  }
  world.floaters = world.floaters.filter((floater) => floater.life > 0);
  if (world.messageTimer > 0) {
    world.messageTimer -= dt;
    if (world.messageTimer <= 0) world.message = '';
  }
  for (const structure of world.structures) structure.flicker += dt;

  if (player.health <= 0) {
    player.health = 0;
    world.over = true;
    world.events |= EVENT_OVER;
  }
  return world.events;
}
