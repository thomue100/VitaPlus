import type { PasskeyAnmeldeoptionen, PasskeyRegistrierungsoptionen } from '../api-typen';

/** Hilfen für Passkeys (WebAuthn): Base64url ↔ ArrayBuffer und JSON-Form der Antworten für das Backend. */

export function passkeysMoeglich(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;
}

export function b64Zu(b64: string): ArrayBuffer {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export function zuB64(buf: ArrayBuffer | ArrayBufferView): string {
  const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Passkey erzeugen; die Optionen kommen vom Backend, die RP-ID ist die eigene Domain */
export async function passkeyErzeugen(o: PasskeyRegistrierungsoptionen): Promise<object> {
  const c = (await navigator.credentials.create({
    publicKey: {
      challenge: b64Zu(o.challenge),
      rp: { name: o.rp.name, id: location.hostname },
      user: { id: b64Zu(o.user.id), name: o.user.name, displayName: o.user.displayName },
      pubKeyCredParams: o.pubKeyCredParams,
      authenticatorSelection: o.authenticatorSelection,
      attestation: o.attestation,
      timeout: o.timeout,
      excludeCredentials: (o.excludeCredentials ?? []).map(x => ({ type: 'public-key', id: b64Zu(x.id) })),
    },
  })) as PublicKeyCredential | null;
  if (!c) throw new Error('Abgebrochen');
  const r = c.response as AuthenticatorAttestationResponse;
  return { id: c.id, type: c.type, response: { clientDataJSON: zuB64(r.clientDataJSON), attestationObject: zuB64(r.attestationObject) } };
}

/** Mit Passkey anmelden (auffindbare Zugangsdaten, ohne Kennung) */
export async function passkeyVerwenden(o: PasskeyAnmeldeoptionen): Promise<object> {
  const c = (await navigator.credentials.get({
    publicKey: { challenge: b64Zu(o.challenge), rpId: location.hostname, userVerification: o.userVerification, timeout: o.timeout, allowCredentials: [] },
  })) as PublicKeyCredential | null;
  if (!c) throw new Error('Abgebrochen');
  const r = c.response as AuthenticatorAssertionResponse;
  return {
    id: c.id, type: c.type,
    response: { clientDataJSON: zuB64(r.clientDataJSON), authenticatorData: zuB64(r.authenticatorData), signature: zuB64(r.signature),
      userHandle: r.userHandle ? zuB64(r.userHandle) : null },
  };
}
