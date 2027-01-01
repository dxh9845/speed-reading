// Touch stick and buttons, keyboard, mouse and gamepad, folded into one state object.
export class Input {
  constructor(zone, stick, knob) {
    Object.assign(this, { x: 0, y: 0, lookX: 0, lookY: 0, jump: false, sneak: false, pressed: new Set(), keys: new Set(), sens: 1, touch: false, lastLook: 0, pad: [] });
    Object.assign(this, { scheme: 'buttons', lookOnly: false, airborne: false, soft: false, tilt: 0 });
    const R = 48, SLOP = 12, TAP = 260;
    const live = new Map(); // pointer id -> what that finger is doing
    const has = (role) => [...live.values()].some((f) => f.role === role);
    const look = (f, e) => {
      this.lookX += (e.clientX - f.x) * 0.0062 * this.sens; this.lookY += (e.clientY - f.y) * 0.0045 * this.sens;
      f.x = e.clientX; f.y = e.clientY; this.lastLook = performance.now();
    };
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.touch = true;
      const thumb = this.scheme === 'thumb', left = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45;
      const role = !this.lookOnly && !has('move') && (thumb || left) ? 'move' : 'look';
      if (role === 'look' && !thumb && has('look')) return;
      const f = { role, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: false };
      live.set(e.pointerId, f);
      // In mid-air there's no time to tell a tap from a hold, so act on contact: double jump, then glide.
      if (role === 'look' && this.scheme !== 'buttons' && !this.lookOnly && this.airborne) { this.press('jump'); f.jumping = true; }
      if (role === 'move' && !thumb) showStick(f);
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture */ }
    });
    const showStick = (f) => { stick.style.cssText = `left:${f.x}px;top:${f.y}px`; stick.classList.add('on'); };
    zone.addEventListener('pointermove', (e) => {
      const f = live.get(e.pointerId); if (!f) return;
      if (!f.far && Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > SLOP) { f.far = true; if (f.role === 'move' && this.scheme === 'thumb') showStick(f); }
      if (f.role === 'look') { if (f.far || this.scheme === 'buttons') look(f, e); return; }
      if (!f.far && this.scheme === 'thumb') return;
      let dx = e.clientX - f.x, dy = e.clientY - f.y; const d = Math.hypot(dx, dy);
      // The base trails the thumb, so reversing direction is always quick.
      if (d > R) { f.x += dx * (1 - R / d); f.y += dy * (1 - R / d); dx *= R / d; dy *= R / d; stick.style.left = f.x + 'px'; stick.style.top = f.y + 'px'; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const m = Math.min(1, d / R); this.tilt = m;
      let g = m < 0.18 ? 0 : Math.min(1, m * 1.3);
      // Without a Sneak button, a gentle push sneaks and a firm one runs.
      if (this.scheme !== 'buttons') { this.soft = m >= 0.18 && m < (this.soft ? 0.72 : 0.6); if (g) g = 1; }
      const l = Math.hypot(dx, dy) || 1; this.tx = (dx / l) * g; this.ty = (-dy / l) * g;
      stick.classList.toggle('soft', this.soft);
    });
    const up = (e) => {
      const f = live.get(e.pointerId); if (!f) return;
      live.delete(e.pointerId);
      const tap = e.type === 'pointerup' && !f.far && performance.now() - f.t < TAP && !this.lookOnly;
      if (f.role === 'move') { this.tx = this.ty = 0; this.soft = false; stick.classList.remove('on', 'soft'); knob.style.transform = ''; }
      // A quick flick is a dodge roll in that direction. The game ignores it unless there's danger.
      const dx = e.clientX - f.sx, dy = e.clientY - f.sy, dl = Math.hypot(dx, dy);
      if (this.scheme !== 'buttons' && !this.lookOnly && f.far && dl > 45 && performance.now() - f.t < 200) { this.flick = [dx / dl, -dy / dl]; this.pressed.add('dodge'); }
      if (f.jumping) this.jump = false;
      else if (tap && this.scheme === 'thumb') this.pressed.add('smart');
      else if (tap && this.scheme === 'swipe' && f.role === 'look') this.pressed.add('jump');
    };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    this.dropAll = () => { live.clear(); this.tx = this.ty = 0; this.soft = false; stick.classList.remove('on', 'soft'); knob.style.transform = ''; };

    const KEYS = { Space: 'jump', KeyF: 'attack', KeyJ: 'attack', KeyE: 'action', KeyQ: 'smoke', KeyR: 'toss', KeyX: 'dodge', ShiftLeft: 'sneak', KeyC: 'sneak', Escape: 'pause', KeyP: 'pause', Enter: 'next' };
    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey) return;
      this.keys.add(e.code); const a = KEYS[e.code]; if (a) this.press(a);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') this.jump = false; });
    addEventListener('blur', () => this.clear());
    for (const b of document.querySelectorAll('[data-btn]')) {
      let f = null;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); this.press(b.dataset.btn); b.classList.add('down'); f = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      });
      // A thumb resting on a button can still slide to turn the camera, without letting go of a glide.
      b.addEventListener('pointermove', (e) => { if (f?.id !== e.pointerId) return; if (!f.far && Math.hypot(e.clientX - f.x, e.clientY - f.y) < SLOP) return; if (!f.far) { f.far = true; f.x = e.clientX; f.y = e.clientY; } look(f, e); });
      for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { f = null; b.classList.remove('down'); if (b.dataset.btn === 'jump') this.jump = false; });
    }
  }
  setScheme(s) { this.scheme = s; this.sneak = false; this.clear(); }
  press(a) { if (a === 'sneak' && this.danger) a = 'dodge'; this.pressed.add(a); if (a === 'jump') this.jump = true; if (a === 'sneak') this.sneak = !this.sneak; }
  take(a) { return this.pressed.delete(a); }
  clear() { this.keys.clear(); this.pressed.clear(); this.jump = false; this.dropAll?.(); }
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
      ['jump', 'sneak', 'attack', 'action', 'dodge', 'smoke', 'toss', null, null, 'pause'].forEach((a, i) => {
        const d = pad.buttons[i]?.pressed; if (!a) return;
        if (d && !this.pad[i]) { this.press(a); if (i === 0) this.press('next'); } else if (!d && this.pad[i] && a === 'jump') this.jump = false;
        this.pad[i] = d;
      });
    }
    const m = Math.hypot(x, y); this.x = m > 1 ? x / m : x; this.y = m > 1 ? y / m : y;
  }
}
