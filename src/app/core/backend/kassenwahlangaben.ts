import { MITGLIED_GKV } from './kassenwahlregeln';

/**
 * Übersetzt die Angaben des Mitgliedsantrags in die Angaben der Kassenwahlregeln (Beitritt) und Feldnamen der Regeln
 * zurück in Formularfelder. Gegenstück: Kassenwahlangaben.java im Backend.
 */

/** Beschäftigungsstatus des Antrags → künftiger Status im Sinne der Regeln */
const STATUS: Record<string, string> = { ANGESTELLT: 'BESCHAEFTIGT', AUSZUBILDEND: 'BESCHAEFTIGT', STUDENT: 'STUDENT', SELBSTSTAENDIG: 'SELBSTSTAENDIG', RENTNER: 'RENTNER', ARBEITSLOS: 'ALG' };

/** Regelfeld → Formularfeld, wo die Namen abweichen */
const FELDER: Record<string, string> = { statusKuenftig: 'status', bruttoMonat: 'brutto', wunschBeginn: 'beginn', wechselart: 'statusBisher' };

const wahr = (v: unknown) => !!v;

/** Angaben für beitritt(); ausgeblendete Felder fehlen bereits (bereinigte Formulardaten) */
export function ausMitgliedsantrag(d: Record<string, any>): Record<string, unknown> {
  const bisher = wahr(d['statusBisher']) ? String(d['statusBisher']) : '';
  const a: Record<string, unknown> = { statusBisher: bisher };
  // Nur bisherige GKV-Mitglieder können „nur die Kasse wechseln“; sonst beginnt immer eine neue Versicherung
  a['wechselart'] = MITGLIED_GKV.includes(bisher) && wahr(d['wechselart']) ? String(d['wechselart']) : 'NEUER_STATUS';
  for (const feld of ['geburtsdatum', 'bisherigeKasse', 'bisherigeKasseSeit', 'ereignisAm', 'vorversicherung12', 'vorversicherung24', 'gkvLetzteFuenfJahre']) {
    if (wahr(d[feld])) a[feld] = d[feld];
  }
  const status = STATUS[String(d['status'] ?? '')];
  if (status) a['statusKuenftig'] = status;
  if (wahr(d['brutto'])) a['bruttoMonat'] = Number(d['brutto']);
  if (wahr(d['beginn'])) a['wunschBeginn'] = String(d['beginn']).slice(0, 10);
  return a;
}

/** Formularfeld zu einem Regelfeld */
export function mitgliedsantragFeld(regelfeld: string | null | undefined): string | undefined {
  return regelfeld ? FELDER[regelfeld] ?? regelfeld : undefined;
}
