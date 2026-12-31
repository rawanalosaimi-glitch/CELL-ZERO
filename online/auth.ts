/** Who is playing. Guests get a token signed by the server; Google sign-in tokens are checked against Google's published keys. */
const enc = new TextEncoder();
const b64 = (b: Uint8Array | ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hmac = (secret: string) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function guestToken(secret: string, id: string = crypto.randomUUID(), hours = 24, now = Date.now()) {
  const body = b64(enc.encode(JSON.stringify({ id, exp: now + hours * 3_600_000 })));
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await hmac(secret), enc.encode(body)))}`;
}
export async function readGuest(secret: string, token: string, now = Date.now()): Promise<string | null> {
  try {
    const [body, sig] = token.split('.');
    if (!(await crypto.subtle.verify('HMAC', await hmac(secret), un64(sig), enc.encode(body)))) return null;
    const { id, exp } = JSON.parse(new TextDecoder().decode(un64(body)));
    return typeof id === 'string' && exp > now ? id : null;
  } catch {
    return null;
  }
}
export type Key = JsonWebKey & { kid?: string };
/** Google ID token to a stable player id, or null. `audience` is the game's own client id. */
export async function readGoogle(token: string, keys: Key[], audience: string, now = Date.now()): Promise<string | null> {
  try {
    const [h, p, s] = token.split('.'),
      json = (x: string) => JSON.parse(new TextDecoder().decode(un64(x))),
      head = json(h),
      key = keys.find(k => k.kid === head.kid);
    if (head.alg !== 'RS256' || !key) return null;
    const pub = await crypto.subtle.importKey('jwk', key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pub, un64(s), enc.encode(`${h}.${p}`)))) return null;
    const c = json(p);
    const issuer = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
    return issuer && c.aud === audience && c.exp * 1000 > now && typeof c.sub === 'string' ? 'google:' + c.sub : null;
  } catch {
    return null;
  }
}
