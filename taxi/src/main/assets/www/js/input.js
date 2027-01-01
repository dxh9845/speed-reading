// Touch, keyboard and gamepad folded into one input object.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput(root) {
  const keys = {}, held = {};
  const pad = root.querySelector('#steer'), knob = pad.querySelector('i');
  let steer = 0, push = 0, id = null, x0 = 0, y0 = 0, lastGas = 0, gasUp = -1e9;
  const KEY = {
    ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
    Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost', KeyH: 'horn', KeyC: 'look', KeyF: 'hop',
  };
  addEventListener('keydown', e => { if (KEY[e.code]) { keys[KEY[e.code]] = 1; if (document.body.dataset.state === 'play') e.preventDefault(); } });
  addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0; });

  // The pad is a four-way stick (up gas, down brake, sides steer), or a plain
  // steering slider when the player prefers pedals.
  const REACH = 52;
  const show = (x = 0, y = 0) => { knob.style.transform = `translate(${x}px, ${y}px)`; };
  // Dead zone in the middle, full value before the rim so diagonals reach both.
  const axis = (v, full) => { const a = Math.abs(v); return a < 0.14 ? 0 : Math.sign(v) * Math.min(1, (a - 0.14) / (full - 0.14)); };
  const move = e => {
    if (e.pointerId !== id) return;
    if (api.stick) {
      const dx = e.clientX - x0, dy = e.clientY - y0, k = Math.min(1, REACH / (Math.hypot(dx, dy) || 1));
      steer = clamp(axis(dx * k / REACH, 0.8) * api.sensitivity, -1, 1); push = -axis(dy * k / REACH, 0.6);
      show(dx * k, dy * k); return;
    }
    const d = (e.clientX - x0) / 58 * api.sensitivity; steer = Math.abs(d) < 0.08 ? 0 : clamp(d, -1, 1); show(steer * 46);
  };
  pad.addEventListener('pointerdown', e => {
    if (id !== null) return;
    id = e.pointerId; pad.setPointerCapture(id);
    // Press where the arrows are and it steers at once; slide for finer control.
    const b = pad.querySelector('div').getBoundingClientRect(); x0 = b.left + b.width / 2; y0 = b.top + b.height / 2;
    if (Math.abs(e.clientX - x0) > b.width / 2 || (api.stick && Math.abs(e.clientY - y0) > b.height / 2)) { x0 = e.clientX; y0 = e.clientY; }
    move(e);
  });
  pad.addEventListener('pointermove', move);
  const end = e => { if (e.pointerId === id) { id = null; steer = push = 0; show(); } };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);

  const buttons = [...root.querySelectorAll('[data-pedal]')];
  for (const b of buttons) {
    const name = b.dataset.pedal, lever = b.classList.contains('lever');
    // Levers are analogue: a light touch near the bottom, everything near the top.
    const set = v => {
      if (name === 'gas') { if (v) lastGas = v; else if (held.gas) gasUp = performance.now(); }
      held[name] = v; b.classList.toggle('on', !!v); if (lever) b.style.setProperty('--v', v);
    };
    const level = e => { if (!lever) return 1; const r = b.getBoundingClientRect(); return clamp((r.bottom - e.clientY) / (r.height * 0.6), 0.2, 1); };
    b.addEventListener('pointerdown', e => {
      // Rolling the thumb from Gas to Drift keeps the throttle where it was.
      held.carry = name === 'drift' && !held.gas && performance.now() - gasUp < 450 ? lastGas : 0;
      b.setPointerCapture(e.pointerId); set(level(e));
    });
    b.addEventListener('pointermove', e => { if (held[name] && b.hasPointerCapture(e.pointerId)) set(level(e)); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(0));
  }
  addEventListener('contextmenu', e => e.preventDefault());

  const api = {
    sensitivity: 1, stick: true,
    clear() {
      for (const k in keys) keys[k] = 0;
      for (const k in held) held[k] = 0;
      for (const b of buttons) { b.classList.remove('on'); b.style.setProperty('--v', 0); }
      steer = push = 0; id = null; gasUp = -1e9; show();
    },
    read(autoGas) {
      const g = navigator.getGamepads?.()?.[0], b = i => g?.buttons[i]?.value || 0, ax = g && Math.abs(g.axes[0]) > 0.12 ? g.axes[0] : 0;
      const any = (name, ...pads) => Math.max(held[name] || 0, keys[name] || 0, ...pads.map(b));
      const brake = Math.max(-push, any('brake', 6, 1)), drift = any('drift', 5);
      return {
        steer: steer || ax || (keys.r || 0) - (keys.l || 0), brake,
        gas: brake ? 0 : autoGas ? 1 : Math.max(push, any('gas', 7, 0), held.drift ? held.carry || 0 : 0),
        drift: drift > 0, boost: any('boost', 2) > 0, horn: any('horn', 3) > 0, look: any('look', 4) > 0, hop: any('hop', 12, 11) > 0,
      };
    },
  };
  return api;
}
