// EMBERLINE GP — keyboard and mouse input. Keys drive; the mouse clicks
// menu buttons and can steer by pointing (hold the left button and the car
// turns toward the pointer). Clickable regions are registered per frame by
// the renderer and hit-tested here.
export function makeInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 0, mouseY: 0, mouseDown: false,
    clicked: null,          // {x, y} of the last click, consumed by the game
    regions: [],            // {id, x, y, w, h} registered this frame
  };

  function key(e) {
    return e.key.toLowerCase();
  }
  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (k === ' ' || k === 'arrowup' || k === 'arrowdown') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - r.left;
    state.mouseY = e.clientY - r.top;
  }
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', (e) => {
    updateMouse(e);
    state.mouseDown = true;
    state.clicked = { x: state.mouseX, y: state.mouseY };
  });
  window.addEventListener('mouseup', () => { state.mouseDown = false; });

  return {
    state,
    isDown(...names) { return names.some((n) => keys.has(n)); },
    pressed(name) {
      if (keys.has(name)) { keys.delete(name); return true; }
      return false;
    },
    /** Register a clickable rectangle for this frame (screen coords). */
    region(id, x, y, w, h) { state.regions.push({ id, x, y, w, h }); },
    /** Id of the region the last click landed in, or null. Consumes it. */
    clickRegion() {
      const c = state.clicked;
      state.clicked = null;
      if (!c) return null;
      for (const r of state.regions) {
        if (c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h) return r.id;
      }
      return null;
    },
    clearRegions() { state.regions.length = 0; },
    /** Mouse steering: -1..1 toward the pointer relative to the car. */
    mouseSteer(carScreenX, carScreenY, carAngle) {
      if (!state.mouseDown) return 0;
      const want = Math.atan2(state.mouseY - carScreenY, state.mouseX - carScreenX);
      let d = want - carAngle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return Math.max(-1, Math.min(1, d * 1.8));
    },
  };
}
