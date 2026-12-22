/**
 * Einmalcode nach RFC 6238 (HMAC-SHA1, 6 Ziffern, 30 Sekunden), wie ihn eine Authenticator-App anzeigt. Nur für die
 * Demo-Zugänge, deren Schlüssel öffentlich dokumentiert sind (README).
 */
export async function totp(geheimnis: string, zeitpunkt = Date.now()): Promise<string> {
  const schluessel = await crypto.subtle.importKey('raw', new TextEncoder().encode(geheimnis), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const zaehler = new ArrayBuffer(8);
  new DataView(zaehler).setBigUint64(0, BigInt(Math.floor(zeitpunkt / 30_000)));
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', schluessel, zaehler));
  const o = h[h.length - 1] & 0x0f;
  const zahl = (((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000;
  return String(zahl).padStart(6, '0');
}

/** Schlüssel der Testzugänge mit Authenticator-App (Demo-Betrieb), nach E-Mail-Adresse. */
export const DEMO_TOTP: Record<string, string> = {
  'max.mustermann@example.de': 'VitaPlusDemo-Max-001',
  'sabine.mueller@vitaplus.de': 'VitaPlusDemo-Sabine1',
  'kai.brandt@vitaplus.de': 'VitaPlusDemo-Kai-001',
  'nicole.hartmann@vitaplus.de': 'VitaPlusDemo-Nicole1',
  'oemer.arslan@vitaplus.de': 'VitaPlusDemo-Oemer01',
  'admin@vitaplus.de': 'VitaPlusDemo-Admin01',
  'lena.vogt@vitaplus.de': 'VitaPlusDemo-Lena-01',
  'tobias.brandt@vitaplus.de': 'VitaPlusDemo-Tobias1',
  'miriam.schaefer@vitaplus.de': 'VitaPlusDemo-Miriam1',
  'jan.kowalski@vitaplus.de': 'VitaPlusDemo-Jan-001',
  'petra.albrecht@vitaplus.de': 'VitaPlusDemo-Petra01',
  'svenja.kraemer@vitaplus.de': 'VitaPlusDemo-Svenja1',
  'malte.jansen@vitaplus.de': 'VitaPlusDemo-Malte01',
  'hanna.berger@vitaplus.de': 'VitaPlusDemo-Hanna01',
  'robert.kuehn@vitaplus.de': 'VitaPlusDemo-Robert1',
  'ingrid.vossberg@vitaplus.de': 'VitaPlusDemo-Ingrid1',
  'katrin.lorenz@vitaplus.de': 'VitaPlusDemo-Katrin1',
  'oliver.brandes@vitaplus.de': 'VitaPlusDemo-Oliver1',
  'c.reuter@finanzberatung-rhein.example': 'VitaPlusDemo-Claudia',
  's.lorenz@finanzberatung-rhein.example': 'VitaPlusDemo-Stefan1',
  'petra.lange@example.de': 'VitaPlusDemo-PetraL1',
  'r.neumann@elbe-vertrieb.example': 'VitaPlusDemo-RicoN01',
  'lisa.hoffmann@vitaplus.de': 'VitaPlusDemo-Lisa-01',
  'deniz.yildiz@vitaplus.de': 'VitaPlusDemo-Deniz01',
  'mona.fischer@vitaplus.de': 'VitaPlusDemo-Mona-01',
  'thomas.reuter@vitaplus.de': 'VitaPlusDemo-Thomas1',
  'carina.wolff@vitaplus.de': 'VitaPlusDemo-Carina1',
  'jana.koehler@vitaplus.de': 'VitaPlusDemo-Jana-01',
  'sabine.krause@vitaplus.de': 'VitaPlusDemo-Krause1',
  'vanessa.kessler@vitaplus.de': 'VitaPlusDemo-Vanessa',
  'nora.brueckner@vitaplus.de': 'VitaPlusDemo-Nora-01',
  'eva.winkler@vitaplus.de': 'VitaPlusDemo-Eva-001',
};

/** Sekunden, bis der aktuelle Code wechselt. */
export function totpRestSekunden(zeitpunkt = Date.now()): number {
  return 30 - (Math.floor(zeitpunkt / 1000) % 30);
}
