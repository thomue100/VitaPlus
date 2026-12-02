import { FormularDef } from './formular-typen';
import { f, o } from './formular-katalog';

const jaNein = o(['JA', 'Ja'], ['NEIN', 'Nein']);
const nichtKein = { feld: 'unfallart', nichtIn: ['KEIN'] };

/**
 * Fragebögen, die die Kasse anstößt und per Brief mit Einmal-PIN verschickt (bzw. im Konto als Aufgabe zeigt). Sie stehen in
 * keiner Antragsliste und lassen sich nicht als normaler Antrag einreichen.
 */
export const EINMALFORMULARE: FormularDef[] = [
  // ------------------------------------------------------------ Bestandsprüfung Familienversicherung (§ 10 SGB V)
  {
    code: 'BESTANDSPRUEFUNG_FAMILIE', titel: 'Bestandsprüfung Familienversicherung', kurz: 'Bestandsprüfung Familie', kategorie: 'FAMILIE',
    zustaendig: 'Mitgliedschaft & Beiträge', bearbeitungTage: 14, entwurfErlaubt: true, suchbegriffe: [], lebenslagen: [],
    hinweis: 'Wir prüfen, ob die Voraussetzungen der beitragsfreien Familienversicherung für Ihre Angehörigen weiter vorliegen (§ 10 SGB V). Bitte machen Sie die Angaben für jede Person.',
    folgeHinweis: 'Ohne Ihre Angaben können wir die Voraussetzungen nicht prüfen. Die Familienversicherung Ihrer Angehörigen endet dann zum Monatsende; wir bieten ihnen eine eigene Versicherung an.',
    schritte: [
      { titel: 'Ihre Angehörigen', felder: [
        { name: 'angehoerige', label: 'Familienversicherte Angehörige', typ: 'liste', pflicht: true, minEintraege: 1, maxEintraege: 8, eintragBezeichnung: 'Angehörige/r', breit: true,
          unterfelder: [
            { name: 'angehoeriger', label: 'Angehörige/r', typ: 'kind', pflicht: true },
            f.radio('status', 'Aktueller Status', o(['SCHULE', 'Schule / Kita / ohne Beschäftigung'], ['AUSBILDUNG', 'Ausbildung / Studium'], ['MINIJOB', 'Minijob'],
              ['BESCHAEFTIGT', 'Sozialversicherungspflichtig beschäftigt'], ['SELBSTSTAENDIG', 'Selbstständig'])),
            f.datum('ausbildungEnde', 'Voraussichtliches Ende der Ausbildung bzw. des Studiums', { sichtbarWenn: { feld: 'status', gleich: 'AUSBILDUNG' }, nichtVergangenheit: true }),
            f.zahl('wochenstunden', 'Wochenstunden der Selbstständigkeit', { min: 0, max: 80, sichtbarWenn: { feld: 'status', gleich: 'SELBSTSTAENDIG' } }),
            f.betrag('einkommen', 'Regelmäßiges monatliches Gesamteinkommen', { min: 0, pflichtWenn: { feld: 'status', in: ['MINIJOB', 'BESCHAEFTIGT', 'SELBSTSTAENDIG'] },
              hilfe: 'Arbeitsentgelt, Gewinn, Rente, Mieteinnahmen usw. – bei Minijob, Beschäftigung oder Selbstständigkeit Pflicht.' }),
            f.check('wohnsitzAusland', 'Die Person lebt inzwischen im Ausland'),
            f.check('geschieden', 'Die Ehe bzw. eingetragene Lebenspartnerschaft wurde geschieden bzw. aufgehoben', { hilfe: 'Nur bei Ehe- oder Lebenspartnern.' }),
            f.check('anderweitigVersichert', 'Die Person ist inzwischen anderweitig versichert'),
          ] },
      ] },
      { titel: 'Weitere Änderungen', felder: [
        f.lang('bemerkung', 'Gibt es weitere Änderungen, die wir wissen sollten?', { pflicht: false, minLaenge: 0, maxLaenge: 1000 }),
      ] },
    ],
  },
  // ------------------------------------------------------------ Unfallfragebogen (§ 294a SGB V, § 116 SGB X)
  {
    code: 'UNFALLFRAGEBOGEN', titel: 'Fragebogen zu einem Unfall oder einer Verletzung', kurz: 'Unfallfragebogen', kategorie: 'LEISTUNG',
    zustaendig: 'Leistungen', bearbeitungTage: 14, entwurfErlaubt: true, suchbegriffe: [], lebenslagen: [],
    hinweis: 'Uns liegt eine Abrechnung mit dem Hinweis auf einen Unfall oder eine Verletzung vor (§ 294a SGB V). Hat eine andere Person oder Stelle den Schaden verursacht, holen wir die Kosten dort zurück (§ 116 SGB X) – für Sie entstehen dadurch keine Nachteile. Bitte antworten Sie auch, wenn kein Unfall vorlag.',
    folgeHinweis: 'Ohne Ihre Angaben können wir nicht klären, ob eine andere Stelle die Kosten tragen muss. Sie sind zur Mitwirkung verpflichtet (§ 60 SGB I); wir melden uns telefonisch oder entscheiden nach Aktenlage.',
    schritte: [
      { titel: 'Was ist passiert?', felder: [
        f.person('person', 'Wer wurde behandelt?'),
        f.radio('unfallart', 'Wodurch kam es zur Behandlung?', o(['VERKEHR', 'Verkehrsunfall'], ['ARBEIT', 'Arbeits- oder Wegeunfall'], ['SCHULE', 'Unfall in Schule, Hochschule oder Kita'],
          ['SPORT', 'Sport- oder Freizeitunfall'], ['HAUS', 'Unfall im Haushalt'], ['GEWALT', 'Verletzung durch eine andere Person'], ['TIER', 'Tierbiss oder Verletzung durch ein Tier'],
          ['BEHANDLUNG', 'Möglicher Behandlungsfehler'], ['KEIN', 'Es lag kein Unfall vor'])),
        f.datum('unfalldatum', 'Wann ist es passiert?', { sichtbarWenn: nichtKein, nichtZukunft: true }),
        f.text('unfallort', 'Wo ist es passiert? (Ort, Straße)', { sichtbarWenn: nichtKein, pflicht: false }),
        f.lang('hergang', 'Bitte schildern Sie kurz, was passiert ist', { sichtbarWenn: nichtKein }),
        f.lang('erlaeuterung', 'Wodurch kam es zur Behandlung? (optional)', { sichtbarWenn: { feld: 'unfallart', gleich: 'KEIN' }, pflicht: false, minLaenge: 0 }),
      ] },
      { titel: 'Verkehrsunfall', sichtbarWenn: { feld: 'unfallart', gleich: 'VERKEHR' }, felder: [
        f.radio('rolle', 'Wie waren Sie beteiligt?', o(['FAHRER', 'Fahrer/in'], ['MITFAHRER', 'Mitfahrer/in'], ['RAD', 'Radfahrer/in'], ['FUSS', 'Fußgänger/in'])),
        f.radio('polizei', 'Hat die Polizei den Unfall aufgenommen?', jaNein),
        f.text('polizeiAktenzeichen', 'Dienststelle und Aktenzeichen der Polizei', { pflicht: false, sichtbarWenn: { feld: 'polizei', gleich: 'JA' } }),
        f.radio('verursacher', 'Wer hat den Unfall verursacht?', o(['ICH', 'Ich selbst'], ['ANDERE', 'Eine andere Person'], ['UNKLAR', 'Ist noch unklar'])),
        f.text('gegnerName', 'Name des Unfallgegners', { sichtbarWenn: { feld: 'verursacher', in: ['ANDERE', 'UNKLAR'] }, pflicht: false }),
        f.text('gegnerKennzeichen', 'Kennzeichen des Unfallgegners', { sichtbarWenn: { feld: 'verursacher', in: ['ANDERE', 'UNKLAR'] }, pflicht: false }),
        f.text('gegnerVersicherung', 'Haftpflichtversicherung des Unfallgegners', { sichtbarWenn: { feld: 'verursacher', in: ['ANDERE', 'UNKLAR'] }, pflicht: false }),
        f.text('schadennummer', 'Schadennummer (falls bekannt)', { sichtbarWenn: { feld: 'verursacher', in: ['ANDERE', 'UNKLAR'] }, pflicht: false }),
      ] },
      { titel: 'Arbeits- oder Wegeunfall', sichtbarWenn: { feld: 'unfallart', gleich: 'ARBEIT' }, felder: [
        f.info('Für Arbeits- und Wegeunfälle ist die gesetzliche Unfallversicherung zuständig (Berufsgenossenschaft bzw. Unfallkasse). Wir klären die Kosten direkt mit ihr – Sie müssen nichts weiter tun.'),
        f.text('arbeitgeber', 'Arbeitgeber (Name und Ort)'),
        f.radio('wegeunfall', 'Geschah der Unfall auf dem Weg zur oder von der Arbeit?', jaNein),
        f.radio('arbeitgeberGemeldet', 'Haben Sie den Unfall Ihrem Arbeitgeber gemeldet?', jaNein),
      ] },
      { titel: 'Schule, Hochschule oder Kita', sichtbarWenn: { feld: 'unfallart', gleich: 'SCHULE' }, felder: [
        f.info('Für Unfälle in Schule, Hochschule und Kita – auch auf dem Weg dorthin – ist die Unfallkasse zuständig. Wir klären die Kosten direkt mit ihr.'),
        f.text('schule', 'Name und Ort der Einrichtung'),
        f.radio('einrichtungGemeldet', 'Wurde der Unfall der Einrichtung gemeldet?', jaNein),
      ] },
      { titel: 'War jemand anderes beteiligt?', sichtbarWenn: { feld: 'unfallart', in: ['SPORT', 'HAUS'] }, felder: [
        f.text('sportart', 'Sportart oder Tätigkeit', { pflicht: false }),
        f.radio('fremdbeteiligt', 'Hat eine andere Person, ein Vermieter oder ein fehlerhaftes Produkt den Unfall verursacht?', jaNein),
        f.text('beteiligterName', 'Name der verantwortlichen Person oder Firma', { sichtbarWenn: { feld: 'fremdbeteiligt', gleich: 'JA' } }),
        f.text('beteiligterVersicherung', 'Deren Haftpflichtversicherung (falls bekannt)', { sichtbarWenn: { feld: 'fremdbeteiligt', gleich: 'JA' }, pflicht: false }),
      ] },
      { titel: 'Verletzung durch eine andere Person', sichtbarWenn: { feld: 'unfallart', gleich: 'GEWALT' }, felder: [
        f.radio('anzeige', 'Haben Sie Anzeige erstattet?', jaNein),
        f.text('anzeigeAktenzeichen', 'Dienststelle und Aktenzeichen', { pflicht: false, sichtbarWenn: { feld: 'anzeige', gleich: 'JA' } }),
        f.radio('taeterBekannt', 'Ist die Person bekannt?', jaNein),
        f.text('taeterName', 'Name der Person (falls bekannt)', { pflicht: false, sichtbarWenn: { feld: 'taeterBekannt', gleich: 'JA' } }),
        f.info('Opfer einer Gewalttat können zusätzlich Leistungen der Sozialen Entschädigung erhalten (SGB XIV). Wir beraten Sie gern.'),
      ] },
      { titel: 'Tierbiss oder Verletzung durch ein Tier', sichtbarWenn: { feld: 'unfallart', gleich: 'TIER' }, felder: [
        f.text('tierart', 'Um welches Tier handelte es sich?'),
        f.radio('halterBekannt', 'Ist die Halterin bzw. der Halter bekannt?', jaNein),
        f.text('halterName', 'Name und Anschrift der Halterin bzw. des Halters', { sichtbarWenn: { feld: 'halterBekannt', gleich: 'JA' } }),
        f.text('halterVersicherung', 'Tierhalterhaftpflicht (falls bekannt)', { sichtbarWenn: { feld: 'halterBekannt', gleich: 'JA' }, pflicht: false }),
      ] },
      { titel: 'Möglicher Behandlungsfehler', sichtbarWenn: { feld: 'unfallart', gleich: 'BEHANDLUNG' }, felder: [
        f.text('praxis', 'Praxis oder Krankenhaus'),
        f.datum('behandlungsdatum', 'Wann fand die Behandlung statt?', { nichtZukunft: true }),
        f.info('Wir unterstützen Sie bei Verdacht auf einen Behandlungsfehler, z. B. mit einem Gutachten des Medizinischen Dienstes (§ 66 SGB V). Wir melden uns bei Ihnen.'),
      ] },
    ],
  },
  // ------------------------------------------------------------ Einkommensanfrage für freiwillig Versicherte (§ 240 SGB V)
  {
    code: 'EINKOMMENSANFRAGE', titel: 'Einkommensanfrage für freiwillig Versicherte', kurz: 'Einkommensanfrage', kategorie: 'BEITRAG',
    zustaendig: 'Mitgliedschaft & Beiträge', bearbeitungTage: 10, entwurfErlaubt: true, suchbegriffe: [], lebenslagen: [],
    hinweis: 'Als freiwilliges Mitglied richten sich Ihre Beiträge nach Ihren gesamten Einnahmen (§ 240 SGB V). Bitte nennen Sie uns alle regelmäßigen Einnahmen und weisen Sie sie nach.',
    folgeHinweis: 'Ohne Nachweis setzen wir den Höchstbeitrag fest (§ 240 Abs. 1 SGB V). Reichen Sie den Nachweis innerhalb von zwölf Monaten nach, setzen wir den Beitrag rückwirkend neu fest.',
    schritte: [
      { titel: 'Ihre Einnahmen', felder: [
        f.radio('einnahmenVorhanden', 'Haben Sie eigene regelmäßige Einnahmen?', jaNein),
        { name: 'einnahmen', label: 'Einnahmen je Monat', typ: 'liste', pflicht: true, minEintraege: 1, maxEintraege: 8, eintragBezeichnung: 'Einnahme', breit: true,
          sichtbarWenn: { feld: 'einnahmenVorhanden', gleich: 'JA' },
          unterfelder: [
            f.wahl('art', 'Art', o(['GEWINN', 'Gewinn aus selbstständiger Tätigkeit'], ['ARBEITSENTGELT', 'Arbeitsentgelt (z. B. Minijob, Teilzeit)'], ['RENTE', 'Rente'],
              ['VERSORGUNG', 'Versorgungsbezüge (Betriebsrente, Pension)'], ['VERMIETUNG', 'Vermietung und Verpachtung'], ['KAPITAL', 'Kapitalerträge'], ['SONSTIGE', 'Sonstige Einnahmen'])),
            f.betrag('betrag', 'Betrag im Monat (brutto)', { min: 0.01, max: 1000000 }),
          ] },
      ] },
      { titel: 'Nachweis', felder: [
        f.radio('nachweisart', 'Wie weisen Sie Ihre Einnahmen nach?', o(['STEUERBESCHEID', 'Mit dem letzten Einkommensteuerbescheid'],
          ['ERKLAERUNG', 'Erklärung über die voraussichtlichen Einnahmen (z. B. neu selbstständig)'])),
        f.datei('steuerbescheid', 'Einkommensteuerbescheid', { sichtbarWenn: { feld: 'nachweisart', gleich: 'STEUERBESCHEID' }, maxDateien: 3 }),
        f.info('Wir setzen den Beitrag dann vorläufig fest und endgültig, sobald der Steuerbescheid vorliegt (§ 240 Abs. 4a SGB V).'),
      ] },
    ],
  },
  // ------------------------------------------------------------ Statusklärung nach Ende der Pflichtversicherung (§ 188 Abs. 4 SGB V)
  {
    code: 'STATUSKLAERUNG', titel: 'Wie sind Sie künftig versichert?', kurz: 'Statusklärung', kategorie: 'MITGLIEDSCHAFT',
    zustaendig: 'Mitgliedschaft & Beiträge', bearbeitungTage: 10, entwurfErlaubt: true, suchbegriffe: [], lebenslagen: [],
    hinweis: 'Ihre bisherige Pflichtversicherung ist beendet (z. B. Ende der Beschäftigung oder des Leistungsbezugs). Bitte teilen Sie uns mit, wie es weitergeht – dann klären wir Ihren Versicherungsschutz.',
    folgeHinweis: 'Ohne Ihre Antwort setzt sich Ihre Versicherung als freiwillige Mitgliedschaft fort (obligatorische Anschlussversicherung, § 188 Abs. 4 SGB V); bis zum Nachweis Ihrer Einnahmen gilt der Höchstbeitrag. Sind Sie anderweitig abgesichert, können Sie mit Nachweis austreten.',
    schritte: [
      { titel: 'Was folgt?', felder: [
        f.datum('endeDatum', 'Bis wann bestand die bisherige Versicherung?', { maxTageZurueck: 730, maxTageVoraus: 92 }),
        f.radio('folge', 'Was folgt bei Ihnen?', o(['BESCHAEFTIGUNG', 'Eine neue Beschäftigung'], ['LEISTUNG', 'Arbeitslosengeld oder Bürgergeld'], ['STUDIUM', 'Ein Studium'],
          ['RENTE', 'Eine Rente'], ['FAMILIE', 'Familienversicherung über Ehe-/Lebenspartner oder Eltern'], ['AUSLAND', 'Ein Umzug ins Ausland'],
          ['PRIVAT', 'Eine private Krankenversicherung'], ['NICHTS', 'Nichts davon'])),
      ] },
      { titel: 'Neue Beschäftigung', sichtbarWenn: { feld: 'folge', gleich: 'BESCHAEFTIGUNG' }, felder: [
        f.text('arbeitgeber', 'Arbeitgeber (Name und Ort)'),
        f.datum('beginnBeschaeftigung', 'Beginn der Beschäftigung', { maxTageZurueck: 730, maxTageVoraus: 365 }),
        f.radio('minijob', 'Handelt es sich um einen Minijob?', jaNein),
      ] },
      { titel: 'Leistungsbezug', sichtbarWenn: { feld: 'folge', gleich: 'LEISTUNG' }, felder: [
        f.radio('leistung', 'Welche Leistung beziehen Sie?', o(['ALG', 'Arbeitslosengeld (Agentur für Arbeit)'], ['BUERGERGELD', 'Bürgergeld (Jobcenter)'])),
        f.datum('beginnLeistung', 'Beginn des Leistungsbezugs', { maxTageZurueck: 730, maxTageVoraus: 365 }),
      ] },
      { titel: 'Studium', sichtbarWenn: { feld: 'folge', gleich: 'STUDIUM' }, felder: [
        f.text('hochschule', 'Hochschule'),
        f.datum('beginnStudium', 'Beginn des Semesters', { maxTageZurueck: 730, maxTageVoraus: 365 }),
      ] },
      { titel: 'Rente', sichtbarWenn: { feld: 'folge', gleich: 'RENTE' }, felder: [
        f.radio('rentenart', 'Welche Rente?', o(['ALTER', 'Altersrente'], ['ERWERBSMINDERUNG', 'Erwerbsminderungsrente'], ['HINTERBLIEBENE', 'Hinterbliebenenrente'])),
        f.datum('rentenantrag', 'Wann haben Sie die Rente beantragt?', { nichtZukunft: true, maxTageZurueck: 730 }),
      ] },
      { titel: 'Familienversicherung', sichtbarWenn: { feld: 'folge', gleich: 'FAMILIE' }, felder: [
        f.radio('beziehung', 'Über wen wären Sie familienversichert?', o(['EHEPARTNER', 'Ehepartner/in'], ['LEBENSPARTNER', 'Eingetragene/r Lebenspartner/in'], ['KIND', 'Über meine Eltern'])),
        f.text('mitgliedName', 'Name des Mitglieds'),
        f.text('mitgliedKasse', 'Krankenkasse des Mitglieds'),
        f.radio('taetigkeit', 'Was machen Sie derzeit?', o(['NICHT_ERWERBSTAETIG', 'Nicht erwerbstätig'], ['AUSBILDUNG', 'Schule, Ausbildung oder Studium'], ['MINIJOB', 'Minijob'],
          ['ERWERBSTAETIG', 'Erwerbstätig'])),
        f.betrag('einkommenMonat', 'Regelmäßiges monatliches Gesamteinkommen', { min: 0, hilfe: 'Arbeitsentgelt, Gewinn, Rente usw.; ohne Einkommen 0 eintragen.' }),
      ] },
      { titel: 'Umzug ins Ausland', sichtbarWenn: { feld: 'folge', gleich: 'AUSLAND' }, felder: [
        f.text('land', 'In welches Land?'),
        f.datum('wegzug', 'Datum des Umzugs', { maxTageZurueck: 730, maxTageVoraus: 365 }),
        f.radio('dauerhaft', 'Ziehen Sie dauerhaft ins Ausland?', jaNein),
      ] },
      { titel: 'Private Krankenversicherung', sichtbarWenn: { feld: 'folge', gleich: 'PRIVAT' }, felder: [
        f.text('versicherung', 'Name der privaten Krankenversicherung'),
        f.datum('beginnPrivat', 'Versicherungsbeginn', { maxTageZurueck: 730, maxTageVoraus: 365 }),
        f.datei('nachweis', 'Versicherungsbestätigung', { maxDateien: 2, hilfe: 'Ohne Nachweis ist ein Austritt nicht möglich (§ 188 Abs. 4 SGB V).' }),
      ] },
    ],
  },
];

export function einmalformular(code: string): FormularDef | undefined {
  return EINMALFORMULARE.find(x => x.code === code);
}
