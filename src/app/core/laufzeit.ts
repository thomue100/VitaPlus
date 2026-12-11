/**
 * Laufzeitkonfiguration der Online-Geschäftsstelle. Sie wird beim Start aus /konfiguration.json geladen, damit dieselbe
 * Auslieferung ohne neuen Build mit verschiedenen Backends laufen kann.
 */
export interface Laufzeitkonfiguration {
  backend: {
    /** Basisadresse des Backends ohne abschließenden Schrägstrich, leer = gleicher Ursprung (z. B. per Rewrite) */
    basisUrl: string;
  };
  /** Demo-Werkzeuge (Postausgang, Testzugänge, Testdaten) anzeigen */
  demo: boolean;
}

export let laufzeit: Laufzeitkonfiguration = { backend: { basisUrl: '' }, demo: false };

/** Die Konfiguration fehlt, ist nicht erreichbar oder fehlerhaft. */
export class KonfigurationFehlt extends Error {}

function pruefen(roh: unknown): Laufzeitkonfiguration {
  const k = roh as { backend?: { basisUrl?: unknown }; demo?: unknown } | null;
  if (typeof k !== 'object' || k === null || typeof k.backend !== 'object' || k.backend === null || typeof k.backend.basisUrl !== 'string') {
    throw new KonfigurationFehlt('backend.basisUrl fehlt');
  }
  if (k.demo !== undefined && typeof k.demo !== 'boolean') throw new KonfigurationFehlt('demo ist kein Wahrheitswert');
  return { backend: { basisUrl: k.backend.basisUrl.replace(/\/+$/, '') }, demo: k.demo === true };
}

/** Lädt die Konfiguration. Fehlt sie oder ist sie fehlerhaft, wird {@link KonfigurationFehlt} geworfen. */
export async function laufzeitLaden(): Promise<Laufzeitkonfiguration> {
  let roh: unknown;
  try {
    const r = await fetch('/konfiguration.json', { cache: 'no-store' });
    if (!r.ok) throw new KonfigurationFehlt(`HTTP ${r.status}`);
    roh = await r.json();
  } catch (e) {
    throw e instanceof KonfigurationFehlt ? e : new KonfigurationFehlt(String(e));
  }
  laufzeit = pruefen(roh);
  return laufzeit;
}

const SANDBOX_SCHLUESSEL = 'vp_sandbox';
let sandboxFluechtig: string | null = null;

/**
 * Kennung des eigenen Testbestands im Backend (Header X-VP-Sandbox). Sie bleibt im Browser gespeichert,
 * damit jede Testerin und jeder Tester mit eigenen Daten arbeitet.
 */
export function sandboxKennung(): string {
  return gespeichertLesen() ?? sandboxFluechtig ?? sandboxAnlegen();
}

/** „Testdaten zurücksetzen“: Das Backend hat den alten Testbestand gelöscht, ab jetzt gilt ein neuer. */
export function sandboxErneuern(): string {
  sandboxFluechtig = null;
  try {
    localStorage.removeItem(SANDBOX_SCHLUESSEL);
  } catch {
    // Speicher nicht verfügbar
  }
  return sandboxAnlegen();
}

function gespeichertLesen(): string | null {
  try {
    const gespeichert = localStorage.getItem(SANDBOX_SCHLUESSEL);
    if (gespeichert && /^[a-z0-9]{8,32}$/.test(gespeichert)) return gespeichert;
  } catch {
    // Speicher nicht verfügbar (z. B. privates Fenster mit Sperre): Kennung nur für diese Sitzung
  }
  return null;
}

function sandboxAnlegen(): string {
  const zeichen = 'abcdefghijklmnopqrstuvwxyz0123456789';
  sandboxFluechtig = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => zeichen[b % zeichen.length]).join('');
  try {
    localStorage.setItem(SANDBOX_SCHLUESSEL, sandboxFluechtig);
  } catch {
    // siehe oben
  }
  return sandboxFluechtig;
}
