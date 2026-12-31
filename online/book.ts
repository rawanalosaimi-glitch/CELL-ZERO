/**
 * Everything the online game remembers: pilots, friends, ratings, results and verified scores. Plain SQL and no network code, so the
 * tests run it on an ordinary SQLite database. On Cloudflare the same code runs on the database inside the World object.
 */
import { cleanName, newCode } from '../src/game/names';
import { CUP, elo } from '../src/game/ranks';

export interface Sql {
  (query: string, ...values: (string | number | null)[]): Record<string, string | number | null>[];
}
export interface Pilot {
  id: string;
  name: string;
  avatar: number;
  duel: number;
  squad: number;
  won: number;
  lost: number;
  drawn: number;
  google: boolean;
}
export interface Row {
  place: number;
  id: string;
  name: string;
  avatar: number;
  score: number;
}
export interface Played {
  at: number;
  mode: string;
  result: string;
  rival: string;
  score: number;
  theirs: number;
  change: number;
}
export class No extends Error {}
export const hash = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b =>
    b.toString(16).padStart(2, '0'),
  ).join('');

export const MAX_SAVE = 60_000,
  MAX_FRIENDS = 100;
const DAY = 86_400_000;
/** Weeks start on Monday, UTC. */
export const weekAt = (now: number) => Math.floor((Math.floor(now / DAY) + 3) / 7);

export class Book {
  constructor(private sql: Sql) {
    for (const t of [
      'pilots (id TEXT PRIMARY KEY, name TEXT, avatar INT, google TEXT UNIQUE, save TEXT, duel INT DEFAULT 1000, squad INT DEFAULT 0, won INT DEFAULT 0, lost INT DEFAULT 0, drawn INT DEFAULT 0, reports INT DEFAULT 0, born INT, seen INT)',
      // A device is known by the hash of a secret it made itself. The secret is never stored here.
      'devices (key TEXT PRIMARY KEY, pilot TEXT)',
      // state: asked, friend or blocked. A friendship is two rows, so each side is one lookup.
      'friends (a TEXT, b TEXT, state TEXT, PRIMARY KEY (a, b))',
      'matches (id TEXT, pilot TEXT, mode TEXT, at INT, week INT, result TEXT, rival TEXT, score INT, theirs INT, change INT, PRIMARY KEY (id, pilot))',
      'scores (pilot TEXT, board TEXT, week INT, score INT, at INT, PRIMARY KEY (pilot, board, week))',
      'tapes (hash TEXT PRIMARY KEY, pilot TEXT)',
    ])
      sql(`CREATE TABLE IF NOT EXISTS ${t}`);
    sql('CREATE INDEX IF NOT EXISTS by_board ON scores (board, score DESC)');
    sql('CREATE INDEX IF NOT EXISTS by_week ON matches (mode, week)');
    sql('CREATE INDEX IF NOT EXISTS by_pilot ON matches (pilot, at DESC)');
    sql('CREATE INDEX IF NOT EXISTS by_b ON friends (b)');
  }
  // ---------- pilots ----------
  async whois(key: string): Promise<string | null> {
    if (!/^[0-9a-f]{64}$/.test(key)) return null;
    return (this.sql('SELECT pilot FROM devices WHERE key = ?', await hash(key))[0]?.pilot as string) ?? null;
  }
  /** Finds the pilot of a device, or makes a guest. */
  async enter(key: string, name: string, avatar: number, now: number): Promise<{ id: string; made: boolean }> {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new No('bad key');
    const had = await this.whois(key);
    if (had) {
      this.sql('UPDATE pilots SET seen = ? WHERE id = ?', now, had);
      return { id: had, made: false };
    }
    let id = '';
    do id = newCode() + newCode().slice(0, 2);
    while (this.sql('SELECT id FROM pilots WHERE id = ?', id).length);
    this.sql(
      'INSERT INTO pilots (id, name, avatar, born, seen) VALUES (?, ?, ?, ?, ?)',
      id,
      cleanName(name) || 'Pilot',
      face(avatar),
      now,
      now,
    );
    this.sql('INSERT INTO devices (key, pilot) VALUES (?, ?)', await hash(key), id);
    return { id, made: true };
  }
  pilot(id: string): Pilot {
    const r = this.sql('SELECT * FROM pilots WHERE id = ?', id)[0];
    if (!r) throw new No('no such pilot');
    const { name, avatar, duel, squad, won, lost, drawn } = r as unknown as Pilot;
    return { id, name, avatar, duel, squad, won, lost, drawn, google: r.google !== null };
  }
  rename(id: string, name: string, avatar: number) {
    this.sql('UPDATE pilots SET name = ?, avatar = ? WHERE id = ?', cleanName(name) || 'Pilot', face(avatar), id);
  }
  /** The campaign save, kept for the player's other devices. It comes from the page, so nothing competitive ever reads it. */
  keep(id: string, save: string) {
    if (save.length > MAX_SAVE) throw new No('save too large');
    JSON.parse(save);
    this.sql('UPDATE pilots SET save = ? WHERE id = ?', save, id);
  }
  saved(id: string): string | null {
    return (this.sql('SELECT save FROM pilots WHERE id = ?', id)[0]?.save as string) ?? null;
  }
  /** `who` comes from a checked Google token. A known person's device moves to their pilot, a new one is linked to the pilot in use. */
  async google(key: string, id: string, who: string): Promise<string> {
    const known = this.sql('SELECT id FROM pilots WHERE google = ?', who)[0]?.id as string | undefined;
    if (known === id) return id;
    if (known) {
      this.sql('UPDATE devices SET pilot = ? WHERE key = ?', known, await hash(key));
      if (!this.sql('SELECT key FROM devices WHERE pilot = ?', id).length && !this.pilot(id).google) this.erase(id);
      return known;
    }
    if (this.pilot(id).google) throw new No('this pilot already belongs to another Google account');
    this.sql('UPDATE pilots SET google = ? WHERE id = ?', who, id);
    return id;
  }
  /** Everything about a pilot goes. Other pilots' match history keeps the result without the name. */
  erase(id: string) {
    this.sql('DELETE FROM pilots WHERE id = ?', id);
    this.sql('DELETE FROM devices WHERE pilot = ?', id);
    this.sql('DELETE FROM friends WHERE a = ? OR b = ?', id, id);
    this.sql('DELETE FROM matches WHERE pilot = ?', id);
    this.sql('DELETE FROM scores WHERE pilot = ?', id);
    this.sql('DELETE FROM tapes WHERE pilot = ?', id);
    this.sql("UPDATE matches SET rival = '' WHERE rival = ?", id);
  }
  // ---------- friends ----------
  private bond(a: string, b: string) {
    return this.sql('SELECT state FROM friends WHERE a = ? AND b = ?', a, b)[0]?.state as string | undefined;
  }
  private tie(a: string, b: string, state: string | null) {
    this.sql('DELETE FROM friends WHERE a = ? AND b = ?', a, b);
    if (state) this.sql('INSERT INTO friends (a, b, state) VALUES (?, ?, ?)', a, b, state);
  }
  /** Asks, or accepts when the other one asked first. A blocked player gets no sign of it. */
  befriend(a: string, b: string): 'asked' | 'friend' {
    if (a === b) throw new No('that is your own player ID');
    this.pilot(b);
    if (this.bond(a, b) === 'friend') return 'friend';
    if (this.sql("SELECT b FROM friends WHERE a = ? AND state != 'blocked'", a).length >= MAX_FRIENDS)
      throw new No('your friends list is full');
    if (this.bond(b, a) === 'asked') {
      this.tie(a, b, 'friend');
      this.tie(b, a, 'friend');
      return 'friend';
    }
    if (this.bond(b, a) !== 'blocked') this.tie(a, b, 'asked');
    return 'asked';
  }
  unfriend(a: string, b: string) {
    if (this.bond(a, b) !== 'blocked') this.tie(a, b, null);
    if (this.bond(b, a) !== 'blocked') this.tie(b, a, null);
  }
  block(a: string, b: string, report: boolean) {
    this.pilot(b);
    if (report && this.bond(a, b) !== 'blocked') this.sql('UPDATE pilots SET reports = reports + 1 WHERE id = ?', b);
    this.tie(a, b, 'blocked');
    if (this.bond(b, a) !== 'blocked') this.tie(b, a, null);
  }
  friends(a: string) {
    const list = (where: string) =>
      this.sql(
        `SELECT p.id, p.name, p.avatar, p.duel, p.squad FROM friends f JOIN pilots p ON p.id = ${where} ORDER BY p.name`,
        a,
      ) as unknown as Pick<Pilot, 'id' | 'name' | 'avatar' | 'duel' | 'squad'>[];
    return {
      friends: list("f.b WHERE f.a = ? AND f.state = 'friend'"),
      asked: list("f.a WHERE f.b = ? AND f.state = 'asked'"),
      waiting: list("f.b WHERE f.a = ? AND f.state = 'asked'"),
      blocked: list("f.b WHERE f.a = ? AND f.state = 'blocked'"),
    };
  }
  areFriends = (a: string, b: string) => this.bond(a, b) === 'friend';
  blocked = (a: string, b: string) => this.bond(a, b) === 'blocked' || this.bond(b, a) === 'blocked';
  // ---------- results ----------
  /** One finished ranked duel. A match id counts once, whoever reports it and however often. */
  duel(match: string, a: string, b: string, winner: 0 | 1 | -1, points: readonly [number, number], now: number): [number, number] {
    if (this.sql('SELECT id FROM matches WHERE id = ?', match).length) return [0, 0];
    const both = [this.pilot(a), this.pilot(b)],
      won = winner < 0 ? [0.5, 0.5] : winner === 0 ? [1, 0] : [0, 1],
      change = both.map((p, i) => elo(p.duel, both[1 - i].duel, won[i])) as [number, number];
    both.forEach((p, i) => {
      const r = won[i] === 1 ? 'won' : won[i] ? 'drawn' : 'lost';
      this.sql(`UPDATE pilots SET duel = MAX(100, duel + ?), ${r} = ${r} + 1 WHERE id = ?`, change[i], p.id);
      this.played(match, p.id, 'duel', r, both[1 - i].id, points[i], points[1 - i], change[i], now);
    });
    return change;
  }
  /** One finished squad mission. Everybody in it gets the same team result. */
  squad(match: string, crew: readonly string[], won: boolean, score: number, now: number): number {
    if (this.sql('SELECT id FROM matches WHERE id = ?', match).length) return 0;
    const change = won ? Math.max(20, Math.min(200, Math.round(score / 2500))) : 5;
    for (const id of crew) {
      this.sql('UPDATE pilots SET squad = squad + ? WHERE id = ?', change, id);
      this.played(match, id, 'squad', won ? 'won' : 'lost', '', score, 0, change, now);
      if (won) this.score(id, 'squad', score, now);
    }
    return change;
  }
  private played(
    id: string,
    pilot: string,
    mode: string,
    result: string,
    rival: string,
    score: number,
    theirs: number,
    change: number,
    now: number,
  ) {
    this.sql(
      'INSERT INTO matches VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      pilot,
      mode,
      now,
      weekAt(now),
      result,
      rival,
      score,
      theirs,
      change,
    );
  }
  history(id: string): Played[] {
    return this.sql(
      `SELECT m.at, m.mode, m.result, COALESCE(p.name, '') AS rival, m.score, m.theirs, m.change FROM matches m LEFT JOIN pilots p ON p.id = m.rival WHERE m.pilot = ? ORDER BY m.at DESC LIMIT 20`,
      id,
    ) as unknown as Played[];
  }
  // ---------- leaderboards ----------
  /** The same recording cannot be handed in twice, by anyone. */
  stamp(tape: string, pilot: string) {
    if (this.sql('SELECT hash FROM tapes WHERE hash = ?', tape).length) throw new No('this run was already sent');
    this.sql('INSERT INTO tapes VALUES (?, ?)', tape, pilot);
  }
  /** Keeps a pilot's best score for each board and week. Scores come from the server's own replay. */
  score(pilot: string, board: string, score: number, now: number) {
    this.sql(
      'INSERT INTO scores VALUES (?, ?, ?, ?, ?) ON CONFLICT (pilot, board, week) DO UPDATE SET at = excluded.at, score = excluded.score WHERE excluded.score > scores.score',
      pilot,
      board,
      weekAt(now),
      score,
      now,
    );
  }
  /**
   * `level:<id>`, `daily:<day>`, `global` (best of every level, added up), `weekly` (the same, this week only), `squad`,
   * `duel` (rating) and `cup` (this week's Global Physics Championship). With `circle`, only that pilot and their friends.
   */
  board(name: string, now: number, circle?: string): Row[] {
    const week = weekAt(now),
      near = circle ? `AND p.id IN (SELECT b FROM friends WHERE a = ? AND state = 'friend' UNION SELECT ?)` : '',
      who = circle ? [circle, circle] : [],
      out = (q: string, ...v: (string | number)[]) =>
        this.sql(`${q} LIMIT 50`, ...v).map((r, i) => ({ place: i + 1, ...r })) as unknown as Row[],
      sum = (extra: string, ...v: number[]) =>
        out(
          `SELECT p.id, p.name, p.avatar, SUM(b.top) AS score FROM (SELECT pilot, board, MAX(score) AS top FROM scores WHERE board LIKE 'level:%' ${extra} GROUP BY pilot, board) b JOIN pilots p ON p.id = b.pilot WHERE 1 ${near} GROUP BY p.id ORDER BY score DESC`,
          ...v,
          ...who,
        );
    if (name === 'global') return sum('');
    if (name === 'weekly') return sum('AND week = ?', week);
    if (name === 'duel')
      return out(
        `SELECT p.id, p.name, p.avatar, p.duel AS score FROM pilots p WHERE p.won + p.lost + p.drawn > 0 ${near} ORDER BY score DESC, p.won DESC`,
        ...who,
      );
    if (name === 'cup')
      return out(
        `SELECT p.id, p.name, p.avatar, SUM(CASE m.result WHEN 'won' THEN ${CUP.win} WHEN 'drawn' THEN ${CUP.draw} ELSE ${CUP.loss} END) AS score, SUM(m.score) AS points FROM matches m JOIN pilots p ON p.id = m.pilot WHERE m.mode = 'duel' AND m.week = ? ${near} GROUP BY p.id ORDER BY score DESC, points DESC`,
        week,
        ...who,
      );
    if (!/^(level:[a-z]{2,12}|daily:\d{1,6}|squad)$/.test(name)) throw new No('no such board');
    return out(
      `SELECT p.id, p.name, p.avatar, MAX(s.score) AS score FROM scores s JOIN pilots p ON p.id = s.pilot WHERE s.board = ? ${near} GROUP BY p.id ORDER BY score DESC`,
      name,
      ...who,
    );
  }
}
const face = (n: number) => (Number.isInteger(n) && n >= 0 && n < 8 ? n : 0);
