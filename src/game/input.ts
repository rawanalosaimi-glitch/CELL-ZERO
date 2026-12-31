/**
 * Mouse and keyboard, or two thumbs.
 * Mouse: the cursor is the reticle, so nothing captures the pointer and it works inside any page.
 * Touch: a stick moves the ship, dragging anywhere else turns the view, and only the FIRE button fires.
 */
import { WEAPONS } from '../sim/weapons';
import { IDLE, type Input, type State } from '../sim/types';
import { TOUCH, type TouchSettings } from './settings';

const TAN = Math.tan(((62 / 2) * Math.PI) / 180);
/** How far the view can turn, as tangents. Tumors always come from ahead, so there is nothing to see behind. */
export const TURN = { x: 0.85, y: 0.5 };
const DOUBLE_TAP = 300,
  TAP = 14;
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export type Button = 'fire' | 'swap' | 'vision' | 'pause' | 'deeper' | 'nearer';
type Finger = { role: 'stick' | 'look' | 'fire'; x: number; y: number };

export class Controls {
  touch = false;
  assist = true;
  active = false;
  set: TouchSettings = { ...TOUCH };
  /** Mouse reticle on the screen, -1 to 1. */
  x = 0;
  y = 0.05;
  /** View direction with touch, as tangents. */
  lx = 0;
  ly = 0;
  /** The stick: where it is drawn, and how far it is pushed. */
  stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
  private fingers = new Map<number, Finger>();
  private keys = new Set<string>();
  private mouse = false;
  /** Ticks for which a quick tap is still remembered, so a tap during a short cooldown is not lost. */
  private tapped = 0;
  private focus = false;
  private dash = false;
  private vision = false;
  private swap = 0;
  private weapon: Input['weapon'] = -1;
  private wheel = 0;
  private stickTap = -1e9;
  onPause = () => {};
  onTouch = () => {};

  constructor(el: HTMLElement) {
    const aim = (e: PointerEvent) => {
      this.x = (e.clientX / innerWidth) * 2 - 1;
      this.y = 1 - (e.clientY / innerHeight) * 2;
    };
    el.addEventListener('pointerdown', e => {
      if (!this.active) return;
      e.preventDefault();
      if (e.pointerType === 'touch') return this.finger(e);
      aim(e);
      if (e.button === 0) {
        this.mouse = true;
        this.tapped = TAP;
      }
      if (e.button === 2) this.focus = true;
    });
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') this.move(e);
      else aim(e);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'touch') this.lift(e.pointerId);
      else {
        if (e.button === 0) this.mouse = false;
        if (e.button === 2) this.focus = false;
      }
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    // During play the page must not scroll, zoom, select text or open a menu.
    const block = (e: Event) => {
      if (this.active) e.preventDefault();
    };
    for (const n of ['contextmenu', 'selectstart', 'dblclick', 'gesturestart', 'touchmove'])
      document.addEventListener(n, block, { passive: false });
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener(
      'wheel',
      e => {
        if (!this.active) return;
        e.preventDefault();
        this.wheel += e.deltaY < 0 ? 1 : -1;
      },
      { passive: false },
    );
    addEventListener('keydown', e => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) this.onPause();
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.tapped = TAP;
      if (e.code.startsWith('Shift')) this.dash = true;
      if (e.code === 'KeyE' || e.code === 'KeyQ') this.vision = true;
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= 4) this.weapon = (n - 1) as 0;
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.release();
      if (this.active) this.onPause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.active) this.onPause();
    });
  }

  /** Connects an on-screen button. The FIRE button also turns the view while it is held, so one thumb can do both. */
  bind(button: HTMLElement, name: Button) {
    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.active) return;
      if (e.pointerType === 'touch') this.touched();
      if (name === 'fire') {
        this.tapped = TAP;
        this.fingers.set(e.pointerId, { role: 'fire', x: e.clientX, y: e.clientY });
      }
      if (name === 'swap') this.swap++;
      if (name === 'vision') this.vision = true;
      if (name === 'deeper') this.wheel = 1;
      if (name === 'nearer') this.wheel = -1;
    });
    // Pause waits for the finger to lift, so the menu under it is not pressed by the same tap.
    if (name === 'pause') button.addEventListener('click', () => this.active && this.onPause());
    button.addEventListener('touchstart', e => name !== 'pause' && e.preventDefault(), { passive: false });
  }
  private touched() {
    if (this.touch) return;
    this.touch = true;
    this.onTouch();
  }
  private finger(e: PointerEvent) {
    this.touched();
    const side = this.set.lefty ? innerWidth - e.clientX : e.clientX,
      taken = [...this.fingers.values()].some(f => f.role === 'stick');
    if (!taken && side < innerWidth * 0.42 && e.clientY > innerHeight * 0.3) {
      this.fingers.set(e.pointerId, { role: 'stick', x: e.clientX, y: e.clientY });
      this.stick = { on: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      if (e.timeStamp - this.stickTap < DOUBLE_TAP) this.dash = true;
      this.stickTap = e.timeStamp;
    } else this.fingers.set(e.pointerId, { role: 'look', x: e.clientX, y: e.clientY });
  }
  private move(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y;
    if (f.role === 'stick') {
      const reach = this.reach(),
        d = Math.hypot(dx, dy),
        k = Math.min(1, reach / Math.max(1, d));
      this.stick.dx = (dx * k) / reach;
      this.stick.dy = (dy * k) / reach;
      return;
    }
    // Slows down a little while something is under the reticle, if aim assist is on.
    const k = ((TAN * 3.8) / Math.min(innerWidth, innerHeight)) * this.set.look * (this.assist && this.locked ? 0.6 : 1);
    this.lx = clamp(this.lx + dx * k, TURN.x);
    this.ly = clamp(this.ly - dy * k, TURN.y);
    f.x = e.clientX;
    f.y = e.clientY;
  }
  private locked = false;
  private reach() {
    return (58 * this.set.size) / this.set.stick;
  }
  private lift(id: number) {
    const f = this.fingers.get(id);
    if (f?.role === 'stick') this.stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
    this.fingers.delete(id);
  }
  /** Every finger, key and button up. Used when play stops. */
  release() {
    this.fingers.clear();
    this.keys.clear();
    this.tapped = 0;
    this.mouse = this.focus = this.dash = this.vision = false;
    this.stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
    this.wheel = this.swap = 0;
    this.weapon = -1;
  }
  /** Reticle and view back to the middle. */
  centre() {
    this.x = this.lx = this.ly = 0;
    this.y = 0.05;
  }
  pick(w: number) {
    this.weapon = w as 0;
  }
  firing() {
    return this.mouse || this.keys.has('Space') || [...this.fingers.values()].some(f => f.role === 'fire');
  }
  /** One tick of input. Firing needs the fire button, key or mouse button; nothing here fires by itself. */
  sample(s: State): Input {
    this.locked = s.lock >= 0;
    const tap = this.tapped > 0 && s.cd <= 1;
    this.tapped = tap ? 0 : Math.max(0, this.tapped - 1);
    const k = (...c: string[]) => c.some(x => this.keys.has(x)),
      a = innerWidth / innerHeight,
      focus = this.focus || k('KeyF'),
      dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.round(v * 100) / 100),
      keyX = Number(k('KeyD', 'ArrowRight')) - Number(k('KeyA', 'ArrowLeft')),
      keyY = Number(k('KeyW', 'ArrowUp')) - Number(k('KeyS', 'ArrowDown')),
      i: Input = {
        ...IDLE,
        ax: Math.round((this.touch ? this.lx : this.x * TAN * a) * 1000),
        ay: Math.round((this.touch ? this.ly : this.y * TAN) * 1000),
        mx: keyX || dead(this.stick.dx),
        my: keyY || dead(-this.stick.dy),
        fire: this.firing() || tap,
        focus,
        dash: this.dash,
        weapon: this.weapon,
        assist: this.assist,
        vision: this.vision,
        stick: this.touch,
      };
    const cycle = (n: number) => (((s.weapon + n) % s.unlocked) + s.unlocked) % s.unlocked;
    if (this.swap) i.weapon = cycle(this.swap) as 0;
    if (this.wheel) {
      const w = Math.sign(this.wheel);
      if (focus || s.vision > 0) i.wheel = w;
      else i.weapon = cycle(-w) as 0;
    }
    this.dash = this.vision = false;
    this.wheel = this.swap = 0;
    this.weapon = -1;
    return i;
  }
  /** A short buzz, where the phone has one and the player wants it. */
  buzz(ms: number) {
    if (this.touch && this.set.haptics && 'vibrate' in navigator)
      try {
        navigator.vibrate(ms);
      } catch {
        /* some embedded pages do not allow it */
      }
  }
}
/** 0 to 1: how ready the current weapon is, or how charged. */
export const readiness = (s: State) => {
  const w = WEAPONS[s.weapon];
  return w.charge ? s.charge / w.charge : 1 - Math.max(0, s.cd) / w.cooldown;
};
