// Touch stick and buttons, keyboard, mouse and gamepad, folded into one state object.
export class Input {
  constructor(zone, stick, knob) {
    Object.assign(this, { x: 0, y: 0, lookX: 0, lookY: 0, jump: false, sneak: false, pressed: new Set(), keys: new Set(), sens: 1, touch: false, lastLook: 0, pad: [] });
    let move = null, look = null;
    const R = 56;
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.touch = true;
      if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && !move) {
        move = { id: e.pointerId, x: e.clientX, y: e.clientY };
        stick.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`; stick.classList.add('on');
      } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture */ }
    });
    zone.addEventListener('pointermove', (e) => {
      if (move?.id === e.pointerId) {
        let dx = e.clientX - move.x, dy = e.clientY - move.y; const d = Math.hypot(dx, dy);
        // The base trails the thumb, so reversing direction is always quick.
        if (d > R) { move.x += dx * (1 - R / d); move.y += dy * (1 - R / d); dx *= R / d; dy *= R / d; stick.style.left = move.x + 'px'; stick.style.top = move.y + 'px'; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        const m = Math.min(1, d / R), q = m < 0.18 ? 0 : 1 / Math.max(d, 1);
        const g = Math.min(1, m * 1.25);
        this.tx = (e.clientX - move.x) * q * g; this.ty = -(e.clientY - move.y) * q * g;
      } else if (look?.id === e.pointerId) {
        this.lookX += (e.clientX - look.x) * 0.0062 * this.sens; this.lookY += (e.clientY - look.y) * 0.0045 * this.sens;
        look.x = e.clientX; look.y = e.clientY; this.lastLook = performance.now();
      }
    });
    const up = (e) => {
      if (move?.id === e.pointerId) { move = null; this.tx = this.ty = 0; stick.classList.remove('on'); knob.style.transform = ''; }
      if (look?.id === e.pointerId) look = null;
    };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());

    const KEYS = { Space: 'jump', KeyF: 'attack', KeyJ: 'attack', KeyE: 'action', KeyQ: 'smoke', ShiftLeft: 'sneak', KeyC: 'sneak', Escape: 'pause', KeyP: 'pause', Enter: 'next' };
    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey) return;
      this.keys.add(e.code); const a = KEYS[e.code]; if (a) this.press(a);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') this.jump = false; });
    addEventListener('blur', () => this.clear());
    for (const b of document.querySelectorAll('[data-btn]')) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(b.dataset.btn); b.classList.add('down'); });
      for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { b.classList.remove('down'); if (b.dataset.btn === 'jump') this.jump = false; });
    }
  }
  press(a) { this.pressed.add(a); if (a === 'jump') this.jump = true; if (a === 'sneak') this.sneak = !this.sneak; }
  take(a) { return this.pressed.delete(a); }
  clear() { this.keys.clear(); this.pressed.clear(); this.jump = false; }
  poll(dt) {
    const k = (...c) => (c.some((q) => this.keys.has(q)) ? 1 : 0);
    let x = (this.tx || 0) + k('KeyD') - k('KeyA'), y = (this.ty || 0) + k('KeyW') - k('KeyS');
    const lx = k('ArrowRight') - k('ArrowLeft'), ly = k('ArrowDown') - k('ArrowUp');
    if (lx || ly) { this.lookX += lx * dt * 2.4; this.lookY += ly * dt * 1.6; this.lastLook = performance.now(); }
    const pad = navigator.getGamepads && [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard');
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      x += dz(pad.axes[0]); y -= dz(pad.axes[1]);
      const px = dz(pad.axes[2]), py = dz(pad.axes[3]);
      if (px || py) { this.lookX += px * dt * 3 * this.sens; this.lookY += py * dt * 2 * this.sens; this.lastLook = performance.now(); }
      ['jump', 'sneak', 'attack', 'action', null, 'smoke', null, null, null, 'pause'].forEach((a, i) => {
        const d = pad.buttons[i]?.pressed; if (!a) return;
        if (d && !this.pad[i]) { this.press(a); if (i === 0) this.press('next'); } else if (!d && this.pad[i] && a === 'jump') this.jump = false;
        this.pad[i] = d;
      });
    }
    const m = Math.hypot(x, y); this.x = m > 1 ? x / m : x; this.y = m > 1 ? y / m : y;
  }
}
