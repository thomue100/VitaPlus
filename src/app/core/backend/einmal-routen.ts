import { Anfrage, Route } from './api-kontext';

/**
 * Routen der Fragebögen mit Brief-PIN in der Simulation. Die Logik (handler-einmalformulare.ts) wird erst bei Bedarf geladen,
 * damit sie nicht im Start-Bundle liegt.
 */
const logik = () => import('./handler-einmalformulare');
type Name = 'freischalten' | 'ansicht' | 'beschreibung' | 'pruefung' | 'zwischenspeichern' | 'absenden' | 'abmelden' | 'neuerBrief' | 'demoAnstossen'
  | 'kontoListe' | 'kontoAnsicht' | 'kontoDefinition' | 'kontoPruefung' | 'kontoZwischenstand' | 'kontoAbsenden'
  | 'sbListe' | 'sbAnstossen' | 'sbSperren' | 'sbNeuerBrief';
const spaeter = (name: Name) => async (a: Anfrage) => (await logik())[name](a);

export const EINMAL_ROUTEN: Route[] = [
  { methode: 'POST', muster: '/api/einmalformular/freischalten', handler: spaeter('freischalten'), oeffentlich: true },
  { methode: 'GET', muster: '/api/einmalformular', handler: spaeter('ansicht'), oeffentlich: true },
  { methode: 'GET', muster: '/api/einmalformular/definition', handler: spaeter('beschreibung'), oeffentlich: true },
  { methode: 'POST', muster: '/api/einmalformular/pruefung', handler: spaeter('pruefung'), oeffentlich: true },
  { methode: 'PUT', muster: '/api/einmalformular/zwischenstand', handler: spaeter('zwischenspeichern'), oeffentlich: true },
  { methode: 'POST', muster: '/api/einmalformular/absenden', handler: spaeter('absenden'), oeffentlich: true },
  { methode: 'POST', muster: '/api/einmalformular/neuer-brief', handler: spaeter('neuerBrief'), oeffentlich: true },
  { methode: 'POST', muster: '/api/einmalformular/abmelden', handler: spaeter('abmelden'), oeffentlich: true },
  { methode: 'POST', muster: '/api/demo/einmalformulare', handler: spaeter('demoAnstossen'), oeffentlich: true },
  { methode: 'GET', muster: '/api/einmalformulare', handler: spaeter('kontoListe'), rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/sb/einmalformulare', handler: spaeter('sbListe'), rolle: 'SACHBEARBEITER' },
  { methode: 'POST', muster: '/api/sb/einmalformulare', handler: spaeter('sbAnstossen'), rolle: 'SACHBEARBEITER' },
  { methode: 'POST', muster: '/api/sb/einmalformulare/:id/sperren', handler: spaeter('sbSperren'), rolle: 'SACHBEARBEITER' },
  { methode: 'POST', muster: '/api/sb/einmalformulare/:id/neuer-brief', handler: spaeter('sbNeuerBrief'), rolle: 'SACHBEARBEITER' },
  { methode: 'GET', muster: '/api/einmalformulare/:kennung', handler: spaeter('kontoAnsicht'), rolle: 'VERSICHERTER' },
  { methode: 'GET', muster: '/api/einmalformulare/:kennung/definition', handler: spaeter('kontoDefinition'), rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/einmalformulare/:kennung/pruefung', handler: spaeter('kontoPruefung'), rolle: 'VERSICHERTER' },
  { methode: 'PUT', muster: '/api/einmalformulare/:kennung/zwischenstand', handler: spaeter('kontoZwischenstand'), rolle: 'VERSICHERTER' },
  { methode: 'POST', muster: '/api/einmalformulare/:kennung/absenden', handler: spaeter('kontoAbsenden'), rolle: 'VERSICHERTER' },
];

/** Fälliges der Person nachholen (Anmeldung) */
export async function einmalNachholen(benutzerId: string) {
  const { db } = await import('./db');
  await (await logik()).nachholen(db(), benutzerId);
}

/** Fälliges aller Personen nachholen (Demo-Datum) */
export async function einmalNachholenAlle() {
  const { db } = await import('./db');
  await (await logik()).nachholenAlle(db());
}
