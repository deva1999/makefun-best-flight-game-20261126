// Keyboard and mouse state, sampled by the game loop each frame.
// Keys: arrows or WASD fly, Enter starts/restarts, P pauses.
// The mouse steers too: hold and drag, and the plane banks toward the
// pointer — handy on a trackpad.

export function createInput(canvas) {
  const keys = new Set();
  const drag = { active: false, dx: 0, dy: 0 };
  let startPressed = false;

  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'Enter') startPressed = true;
    keys.add(e.code);
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    drag.active = true;
    drag.sx = e.clientX;
    drag.sy = e.clientY;
    drag.dx = 0;
    drag.dy = 0;
    startPressed = true;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag.active) return;
    drag.dx = Math.max(-1, Math.min(1, (e.clientX - drag.sx) / 140));
    drag.dy = Math.max(-1, Math.min(1, (e.clientY - drag.sy) / 140));
  });
  window.addEventListener('pointerup', () => {
    drag.active = false;
    drag.dx = 0;
    drag.dy = 0;
  });

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    // -1..1 each axis: bank (left/right), pitch (up = climb), throttle delta.
    bank: () => (held('ArrowLeft', 'KeyA') ? -1 : 0) + (held('ArrowRight', 'KeyD') ? 1 : 0) + (drag.active ? drag.dx : 0),
    pitch: () => (held('ArrowUp', 'KeyW') ? 1 : 0) + (held('ArrowDown', 'KeyS') ? -1 : 0) + (drag.active ? -drag.dy : 0),
    throttleUp: () => held('KeyE', 'PageUp'),
    throttleDown: () => held('KeyQ', 'PageDown'),
    pause: () => held('KeyP'),
    takeStart: () => {
      const was = startPressed;
      startPressed = false;
      return was;
    },
  };
}
