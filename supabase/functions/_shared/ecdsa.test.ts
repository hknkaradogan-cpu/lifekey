import { b64url, derToRaw } from './ecdsa.ts';

function rawToDer(raw: Uint8Array): Uint8Array {
  const enc = (v: Uint8Array) => {
    let i = 0;
    while (i < v.length - 1 && v[i] === 0) i++;
    let x = v.slice(i);
    if (x[0] & 0x80) x = Uint8Array.from([0, ...x]);
    return [0x02, x.length, ...x];
  };
  const body = [...enc(raw.slice(0, 32)), ...enc(raw.slice(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}
const toB64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

Deno.test('AdMob-style DER signature verifies; tampered message is rejected', async () => {
  for (let round = 0; round < 25; round++) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const msg = new TextEncoder().encode(`ad_network=5450213213286189855&ad_unit=1234&custom_data=ai&reward_amount=1&reward_item=Reward&timestamp=${Date.now()}&transaction_id=tx${round}&user_id=aaaaaaaa-0000-0000-0000-000000000001`);
    const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, msg));
    const sigParam = toB64url(rawToDer(raw)); // how Google sends it
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, derToRaw(b64url(sigParam)), msg);
    if (!ok) throw new Error('valid signature rejected');
    const tampered = new TextEncoder().encode(new TextDecoder().decode(msg).replace('custom_data=ai', 'custom_data=docs'));
    const bad = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, derToRaw(b64url(sigParam)), tampered);
    if (bad) throw new Error('tampered message accepted');
  }
});
