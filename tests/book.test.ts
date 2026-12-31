/** The online records, on an ordinary SQLite database. The same code runs inside Cloudflare's. */
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { Book, hash, type Sql } from '../online/book';
import { newKey } from '../src/game/names';

const NOW = Date.UTC(2026, 11, 30, 12);
const open = () => {
  const db = new DatabaseSync(':memory:');
  return new Book(((q, ...v) => db.prepare(q).all(...v)) as Sql);
};
const crew = async (b: Book, ...names: string[]) => Promise.all(names.map(async n => (await b.enter(newKey(), n, 1, NOW)).id));

it('a device makes a guest once and is known again afterwards', async () => {
  const b = open(),
    key = newKey(),
    { id, made } = await b.enter(key, '  Noor <b>  ', 3, NOW);
  expect(made).toBe(true);
  expect(id).toMatch(/^[2-9A-Z]{8}$/);
  expect(b.pilot(id)).toMatchObject({ name: 'Noor b', avatar: 3, duel: 1000 });
  expect(await b.enter(key, 'x', 0, NOW)).toEqual({ id, made: false });
  expect(await b.whois(newKey())).toBeNull();
  await expect(b.enter("' OR 1=1 --", 'x', 0, NOW)).rejects.toThrow('bad key');
});
it('friends: ask, accept, remove, block and report', async () => {
  const b = open(),
    [a, c] = await crew(b, 'Noor', 'Sami');
  expect(() => b.befriend(a, a)).toThrow('own player ID');
  expect(() => b.befriend(a, 'NOBODY22')).toThrow('no such pilot');
  expect(b.befriend(a, c)).toBe('asked');
  expect(b.friends(c).asked.map(f => f.name)).toEqual(['Noor']);
  expect(b.areFriends(a, c)).toBe(false);
  expect(b.befriend(c, a)).toBe('friend');
  expect([b.areFriends(a, c), b.areFriends(c, a)]).toEqual([true, true]);
  b.block(c, a, true);
  expect([b.areFriends(a, c), b.areFriends(c, a), b.blocked(a, c)]).toEqual([false, false, true]);
  expect(b.befriend(a, c)).toBe('asked'); // looks the same to the blocked one
  expect(b.friends(c).asked).toEqual([]);
  b.unfriend(a, c);
  expect(b.blocked(a, c)).toBe(true);
});
it('a ranked duel moves both ratings by the same amount, once', async () => {
  const b = open(),
    [a, c] = await crew(b, 'Noor', 'Sami');
  expect(b.duel('ROOM-1', a, c, 0, [8000, 7000], NOW)).toEqual([16, -16]);
  expect(b.duel('ROOM-1', a, c, 0, [8000, 7000], NOW)).toEqual([0, 0]);
  expect([b.pilot(a).duel, b.pilot(c).duel]).toEqual([1016, 984]);
  b.duel('ROOM-2', a, c, -1, [5, 5], NOW);
  expect(b.board('duel', NOW).map(r => r.name)).toEqual(['Noor', 'Sami']);
  expect(b.board('cup', NOW).map(r => r.score)).toEqual([4, 1]);
  expect(b.board('cup', NOW + 7 * 86_400_000)).toEqual([]);
  expect(b.history(c).map(h => [h.result, h.rival])).toContainEqual(['lost', 'Noor']);
});
it('leaderboards keep the best score, add up levels, and can show friends only', async () => {
  const b = open(),
    [a, c, d] = await crew(b, 'Noor', 'Sami', 'Lina');
  for (const s of [100, 300, 200]) b.score(a, 'level:skin', s, NOW);
  b.score(a, 'level:lung', 50, NOW - 8 * 86_400_000);
  b.score(c, 'level:skin', 320, NOW);
  b.score(d, 'level:skin', 900, NOW);
  b.befriend(a, c);
  b.befriend(c, a);
  expect(b.board('level:skin', NOW).map(r => [r.place, r.name, r.score])).toEqual([
    [1, 'Lina', 900],
    [2, 'Sami', 320],
    [3, 'Noor', 300],
  ]);
  expect(b.board('global', NOW, a).map(r => [r.name, r.score])).toEqual([
    ['Noor', 350],
    ['Sami', 320],
  ]);
  expect(b.board('weekly', NOW, a).map(r => r.name)).toEqual(['Sami', 'Noor']);
  expect(() => b.board("level:x' OR 1", NOW)).toThrow('no such board');
  b.stamp('abc', a);
  expect(() => b.stamp('abc', c)).toThrow('already sent');
});
it('Google: links a guest, brings another device to the same pilot, and never merges two accounts', async () => {
  const b = open(),
    k1 = newKey(),
    k2 = newKey(),
    k3 = newKey(),
    one = (await b.enter(k1, 'Noor', 0, NOW)).id,
    two = (await b.enter(k2, 'Phone', 0, NOW)).id,
    three = (await b.enter(k3, 'Sami', 0, NOW)).id;
  expect(await b.google(k1, one, 'google:1')).toBe(one);
  expect(await b.google(k2, two, 'google:1')).toBe(one);
  expect(await b.whois(k2)).toBe(one);
  expect(() => b.pilot(two)).toThrow(); // the empty guest is gone
  await b.google(k3, three, 'google:3');
  await expect(b.google(k3, three, 'google:9')).rejects.toThrow('another Google account');
});
it('a save is kept as text, with a size limit, and erasing a pilot leaves nothing behind', async () => {
  const b = open(),
    key = newKey(),
    { id } = await b.enter(key, 'Noor', 0, NOW),
    [other] = await crew(b, 'Sami');
  b.keep(id, '{"xp":5}');
  expect(b.saved(id)).toBe('{"xp":5}');
  expect(() => b.keep(id, 'x'.repeat(70_000))).toThrow('too large');
  expect(() => b.keep(id, '{')).toThrow();
  b.duel('M', id, other, 0, [1, 2], NOW);
  b.erase(id);
  expect(await b.whois(key)).toBeNull();
  expect(b.history(other)[0].rival).toBe('');
  expect(b.board('duel', NOW).map(r => r.name)).toEqual(['Sami']);
});
it('squad results count once for everyone in the crew', async () => {
  const b = open(),
    ids = await crew(b, 'A', 'B', 'C');
  expect(b.squad('S1', ids, true, 250_000, NOW)).toBe(100);
  expect(b.squad('S1', ids, true, 250_000, NOW)).toBe(0);
  expect(ids.map(i => b.pilot(i).squad)).toEqual([100, 100, 100]);
  expect(b.board('squad', NOW)).toHaveLength(3);
});
it('secrets are stored only as a hash', async () => expect(await hash('a')).toHaveLength(64));
