/** A WebSocket that comes back. Duel and squad rooms both use it; what is said over it is up to them. */
export abstract class Link {
  /** Why the room cannot be used any more. */
  error = '';
  /** The connection is down and being tried again. */
  lost = false;
  onChange = () => {};
  protected ws: WebSocket | null = null;
  protected tries = 0;
  protected closed = false;
  private heard = performance.now();
  private watch: ReturnType<typeof setInterval>;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private path: string) {
    this.watch = setInterval(() => this.check(), 1000);
    window.addEventListener('online', this.retry);
  }
  /** The first message on every new connection. */
  protected abstract hello(): object;
  protected abstract hear(data: string | ArrayBuffer): void;
  /** Whether the server should be talking all the time now. */
  protected abstract busy(): boolean;
  /** What a refusal means, in words for the player. */
  protected why(code: string): string {
    return `The server ended the connection: ${code}.`;
  }
  /**
   * A dead mobile connection reports nothing, and a browser can take a minute to admit it. So silence decides:
   * in a match the server answers all the time, otherwise it answers a small ping.
   */
  private check() {
    if (this.lost && !this.ws) return;
    const quiet = performance.now() - this.heard,
      busy = this.busy();
    if (quiet > (busy ? 5000 : 15_000)) this.drop();
    else if (!busy && quiet > 6000 && this.ws?.readyState === 1) this.ws.send('ping');
  }
  protected connect() {
    this.heard = performance.now();
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}${this.path}`);
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws === this.ws && this.say(this.hello());
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      this.heard = performance.now();
      if (e.data === 'pong') return;
      if (typeof e.data === 'string' && e.data.startsWith('{"t":"no"')) return this.fail(this.why(JSON.parse(e.data).why));
      this.hear(e.data);
    };
    ws.onclose = e => {
      if (ws !== this.ws) return;
      if (e.code === 4000) this.fail('This room was opened in another tab or window.');
      else this.drop();
    };
  }
  /** Lets go of the socket without waiting for it to close, and tries a new one. */
  private drop() {
    const old = this.ws;
    this.ws = null;
    old?.close();
    if (this.closed || this.error) return;
    this.lost = true;
    if (++this.tries > 40) return this.fail('The connection could not be restored.');
    this.timer = setTimeout(this.retry, Math.min(3000, 300 * this.tries));
    this.onChange();
  }
  private retry = () => {
    if (this.closed || this.ws) return;
    clearTimeout(this.timer);
    this.connect();
  };
  private fail(why: string) {
    this.error = why;
    this.shut();
    this.onChange();
  }
  protected shut() {
    clearInterval(this.watch);
    clearTimeout(this.timer);
    window.removeEventListener('online', this.retry);
    this.closed = true;
    this.ws?.close();
    this.ws = null;
  }
  protected say(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  /** Bytes with a number in front, usually the tick they start at. */
  protected send(from: number, body: Uint8Array) {
    if (this.ws?.readyState !== 1) return;
    const b = new Uint8Array(4 + body.length);
    new DataView(b.buffer).setUint32(0, from);
    b.set(body, 4);
    this.ws.send(b);
  }
  leave() {
    this.say({ t: 'leave' });
    this.shut();
  }
}
