/** Scripted test pilot (ordinary code, not AI). `skill` 0..1 sets reaction, aim error and whether it picks the right weapon. */
import { dcos, dsin } from './math';
import { seen, targetable } from './step';
import { rand, rng } from './rng';
import { IDLE, type Input, type State } from './types';

export function createBot(skill = 1, seed = 5, only = -1) {
  const r = rng(seed);
  let tx = 0,
    ty = 0,
    hold = 0,
    target = -1;
  return (s: State): Input => {
    const p = s.ship,
      i: Input = { ...IDLE };
    if (--hold <= 0 || !s.foes.some(f => f.id === target && targetable(s, f))) {
      hold = 14 + Math.floor((1 - skill) * 40);
      let best = 1e9;
      target = -1;
      for (const f of s.foes) {
        if (!targetable(s, f)) continue;
        const [x, y, d] = seen(s, f.x, f.y, f.z);
        if (Math.abs(x) > 1 || Math.abs(y) > 0.58) continue;
        const c =
          d * 0.6 +
          Math.abs(x - s.ax) * 30 +
          Math.abs(y - s.ay) * 30 +
          (f.type === 'clot' ? 60 : 0) +
          (f.type === 'echo' ? 30 : 0) +
          (f.type === 'core' && (s.boss!.kind === 'rampart' || s.boss!.kind === 'gemini') && s.boss!.open < 0.35 ? 60 : 0) -
          (f.type === 'seed' ? 18 : 0) +
          (f.type === 'node' && blocked(s, f.x, f.y, f.z) ? 15 : 0);
        if (c < best) {
          best = c;
          target = f.id;
        }
      }
    }
    const f = s.foes.find(o => o.id === target);
    let gx = 0,
      gy = 0;
    if (f) {
      const [x, y] = seen(s, f.x, f.y, f.z),
        e = (1 - skill) * 0.09;
      gx = x + (rand(r) - 0.5) * e;
      gy = y + (rand(r) - 0.5) * e;
    } else {
      const o = s.pickups.find(k => k.z > p.z + 6);
      if (o) {
        gx = o.x / 14;
        gy = o.y / 14;
      }
    }
    const q = 0.1 + 0.16 * skill;
    tx += (gx - tx) * q;
    ty += (gy - ty) * q;
    i.ax = Math.round(tx * 1000);
    i.ay = Math.round(ty * 1000);
    if (f && s.lock >= 0) {
      const l = s.foes.find(o => o.id === s.lock) ?? f,
        near = s.foes.filter(o => o.hp > 0 && o.z - p.z < 33 && o.z > p.z).length;
      if (only >= 0) i.weapon = only as Input['weapon'];
      else if (rand(r) < 0.05 + skill * 0.4) {
        const b = blocked(s, l.x, l.y, l.z);
        i.weapon = (
          l.shield && s.unlocked > 3
            ? 3
            : b && s.unlocked > 2
              ? 2
              : near >= 4 && s.unlocked > 1
                ? 1
                : l.type === 'node' && s.unlocked > 2
                  ? 2
                  : l.type === 'core' && s.unlocked > 2
                    ? 2
                    : 0
        ) as Input['weapon'];
        if (i.weapon === 1 && l.z - p.z > 34) i.weapon = 0;
        if (i.weapon === s.weapon) i.weapon = -1;
      }
      if (skill > 0.6 && blocked(s, l.x, l.y, l.z) && s.weapon !== 2 && s.unlocked > 2 && only < 0) i.fire = false;
      else i.fire = !(l.type === 'core' && s.boss!.open < 0.35 && skill > 0.3);
    }
    // holding the short-range gun while the target is far: change it
    if (f && s.lock < 0 && s.weapon === 1 && only < 0 && f.z - p.z > 34) i.weapon = 0;
    // dodge: look at what will cross the ship plane soon
    let ex = 0,
      ey = 0;
    const push = (x: number, y: number, R: number) => {
      const dx = p.x - x,
        dy = p.y - y,
        d = Math.sqrt(dx * dx + dy * dy);
      if (d < R) {
        ex += (d < 0.05 ? 1 : dx / d) * (R - d);
        ey += (d < 0.05 ? 0 : dy / d) * (R - d);
      }
    };
    const see = 0.35 + skill * 0.5,
      sees = (id: number) => (id * 0.618) % 1 < 0.35 + 0.65 * skill;
    for (const o of s.orbs) {
      if (!sees(o.id)) continue;
      const t = (o.z - p.z) / Math.max(1, s.speed - o.vz);
      if (t > 0 && t < see) push(o.x + o.vx * t, o.y + o.vy * t, 2.6);
    }
    for (const o of s.foes)
      if (sees(o.id) && (o.mode === 'lunge' || o.mode === 'snake' || o.type === 'clot')) {
        const t = (o.z - p.z) / (o.mode === 'lunge' ? 46 : o.mode === 'snake' ? 13 : Math.max(5, s.speed));
        if (t > 0 && t < see + 0.2) push(o.mode === 'lunge' ? o.x + o.ax * t : o.x, o.mode === 'lunge' ? o.y + o.ay * t : o.y, o.r + 2);
      }
    for (const b of s.bands)
      if (b.axis !== 'spoke' && sees(b.id) && b.t < 0.3 && b.t > -0.2 - see) {
        const d = (b.axis === 'x' ? p.x : p.y) - b.pos;
        if (Math.abs(d) < b.half + 1) {
          const lim = b.axis === 'x' ? 14 : 8.5,
            dir = d >= 0 ? (b.pos + b.half + 1 > lim ? -1 : 1) : b.pos - b.half - 1 < -lim ? 1 : -1;
          if (b.axis === 'x') ex = dir * 9;
          else ey = dir * 9;
        }
      }
    const away = (nx: number, ny: number, d: number, clear: number) => {
      if (Math.abs(d) < clear) {
        const m = (d >= 0 ? 1 : -1) * 9;
        ex = nx * m;
        ey = ny * m;
      }
    };
    for (const b of s.bands)
      if (b.axis === 'spoke' && sees(b.id)) {
        const a = b.pos + (b.t > 0 ? b.spin * 0.25 : 0),
          nx = dsin(a),
          ny = -dcos(a);
        away(nx, ny, p.x * nx + (p.y - 1) * ny, 2.6);
      }
    for (const b of s.bars) {
      const t = (b.z - p.z) / s.speed;
      if (t > 0 && t < 1.1 && sees(b.id)) {
        const a = b.ang + b.spin * t,
          nx = dsin(a),
          ny = -dcos(a);
        away(nx, ny, p.x * nx + p.y * ny - b.off, b.half + 2);
      }
    }
    for (const v of s.valves) {
      if (!sees(v.id)) continue;
      const t = (v.z - p.z) / s.speed;
      if (t > 0 && t < 1.6) {
        const dx = v.hx - p.x,
          dy = v.hy - p.y;
        if (Math.sqrt(dx * dx + dy * dy) > v.hr * 0.4) {
          ex = dx;
          ey = dy;
        }
        if (skill > 0.5 && t < 0.12 && Math.sqrt(dx * dx + dy * dy) > v.hr) i.dash = true;
      }
    }
    if (Math.abs(ex) > 0.35) i.mx = ex > 0 ? 1 : -1;
    if (Math.abs(ey) > 0.35) i.my = ey > 0 ? 1 : -1;
    return i;
  };
}
/** Flies in a squad: like the others, but goes to a fallen teammate first. Used by tests only, never shown as a player. */
export function wingman(skill: number, seed: number) {
  const b = createBot(skill, seed);
  return (s: State): Input => {
    const i = b(s),
      fallen = s.crew?.find(m => m.ship.down);
    if (!fallen || skill < 0.3) return i;
    const dx = fallen.ship.x - s.ship.x,
      dy = fallen.ship.y - s.ship.y;
    return { ...i, mx: Math.max(-1, Math.min(1, Math.round(dx * 40) / 100)), my: Math.max(-1, Math.min(1, Math.round(dy * 40) / 100)) };
  };
}
/** Waits for a clear line and a hit on the center. */
export function careful(seed: number, only = -1) {
  const b = createBot(1, seed, only);
  return (s: State): Input => {
    const i = b(s),
      f = s.foes.find(o => o.id === s.lock);
    return { ...i, fire: i.fire && !!f && !blocked(s, f.x, f.y, f.z) && (s.lockCrit || f.type === 'core') };
  };
}
/** The three practice rivals of Radiation Duel. Measured with `npm run duel`. */
export const PILOTS: { name: string; fly: (seed: number) => (s: State) => Input }[] = [
  {
    name: 'Rookie', // slow, often hesitates, and shoots through healthy cells
    fly: seed => {
      const b = createBot(0.2, seed);
      return s => {
        const i = b(s);
        return { ...i, fire: i.fire && s.tick % 150 < 60 };
      };
    },
  },
  { name: 'Veteran', fly: seed => createBot(0.7, seed) },
  { name: 'Ace', fly: seed => careful(seed) },
];
/** Is a healthy cell in the way? */
export function blocked(s: State, x: number, y: number, z: number): boolean {
  const p = s.ship,
    L = z - p.z;
  return s.cells.some(c => {
    const t = (c.z - p.z) / L;
    if (t <= 0 || c.hp <= 0) return false;
    return (p.x + (x - p.x) * t - c.x) ** 2 + (p.y + (y - p.y) * t - c.y) ** 2 < (c.r + 0.6) ** 2;
  });
}
