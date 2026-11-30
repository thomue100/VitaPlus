/**
 * Laufzeitkonfiguration der Online-Geschäftsstelle. Sie wird beim Start aus /konfiguration.json geladen,
 * damit dieselbe Auslieferung ohne neuen Build gegen die Simulation oder ein echtes Backend laufen kann.
 *
 * - simulation:    alle /api-Aufrufe beantwortet das eingebaute Simulations-Backend im Browser
 * - mischbetrieb:  Aufrufe, die auf ein Muster aus `echteRouten` passen, gehen an `basisUrl`, der Rest an die Simulation
 * - echt:          alle /api-Aufrufe gehen an `basisUrl`
 */
export type Backendmodus = 'simulation' | 'mischbetrieb' | 'echt';

export interface Laufzeitkonfiguration {
  backend: {
    modus: Backendmodus;
    /** Basisadresse des Backends ohne abschließenden Schrägstrich, leer = gleicher Ursprung (z. B. per Rewrite) */
    basisUrl: string;
    /** Muster wie "/api/auth/**", "GET /api/vorgaenge/*" – nur im Mischbetrieb */
    echteRouten: string[];
  };
  /** Demo-Werkzeuge (Postausgang, Testzugänge, Testdaten) anzeigen */
  demo: boolean;
}

const STANDARD: Laufzeitkonfiguration = {
  backend: { modus: 'simulation', basisUrl: '', echteRouten: [] },
  demo: true,
};

export let laufzeit: Laufzeitkonfiguration = STANDARD;

function pruefen(roh: any): Laufzeitkonfiguration {
  const modus: Backendmodus = ['simulation', 'mischbetrieb', 'echt'].includes(roh?.backend?.modus) ? roh.backend.modus : 'simulation';
  const basisUrl = typeof roh?.backend?.basisUrl === 'string' ? roh.backend.basisUrl.replace(/\/+$/, '') : '';
  const echteRouten = Array.isArray(roh?.backend?.echteRouten) ? roh.backend.echteRouten.filter((m: unknown) => typeof m === 'string') : [];
  return { backend: { modus, basisUrl, echteRouten }, demo: typeof roh?.demo === 'boolean' ? roh.demo : modus === 'simulation' };
}

/** Lädt die Konfiguration; fehlt die Datei oder ist sie fehlerhaft, läuft die Anwendung mit der Simulation. */
export async function laufzeitLaden(): Promise<Laufzeitkonfiguration> {
  try {
    const r = await fetch('/konfiguration.json', { cache: 'no-store' });
    if (r.ok) laufzeit = pruefen(await r.json());
  } catch {
    laufzeit = STANDARD;
  }
  return laufzeit;
}

function musterPasst(muster: string, methode: string, pfad: string): boolean {
  const [m, p] = muster.includes(' ') ? muster.split(/\s+/, 2) : ['*', muster];
  if (m !== '*' && m.toUpperCase() !== methode) return false;
  // "/x/**" umfasst auch "/x" selbst (z. B. POST /api/dateien bei "/api/dateien/**")
  const regex = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\/\*\*/g, '§').replace(/\*\*/g, '¤').replace(/\*/g, '[^/]+')
    .replace(/§/g, '(?:/.*)?').replace(/¤/g, '.*') + '$');
  return regex.test(pfad);
}

/** Soll dieser Aufruf an das echte Backend gehen? */
export function anEchtesBackend(methode: string, pfad: string): boolean {
  const b = laufzeit.backend;
  if (b.modus === 'echt') return true;
  if (b.modus === 'simulation') return false;
  return b.echteRouten.some(m => musterPasst(m, methode, pfad));
}

const SANDBOX_SCHLUESSEL = 'vp_sandbox';
let sandboxFluechtig: string | null = null;

/**
 * Kennung des eigenen Testbestands im echten Backend (Header X-VP-Sandbox). Sie bleibt im Browser gespeichert,
 * damit jede Testerin und jeder Tester – wie in der Simulation – mit eigenen Daten arbeitet.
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
