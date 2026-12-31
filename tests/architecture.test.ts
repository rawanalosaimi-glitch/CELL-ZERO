import { MOOD } from '../src/audio/audio';
import { ARENA, CAMPAIGN, FLIGHT_SCHOOL, stageOf, TEST_RANGE } from '../src/content/campaign';
import { LOOKS, ORGANS } from '../src/render/looks';
import { SQUAD } from '../src/sim/squad';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { dcos, dexp, dsin } from '../src/sim/math';

const files = [
  ...readdirSync('src/sim').map(f => `src/sim/${f}`),
  ...readdirSync('src/content').map(f => `src/content/${f}`),
  'src/game/challenge.ts',
  'src/game/tape.ts',
].map(f => [f, readFileSync(f, 'utf8')] as const);
it('the rules import only other rules and level data', () => {
  for (const [f, src] of files)
    for (const m of src.matchAll(/from '([^']+)'/g)) expect(m[1], f).toMatch(/^(\.\/[a-zA-Z]+|\.\.\/(content|sim)\/[a-zA-Z]+)$/);
});
it('the rules use no clock, randomness or browser-dependent maths', () => {
  for (const [f, src] of files) {
    if (f.endsWith('bot.ts')) continue;
    const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    expect(code, f).not.toMatch(/Math\.(random|sin|cos|tan|exp|log|pow|atan2?|hypot)\b|Date\.|performance\.|document\.|window\.|\*\*/);
  }
});
it('drawing code never writes to the state', () => {
  const v = readFileSync('src/render/view.ts', 'utf8');
  expect(v).not.toMatch(/\bs\.(score|ship|foes|cells|boss|chain|tissue|energy|dose|goal)(\.\w+)*\s*(=[^=]|\+=|-=)/);
});
it('replacement maths is accurate', () => {
  for (let x = -50; x < 50; x += 0.37) {
    expect(dsin(x)).toBeCloseTo(Math.sin(x), 8);
    expect(dcos(x)).toBeCloseTo(Math.cos(x), 8);
  }
  for (let x = -30; x < 5; x += 0.31) expect(dexp(x) / Math.exp(x)).toBeCloseTo(1, 9);
});
it('oxygen appears only in the hypoxia model, never as a power-up', () => {
  for (const f of [
    'src/main.ts',
    'src/ui/screens.ts',
    'index.html',
    ...readdirSync('src/content')
      .filter(x => x !== 'medical.ts')
      .map(x => `src/content/${x}`),
    ...readdirSync('src/sim')
      .filter(x => !/beamModel|weapons/.test(x))
      .map(x => `src/sim/${x}`),
  ])
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/oxygen/i);
});
it('every place has its own light, colors, music and boss lines', () => {
  const all = [...CAMPAIGN, ...[ARENA, FLIGHT_SCHOOL, TEST_RANGE, SQUAD].map(stageOf)].flatMap(c => (c.level ? [c] : []));
  expect(all.length).toBeGreaterThan(6);
  for (const { level: L } of all) {
    expect(Object.keys(MOOD), L!.id).toContain(L!.id);
    for (const sec of L!.sections) expect(LOOKS[sec.look], `${L!.id} ${sec.name}`).toBeDefined();
    if (L!.id !== 'school' && L!.id !== 'range') expect(Object.keys(ORGANS), L!.id).toContain(L!.id);
  }
});
