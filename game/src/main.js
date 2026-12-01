// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and victory.
//
// ?seed=N fixes the vale. ?shot=start|day|night|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { STEP } from './config.js';
import { createWorld, EVENT_CRAFT, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_EAT, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, hudLayout, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { playChop, playCraft, playEat, playHurt, playPickup, playWin, unlockAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;
const BEST_KEY = 'emberfall-vale-best-days';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      document.documentElement.setAttribute('data-shot-ready', 'true');
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  window.addEventListener('keydown', unlockAudio);
  window.addEventListener('mousedown', unlockAudio);

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame(won) {
    // Days survived means full days lived through: the dawn of day 4 is three of them.
    const days = world.day - 1;
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(won ? `You survived the vale. Score ${world.score}.` : `Game over on day ${world.day}. Score ${world.score}.`);
    if (won) playWin();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const { actions, craft } = input.takeActions();
    const click = input.takeClick();

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & ACTION_CONFIRM || click) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if ((actions & ACTION_PAUSE) || (actions & ACTION_CONFIRM)) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    }

    if (screen === SCREEN_PLAY) {
      // A click on a crafting button crafts; anywhere else it aims a swing.
      let craftIndex = craft;
      let aimX = world.player.x + world.player.faceX * 60;
      let aimY = world.player.y + world.player.faceY * 60;
      if (click) {
        const layout = hudLayout(canvas.width, canvas.height);
        for (let index = 0; index < layout.craftButtons.length; index += 1) {
          const button = layout.craftButtons[index];
          if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
            craftIndex = index;
          }
        }
        if (craftIndex < 0) {
          const point = renderer.screenToWorld(world, click.x, click.y);
          aimX = point.x;
          aimY = point.y;
        }
      }
      const [mx, my] = input.direction();
      const attack = input.attackHeld || Boolean(actions & ACTION_CONFIRM);
      if (attack && world.player.swingTimer <= 0) playChop();
      const ctrl = { mx, my, attack, aimX, aimY, craft: craftIndex, eat: Boolean(actions & ACTION_EAT) };
      let firstStep = true;
      while (accumulator >= STEP) {
        const events = stepWorld(world, STEP, ctrl);
        accumulator -= STEP;
        // One-shot inputs fire once per frame, not once per caught-up step.
        if (firstStep) {
          ctrl.craft = -1;
          ctrl.eat = false;
          firstStep = false;
        }
        if (events & EVENT_HIT) playHurt();
        if (events & EVENT_PICKUP) playPickup();
        if (events & EVENT_CRAFT) playCraft();
        if (events & EVENT_OVER) endGame(false);
        if (events & EVENT_WIN) endGame(true);
        if (screen !== SCREEN_PLAY) break;
      }
      // Eating plays its own sound, once per press.
      if (actions & ACTION_EAT) playEat();
    } else {
      accumulator = 0;
    }

    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Vale. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
