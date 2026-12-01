// Tunables for Emberfall Vale: world size, the day-night rhythm, combat, hunger and crafting.
export const STEP = 1 / 60;
export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;

// One full day-night cycle lasts 150 seconds: 90 seconds of daylight, then 60 of night.
export const DAY_SECONDS = 150;
export const DAY_FRACTION = 0.6;
export const DUSK_SECONDS = 12;

export const PLAYER_SPEED = 215;
export const PLAYER_RADIUS = 16;
export const ATTACK_RANGE = 108;
export const ATTACK_COOLDOWN = 0.34;
export const MAX_HEALTH = 100;
export const MAX_HUNGER = 100;
export const HUNGER_DRAIN = 0.45; // hunger points lost per second
export const STARVE_DAMAGE = 2; // health lost per second while hunger is empty
export const FED_REGEN = 1.6; // health regained per second while well fed

export const WOLF_SPEED = 168;
export const WOLF_DAMAGE = 9;
export const WOLF_ATTACK_COOLDOWN = 1.0;
export const WOLF_HEALTH = 3;
export const CAMPFIRE_REPEL = 175; // wolves will not close within this of a lit campfire

// Reaching the dawn of day 4 wins the game.
export const WIN_DAY = 4;

// What each thing you gather or build is worth.
export const SCORE_GATHER = 2;
export const SCORE_BUILD = 15;
export const SCORE_KILL = 25;
export const SCORE_DAY = 100;

// World-step events, as a bitmask on state.events.
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_PICKUP = 8;
export const EVENT_CRAFT = 16;
