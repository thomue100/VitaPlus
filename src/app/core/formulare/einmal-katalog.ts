import { FormularDef } from './formular-typen';
import { f, o } from './formular-katalog';

/**
 * Fragebögen, die die Kasse anstößt und per Brief mit Einmal-PIN verschickt (bzw. im Konto als Aufgabe zeigt). Sie stehen in
 * keiner Antragsliste und lassen sich nicht als normaler Antrag einreichen.
 */
export const EINMALFORMULARE: FormularDef[] = [
  {
    code: 'UNFALLFRAGEBOGEN', titel: 'Fragebogen zu einem Unfall oder einer Verletzung', kurz: 'Unfallfragebogen', kategorie: 'LEISTUNG',
    zustaendig: 'Leistungen', bearbeitungTage: 14, entwurfErlaubt: true, suchbegriffe: [], lebenslagen: [],
    hinweis: 'Uns liegt eine Abrechnung mit dem Hinweis auf einen Unfall oder eine Verletzung vor. Bitte beantworten Sie die Fragen – auch wenn kein Unfall vorlag.',
    schritte: [{ titel: 'Was ist passiert?', felder: [
      f.radio('unfallart', 'Wodurch kam es zur Behandlung?', o(['VERKEHR', 'Verkehrsunfall'], ['ARBEIT', 'Arbeits- oder Wegeunfall'], ['SCHULE', 'Unfall in Schule, Hochschule oder Kita'],
        ['SPORT', 'Sport- oder Freizeitunfall'], ['HAUS', 'Unfall im Haushalt'], ['GEWALT', 'Verletzung durch eine andere Person'], ['TIER', 'Tierbiss oder Verletzung durch ein Tier'],
        ['BEHANDLUNG', 'Möglicher Behandlungsfehler'], ['KEIN', 'Es lag kein Unfall vor'])),
      f.datum('unfalldatum', 'Wann ist es passiert?', { sichtbarWenn: { feld: 'unfallart', nichtIn: ['KEIN'] }, nichtZukunft: true }),
      f.lang('hergang', 'Bitte schildern Sie kurz, was passiert ist', { sichtbarWenn: { feld: 'unfallart', nichtIn: ['KEIN'] } }),
    ] }],
  },
];

export function einmalformular(code: string): FormularDef | undefined {
  return EINMALFORMULARE.find(x => x.code === code);
}
