/** Feasibility test page: one player's machine. A scripted pilot flies, at real speed, over a deliberately bad connection. */
import { pack, unpack } from '../src/game/tape';
import { createBot } from '../src/sim/bot';
import { createRun, hashState, step } from '../src/sim/step';
import type { Input } from '../src/sim/types';

const q = new URLSearchParams(location.search),
  LAG = Number(q.get('lag') ?? 0), // one way, ms, with half as much again of jitter
  log: Record<string, unknown> = { reconnects: 0, resent: 0, opponent: 0, rtt: [] as number[], stale: [] as number[] };
Object.assign(window, { log });
/** Delays a message, but never changes the order: a WebSocket does not do that either. */
const wire = () => {
  let last = 0;
  const queue: (() => void)[] = [];
  return (f: () => void) => {
    if (!LAG) return f();
    last = Math.max(last, performance.now() + LAG + (Math.random() - 0.5) * LAG);
    queue.push(f);
    setTimeout(() => queue.shift()!(), last - performance.now());
  };
};
const goingOut = wire(),
  comingIn = wire();

const EVERY = 30; // inputs go out twice a second
async function duel() {
  const token = sessionStorage.token ?? (sessionStorage.token = await (await fetch('/guest')).text());
  let s: ReturnType<typeof createRun> | null = null,
    ws: WebSocket,
    acked = 0,
    startAt = 0,
    skew = 0,
    offline = false,
    restoring = 0,
    lastSeen = 0;
  const inputs: Input[] = [],
    sentAt = new Map<number, number>(),
    bot = createBot(Number(q.get('skill') ?? 1), 9);
  const push = (from: number) => {
    if (offline || ws.readyState !== 1 || from >= inputs.length) return;
    const body = pack(inputs.slice(from, from + 1200)),
      b = new Uint8Array(4 + body.length);
    new DataView(b.buffer).setUint32(0, from);
    b.set(body, 4);
    const w = ws;
    goingOut(() => w.readyState === 1 && w.send(b));
  };
  const connect = (fresh: boolean) => {
    ws = new WebSocket(`ws://${location.host}/${q.get('room')}?token=${token}${fresh ? '&fresh=1' : ''}`);
    ws.binaryType = 'arraybuffer';
    const w = ws;
    ws.onmessage = e =>
      comingIn(() => {
        if (w !== ws) return;
        if (typeof e.data !== 'string') {
          for (const i of unpack(new Uint8Array(e.data))) {
            inputs.push(i);
            step(s!, i);
          }
          restoring = inputs.length < restoring ? restoring : 0;
          log.restored = inputs.length;
          return;
        }
        const m = JSON.parse(e.data);
        if (m.t === 'welcome') {
          s ??= createRun(m.run);
          skew = m.now - Date.now();
          startAt = m.startAt;
          acked = m.have;
          if (fresh && m.have) restoring = m.have;
          else if (m.have < inputs.length) {
            log.resent = (log.resent as number) + inputs.length - m.have;
            push(m.have);
          }
        }
        if (m.t === 'go') startAt = m.startAt;
        if (m.t === 'ack') acked = m.have;
        if (m.t === 'resend') push(m.have);
        if (m.t === 'live') {
          if (m.seat === Number(log.seat)) {
            acked = m.have;
            for (const [k, at] of sentAt)
              if (k <= m.have) {
                if (k === m.have) (log.rtt as number[]).push(performance.now() - at);
                sentAt.delete(k);
              }
          } else {
            log.opponent = m.score;
            const now = performance.now();
            if (lastSeen) (log.stale as number[]).push(now - lastSeen);
            lastSeen = now;
          }
        }
        if (m.t === 'welcome') log.seat = m.seat;
        if (m.t === 'refused') log.refused = m.why;
        if (m.t === 'result') {
          log.result = m;
          log.hash = hashState(s!);
          log.score = s!.score;
        }
      });
    ws.onclose = () => {
      if (w !== ws || log.result || log.refused) return;
      log.reconnects = (log.reconnects as number) + 1;
      setTimeout(() => connect(false), offline ? 3000 : 400);
    };
  };
  connect(q.get('back') === '1' || !!sessionStorage.going);
  sessionStorage.going = '1';
  const cut = Number(q.get('cut') ?? 0);
  setInterval(() => {
    if (!s || !startAt || restoring) return;
    const due = Math.floor(((Date.now() + skew - startAt) * 60) / 1000);
    let n = 0;
    while (inputs.length < due && n++ < 30 && s.outcome === 'playing') {
      const i = bot(s);
      inputs.push(i);
      step(s, i);
      if (inputs.length % EVERY === 0 || (s.outcome as string) !== 'playing') {
        sentAt.set(inputs.length, performance.now());
        push(Math.floor((inputs.length - 1) / EVERY) * EVERY);
      }
      if (cut && inputs.length === cut) {
        offline = true;
        ws.close();
        setTimeout(() => (offline = false), 2500);
      }
    }
    log.ticks = inputs.length;
    log.acked = acked;
    if (s.outcome !== 'playing' && acked < inputs.length) push(acked);
  }, 1000 / 60);
}
/** Four players in one room: how long does an input take to reach the others? */
async function relay() {
  const n = Number(q.get('n')),
    times: number[] = [];
  const socks = await Promise.all(
    Array.from({ length: n }, async () => {
      const token = await (await fetch('/guest')).text(),
        ws = new WebSocket(`ws://${location.host}/${q.get('room')}?mode=relay&n=${q.get('of')}&token=${token}`);
      ws.binaryType = 'arraybuffer';
      ws.onmessage = e => typeof e.data !== 'string' && times.push(Date.now() - new DataView(e.data).getFloat64(0));
      await new Promise(r => (ws.onopen = r));
      return ws;
    }),
  );
  await new Promise(r => setTimeout(r, 800));
  let k = 0;
  const id = setInterval(() => {
    for (const w of socks) {
      const b = new DataView(new ArrayBuffer(52));
      b.setFloat64(0, Date.now());
      w.send(b);
    }
    if (++k === 100) {
      clearInterval(id);
      setTimeout(() => (log.relay = times), 500);
    }
  }, 100);
}
/** Squad without a relay: the room only introduces the players, then inputs go straight from device to device. */
async function direct() {
  const token = await (await fetch('/guest')).text(),
    ws = new WebSocket(`ws://${location.host}/${q.get('room')}?mode=relay&n=2&token=${token}`),
    pc = new RTCPeerConnection(),
    first = q.get('seat') === '0',
    times: number[] = [],
    text = (m: object) => ws.send(new TextEncoder().encode(JSON.stringify(m)));
  ws.binaryType = 'arraybuffer';
  const listen = (d: RTCDataChannel) => {
    d.binaryType = 'arraybuffer';
    d.onmessage = e => times.push(Date.now() - new DataView(e.data).getFloat64(0));
    d.onopen = () => {
      let k = 0;
      const id = setInterval(() => {
        const b = new DataView(new ArrayBuffer(52));
        b.setFloat64(0, Date.now());
        d.send(b);
        if (++k === 100) {
          clearInterval(id);
          setTimeout(() => (log.relay = times), 500);
        }
      }, 50);
    };
  };
  const wait: RTCIceCandidateInit[] = [];
  pc.onicecandidate = e => e.candidate && text({ ice: e.candidate.toJSON() });
  pc.ondatachannel = e => listen(e.channel);
  ws.onmessage = async e => {
    if (typeof e.data === 'string') {
      if (JSON.parse(e.data).t === 'go' && first) {
        listen(pc.createDataChannel('inputs', { ordered: true }));
        await pc.setLocalDescription();
        text({ sdp: pc.localDescription });
      }
      return;
    }
    const m = JSON.parse(new TextDecoder().decode(e.data));
    if (m.sdp) {
      await pc.setRemoteDescription(m.sdp);
      for (const c of wait.splice(0)) await pc.addIceCandidate(c);
      if (!first) {
        await pc.setLocalDescription();
        text({ sdp: pc.localDescription });
      }
    } else if (pc.remoteDescription) await pc.addIceCandidate(m.ice);
    else wait.push(m.ice);
  };
}
if (q.get('mode') === 'direct') void direct();
else if (q.get('room')) void (q.get('mode') === 'relay' ? relay() : duel());
