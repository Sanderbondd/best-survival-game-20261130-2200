// Keyboard and mouse: held keys steer the forager, presses are consumed once per frame,
// and a click carries its canvas position so the game can aim at it or hit a HUD button.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  return {
    mouse,
    /** The held movement direction, normalised, or [0, 0]. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const vector = MOVE_KEYS[code];
        if (vector) {
          x += vector[0];
          y += vector[1];
        }
      }
      if (x === 0 && y === 0) return [0, 0];
      const length = Math.hypot(x, y);
      return [x / length, y / length];
    },
    /** Whether the mouse button is held for a repeated swing. */
    get attackHeld() {
      return mouse.down;
    },
    /** Consume one click's canvas position, or null when there was none. */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.x, y: mouse.y };
    },
    /**
     * Consume this frame's one-shot actions: confirm (Space / Enter / click counts as
     * confirm on menus), pause (P / Escape), eat (Q / E) and a craft key (1-4).
     */
    takeActions() {
      let actions = 0;
      let craft = -1;
      for (const code of pressed) {
        if (code === 'Space' || code === 'Enter') actions |= ACTION_CONFIRM;
        else if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
        else if (code === 'KeyQ' || code === 'KeyE') actions |= ACTION_EAT;
        else if (code === 'Digit1') craft = 0;
        else if (code === 'Digit2') craft = 1;
        else if (code === 'Digit3') craft = 2;
        else if (code === 'Digit4') craft = 3;
      }
      pressed.clear();
      return { actions, craft };
    },
  };
}
