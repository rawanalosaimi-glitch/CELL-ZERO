/** Small things every room needs. */
import type { Env } from './worker';

export const world = (env: Env) => env.WORLD.get(env.WORLD.idFromName('world'));
export function seatOf(ws: WebSocket): number {
  const n = ws.deserializeAttachment() as number | null;
  return typeof n === 'number' ? n : -1;
}
export function say(ws: WebSocket, m: object) {
  try {
    ws.send(JSON.stringify(m));
  } catch {
    /* closing */
  }
}
