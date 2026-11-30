// Helpers for verifying Google's AdMob SSV signatures (ECDSA P-256, DER encoded).
export const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/** DER ECDSA signature → raw r||s (64 bytes) as WebCrypto expects. */
export function derToRaw(der: Uint8Array): Uint8Array<ArrayBuffer> {
  let i = 2;
  const readInt = () => {
    i++; // 0x02
    const len = der[i++];
    let v = der.slice(i, i + len);
    i += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = readInt();
  const s = readInt();
  const raw = new Uint8Array(new ArrayBuffer(64));
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

