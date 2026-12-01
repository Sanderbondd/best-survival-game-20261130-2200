// The ember wolves: they come out of the dark at night, hunt the forager, and keep
// clear of a lit campfire. At dawn they melt back into the treeline.
import { CAMPFIRE_REPEL, EVENT_HIT, WOLF_ATTACK_COOLDOWN, WOLF_DAMAGE, WOLF_HEALTH, WOLF_SPEED, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { isNight } from './daynight.js';

/** How many wolves the night brings: one more each night, up to four. */
export function wolvesForNight(day) {
  return Math.min(1 + day, 4);
}

/** Bring the night's wolves in at the world's edge, away from the player. */
export function spawnNightWolves(state, random) {
  const count = wolvesForNight(state.day);
  for (let index = 0; index < count; index += 1) {
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const edge = random.int(0, 3);
      if (edge === 0) {
        x = random.range(60, WORLD_WIDTH - 60);
        y = 60;
      } else if (edge === 1) {
        x = random.range(60, WORLD_WIDTH - 60);
        y = WORLD_HEIGHT - 60;
      } else if (edge === 2) {
        x = 60;
        y = random.range(60, WORLD_HEIGHT - 60);
      } else {
        x = WORLD_WIDTH - 60;
        y = random.range(60, WORLD_HEIGHT - 60);
      }
      const dx = x - state.player.x;
      const dy = y - state.player.y;
      if (Math.hypot(dx, dy) > 520) break;
    }
    state.wolves.push({
      x,
      y,
      hp: WOLF_HEALTH,
      attackTimer: random.range(0, 0.6),
      phase: random.range(0, Math.PI * 2),
      circling: 0,
    });
  }
}

/** Move the wolves: chase the player, circle a campfire's light, and bite when close. */
export function updateWolves(state, dt) {
  const player = state.player;
  for (const wolf of state.wolves) {
    wolf.phase += dt * 3;
    wolf.attackTimer = Math.max(0, wolf.attackTimer - dt);
    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const distance = Math.hypot(dx, dy) || 1;

    // A lit campfire holds them off: they pace around its edge instead of closing in.
    // Each night they grow bolder, and the fire's safe ring shrinks.
    const repel = Math.max(60, CAMPFIRE_REPEL - (state.day - 1) * 40);
    let blocked = false;
    for (const structure of state.structures) {
      if (structure.kind !== 'campfire' || !structure.lit) continue;
      const fireDx = wolf.x - structure.x;
      const fireDy = wolf.y - structure.y;
      if (Math.hypot(fireDx, fireDy) < repel) {
        blocked = true;
        break;
      }
    }

    let moveX = 0;
    let moveY = 0;
    if (blocked) {
      // Circle the fire, keeping the player in sight.
      const tangentX = -dy / distance;
      const tangentY = dx / distance;
      const direction = wolf.circling >= 0 ? 1 : -1;
      moveX = tangentX * direction;
      moveY = tangentY * direction;
      wolf.circling += dt;
      if (wolf.circling > 2.4) wolf.circling = -2.4;
    } else if (distance > 34) {
      moveX = dx / distance;
      moveY = dy / distance;
    }
    const wobble = Math.sin(wolf.phase) * 0.25;
    wolf.x += (moveX + -moveY * wobble) * WOLF_SPEED * dt;
    wolf.y += (moveY + moveX * wobble) * WOLF_SPEED * dt;
    wolf.x = Math.max(24, Math.min(WORLD_WIDTH - 24, wolf.x));
    wolf.y = Math.max(24, Math.min(WORLD_HEIGHT - 24, wolf.y));

    // The bite: close in, hurt the player, knock her back.
    if (distance < 40 && wolf.attackTimer <= 0) {
      wolf.attackTimer = WOLF_ATTACK_COOLDOWN;
      player.health -= WOLF_DAMAGE;
      player.x += (dx / distance) * 26;
      player.y += (dy / distance) * 26;
      player.x = Math.max(24, Math.min(WORLD_WIDTH - 24, player.x));
      player.y = Math.max(24, Math.min(WORLD_HEIGHT - 24, player.y));
      state.events |= EVENT_HIT; // the player was hurt
      state.message = 'An ember wolf bit you!';
      state.messageTimer = 2.2;
    }
  }

  // The dead are gone; the dawn sends the living home.
  state.wolves = state.wolves.filter((wolf) => wolf.hp > 0);
  if (!isNight(state.time)) state.wolves.length = 0;
}
