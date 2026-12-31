/** The sign-in checks from the multiplayer feasibility test. Google itself is not contacted: a test key stands in for Google's. */
import { expect, it } from 'vitest';
import { guestToken, readGoogle, readGuest, type Key } from '../online/auth';

it('guest tokens: valid, expired, altered and signed by someone else', async () => {
  const t = await guestToken('secret', 'pilot-1', 1, 1000);
  expect(await readGuest('secret', t, 2000)).toBe('pilot-1');
  expect(await readGuest('secret', t, 1000 + 3_600_001)).toBeNull();
  expect(await readGuest('other', t, 2000)).toBeNull();
  expect(await readGuest('secret', 'x' + t, 2000)).toBeNull();
  expect(await readGuest('secret', '', 2000)).toBeNull();
});
it('Google tokens: only a real signature, for this game, in time', async () => {
  const pair = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair,
    keys = [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' }] as Key[],
    u = (b: string | Uint8Array) => Buffer.from(b).toString('base64url'),
    make = async (claims: object, head: object = { alg: 'RS256', kid: 'k1' }) => {
      const body = `${u(JSON.stringify(head))}.${u(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'game', sub: '42', exp: 100, ...claims }))}`;
      return `${body}.${u(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(body))))}`;
    },
    read = (t: string) => readGoogle(t, keys, 'game', 50_000);
  expect(await read(await make({}))).toBe('google:42');
  expect(await read(await make({ aud: 'another app' }))).toBeNull();
  expect(await read(await make({ iss: 'https://example.com' }))).toBeNull();
  expect(await read(await make({ exp: 49 }))).toBeNull();
  expect(await read(await make({}, { alg: 'none', kid: 'k1' }))).toBeNull();
  const [h, , s] = (await make({})).split('.');
  expect(await read(`${h}.${u(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'game', sub: '1', exp: 100 }))}.${s}`)).toBeNull();
});
