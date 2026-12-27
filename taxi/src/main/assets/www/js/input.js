// Touch, keyboard and gamepad folded into one input object.
export function createInput(root) {
  const keys = {}, held = { gas: 0, brake: 0, drift: 0, boost: 0 };
  const pad = root.querySelector('#steer'), knob = pad.querySelector('i');
  let steer = 0, id = null, x0 = 0;
  const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost' };
  addEventListener('keydown', e => { if (KEY[e.code]) { keys[KEY[e.code]] = 1; if (document.body.dataset.state === 'play') e.preventDefault(); } });
  addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0; });
  const show = () => { knob.style.transform = `translateX(${steer * 46}px)`; };
  pad.addEventListener('pointerdown', e => {
    id = e.pointerId; pad.setPointerCapture(id);
    // Press where the arrows are and it steers at once; slide for finer control.
    const b = pad.querySelector('div').getBoundingClientRect(); x0 = b.left + b.width / 2;
    if (Math.abs(e.clientX - x0) > b.width / 2) x0 = e.clientX;
    move(e);
  });
  const move = e => { if (e.pointerId === id) { const d = (e.clientX - x0) / 58; steer = Math.max(-1, Math.min(1, Math.abs(d) < 0.08 ? 0 : d)); show(); } };
  pad.addEventListener('pointermove', move);
  const end = e => { if (e.pointerId === id) { id = null; steer = 0; show(); } };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);
  for (const b of root.querySelectorAll('[data-pedal]')) {
    const set = v => e => { held[b.dataset.pedal] = v; b.classList.toggle('on', !!v); if (v) b.setPointerCapture(e.pointerId); };
    b.addEventListener('pointerdown', set(1));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(0));
  }
  addEventListener('contextmenu', e => e.preventDefault());
  return {
    clear() { for (const k in keys) keys[k] = 0; for (const k in held) held[k] = 0; steer = 0; id = null; show(); },
    read(autoGas) {
      const g = navigator.getGamepads?.()?.[0], b = i => g?.buttons[i]?.pressed, ax = g && Math.abs(g.axes[0]) > 0.12 ? g.axes[0] : 0;
      const brake = held.brake || keys.brake || b(6) || b(1);
      return {
        steer: steer || ax || (keys.r || 0) - (keys.l || 0), brake: !!brake,
        gas: !brake && (autoGas || !!(held.gas || keys.gas || b(7) || b(0))),
        drift: !!(held.drift || keys.drift || b(5)), boost: !!(held.boost || keys.boost || b(2)),
      };
    },
  };
}
