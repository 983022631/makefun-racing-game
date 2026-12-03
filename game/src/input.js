// Keyboard input: arrows or WASD drive, Space is the handbrake, Enter starts,
// R restarts and P pauses. One-shot actions are queued for the main loop.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput() {
  const keys = new Set();
  let actions = 0;

  function onKeyDown(event) {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code);
    if (code === 'Enter' || code === 'Space') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyR') actions |= ACTION_RESTART;
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    drive() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0,
        brake: keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        handbrake: keys.has('Space'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
