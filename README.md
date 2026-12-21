# VitaPlus – Online-Geschäftsstelle

Web-Frontend der Online-Geschäftsstelle der (fiktiven) VitaPlus Krankenkasse für Versicherte, Sachbearbeitung und Administration.
Im selben Repository liegen zwei getrennte Anwendungen mit eigenem Einstieg: VitaSale, das interne Werkzeug für Vertrieb und
Kundenservice, und das Partnerportal für externe Vertriebspartner.

## Einstiege

| Anwendung | Einstieg | Für |
|---|---|---|
| Online-Geschäftsstelle (VitaPlus) | `/anmelden` | Versicherte, Sachbearbeitung, Administration |
| VitaSale | `/vertrieb/anmelden` | interne Rollen von Vertrieb, Partnermanagement, Kundenservice, Marketing und Controlling |
| Partnerportal | `/partnerportal/anmelden` | Partnerunternehmen und Vermittler |

Die Anwendungen verlinken nicht aufeinander. Jede Anmeldung nimmt nur die Konten ihrer Anwendung an (das Frontend schickt den
Einstieg mit, das Backend weist andere Konten ab), und jeder Einstieg zeigt im Demo-Betrieb nur seine eigenen Testzugänge.

## Voraussetzungen

- Node.js 22 (LTS) oder neuer
- npm 10

## Entwicklung

Das Frontend braucht immer ein laufendes Backend (Repository `VitaPlus-backend`). Die Fachlogik liegt nur dort.

```bash
npm install
npm start
```

Danach unter http://localhost:4200 öffnen. Gegen welches Backend die Anwendung läuft, steht in `public/konfiguration.json`
(siehe [Backend-Anbindung](#backend-anbindung)). Ausgeliefert zeigt sie auf das bereitgestellte Backend:

```json
{ "backend": { "basisUrl": "https://vitaplus-backend-latest.onrender.com" }, "demo": true }
```

**Gegen ein lokales Backend:** das Backend im Demo-Betrieb starten (README des Backends, Port 8080) und
`public/konfiguration.json` lokal so ändern (nicht einchecken):

```json
{ "backend": { "basisUrl": "http://localhost:8080" }, "demo": true }
```

Das Backend muss den Ursprung des Entwicklungsservers zulassen: `ERLAUBTE_URSPRUENGE` muss `http://localhost:4200`
enthalten (Standard des Backends).

Produktions-Build: `npm run build` (Ausgabe unter `dist/`).

## Backend

Alle Aufrufe an `/api/**` gehen an das Backend. Daten, Sitzungen und hochgeladene Dateien liegen dort.

- **Formular-Service:** Online-Anträge werden als JSON Schema und UI Schema ausgeliefert
  (`GET /api/formulare/{code}/definition`) und im Frontend mit [JSON Forms](https://jsonforms.io) und einem eigenen
  Renderer-Set (`src/app/shared/json-forms`) dargestellt. Die Schema-Prüfung im Browser übernimmt statt AJV ein eigener
  Prüfer ohne Codeerzeugung (`schema-pruefung.ts`), weil die Content-Security-Policy `eval` verbietet; Fehler haben
  dieselbe Form wie bei AJV. Jeder Schritt wird zusätzlich serverseitig vorgeprüft (`POST /api/formulare/{code}/pruefung`).
- **Weiterverarbeitung:** Eingegangene Anliegen verarbeitet das Backend im Hintergrund.
- **Versand:** E-Mails, SMS und Briefe der Kasse landen in der Demo im Postausgang, erreichbar über den Knopf „Demo: E-Mail, SMS & Testdaten“
  rechts unten in der Anwendung.

## Demo-Zugänge

Online-Geschäftsstelle (`/anmelden`); die Zugänge von VitaSale und dem Partnerportal stehen in deren Abschnitten.

| Rolle | Kennung | Passwort | Schlüssel der Authenticator-App |
|---|---|---|---|
| Versicherte | anna.schmidt@example.de | VitaPlus2026! | – |
| Versicherter | max.mustermann@example.de | Sicher#2026 | `KZUXIYKQNR2XGRDFNVXS2TLBPAWTAMBR` |
| Versicherte | erika.weber@example.de | Erika!Weber1 | – |
| Versicherter | jonas.klein@example.de | Jonas#Klein9 | – |
| Versicherter | paul.weber@example.de | Paul#Weber90 | – |
| Sachbearbeitung | sabine.mueller@vitaplus.de | Sachbearbeitung1! | `KZUXIYKQNR2XGRDFNVXS2U3BMJUW4ZJR` |
| Sachbearbeitung | nicole.hartmann@vitaplus.de | Mitgliedschaft1! | `KZUXIYKQNR2XGRDFNVXS2TTJMNXWYZJR` |
| Sachbearbeitung | oemer.arslan@vitaplus.de | Pflegekasse1! | `KZUXIYKQNR2XGRDFNVXS2T3FNVSXEMBR` |
| Teamleitung | kai.brandt@vitaplus.de | Teamleitung1! | `KZUXIYKQNR2XGRDFNVXS2S3BNEWTAMBR` |
| Administration | admin@vitaplus.de | Administration1! | `KZUXIYKQNR2XGRDFNVXS2QLENVUW4MBR` |

Die Zugänge können auf der Anmeldeseite des jeweiligen Einstiegs unter „Testzugänge für die Demo“ per Klick übernommen werden.

Der zweite Faktor ist eine Authenticator-App (TOTP, 6 Ziffern, 30 Sekunden). Im Demo-Betrieb zeigen die
Liste der Testzugänge und die Code-Seite den aktuellen Code an; jeder Code gilt nur einmal. Wer eine echte App nutzen möchte,
trägt den Schlüssel aus der Tabelle ein. Unter Einstellungen → Sicherheit lässt sich die App für jedes Konto einrichten
(QR-Code, danach zehn Wiederherstellungscodes für den Notfall). Mitarbeitende ohne eingerichtete App werden dorthin geleitet.

Anmeldung mit GesundheitsID/Online-Ausweis über den Demo-Identitätsdienst: Die Testausweise mit PIN stehen in der
Demo-Umgebung unter „Testausweise“.

Eigenes Konto: Über „Mitglied werden“ einen Antrag stellen. Nach der Annahme kommt die Mitgliedsbestätigung mit
Versichertennummer per E-Mail (Demo-Postausgang); der Link darin führt zur Registrierung.

Für die Registrierung vorgesehene Mitgliedschaften (noch ohne Online-Zugang):

| Versichertennummer | Geburtsdatum |
|---|---|
| E111222333 | 12.04.1995 |
| F444555666 | 30.09.2001 |
| G777888999 | 01.12.1988 |

## Demo-Umgebung

Der Knopf „Demo: E-Mail, SMS & Testdaten“ öffnet zwei Reiter:

- **E-Mail & SMS:** alles, was die Kasse verschickt (Sicherheitscodes, Bestätigungen, Briefe, Benachrichtigungen)
- **Testdaten:** eine Stunde vorspulen (Hintergrundverarbeitung, Zahlläufe und Antworten des Service-Teams laufen sofort weiter),
  Beispielfälle für das angemeldete Konto anlegen (offene Rückfrage, Ablehnung, Teilerstattung), eine Störung simulieren
  (Antragsannahme antwortet mit HTTP 503) und alle Daten auf den Ausgangszustand zurücksetzen. Außerdem: Fragebögen per Brief
  anstoßen (siehe unten) und das Demo-Datum um 30 Tage, ein Jahr oder bis zum 31.12. vorspulen
- **Andere Krankenkasse (Demo):** simuliert die Gegenstelle im elektronischen Meldeverfahren beim Kassenwechsel. Offene Meldungen
  lassen sich bestätigen („Kündigungsbestätigung eingehen lassen“ bzw. „Aufnahme bestätigen“) oder ablehnen; ohne Antwort antwortet
  sie nach Ablauf der Rückmeldefrist von 14 Tagen von selbst. „Zusatzbeitrag erhöhen“ kündigt eine Erhöhung zum nächsten Monat an und
  schickt allen Mitgliedern einen Hinweisbrief auf das Sonderkündigungsrecht. Den Stand eines Wechsels zeigt „Meine Versicherung“.

Hochgeladene Dateien liegen im Backend und lassen sich im Dokumentbetrachter öffnen.
Angefangene Formulare werden sieben Tage lang im Browser zwischengespeichert.

## VitaSale (Vertrieb)

Internes CRM des Vertriebs unter `/vertrieb`, mit eigener Anmeldung (`/vertrieb/anmelden`, Authenticator-App Pflicht), eigener Shell und
eigener Navigation (Pipeline, Leads, Cockpit, „Neuer Lead“).
Leads und Pipeline sehen Vertrieb, Außendienst und Vertriebsleitung; das Partnermanagement sehen Partnerbetreuung, Compliance und
Vertriebsleitung, die Vergütung sehen Abrechnung, Compliance und Vertriebsleitung, die Revision liest nur das Protokoll. Alles liegt in `src/app/vertrieb`. Mit der
Online-Geschäftsstelle teilt sich VitaSale nur die Sitzung, HTTP-Interceptoren, Symbole und Gestaltung; `app.routes.ts` hängt beide
Bereiche als Elternrouten unter ein Router-Outlet. Später lässt sich der Ordner deshalb als eigene Anwendung ausliefern.

Demo-Zugänge (auch unter „Testzugänge für die Demo“ auf `/vertrieb/anmelden`):

| Rolle | Kennung | Passwort | Schlüssel der Authenticator-App |
|---|---|---|---|
| Vertrieb (Ost) | lena.vogt@vitaplus.de | Vertrieb#Lena1 | `KZUXIYKQNR2XGRDFNVXS2TDFNZQS2MBR` |
| Vertrieb (Nord, West) | tobias.brandt@vitaplus.de | Vertrieb#Tobias1 | `KZUXIYKQNR2XGRDFNVXS2VDPMJUWC4ZR` |
| Vertrieb (Süd) | miriam.schaefer@vitaplus.de | Vertrieb#Miriam1 | `KZUXIYKQNR2XGRDFNVXS2TLJOJUWC3JR` |
| Außendienst (Ost) | jan.kowalski@vitaplus.de | Aussendienst#Jan1 | `KZUXIYKQNR2XGRDFNVXS2STBNYWTAMBR` |
| Vertriebsleitung | petra.albrecht@vitaplus.de | Vertriebsleitung#1 | `KZUXIYKQNR2XGRDFNVXS2UDFORZGCMBR` |
| Partnerbetreuung (Ost, Nord) | svenja.kraemer@vitaplus.de | Partner#Svenja1 | `KZUXIYKQNR2XGRDFNVXS2U3WMVXGUYJR` |
| Partnerbetreuung (West, Süd) | malte.jansen@vitaplus.de | Partner#Malte1 | `KZUXIYKQNR2XGRDFNVXS2TLBNR2GKMBR` |
| Compliance | hanna.berger@vitaplus.de | Compliance#Hanna1 | `KZUXIYKQNR2XGRDFNVXS2SDBNZXGCMBR` |
| Compliance | robert.kuehn@vitaplus.de | Compliance#Robert1 | `KZUXIYKQNR2XGRDFNVXS2UTPMJSXE5BR` |
| Revision (nur Protokoll) | ingrid.vossberg@vitaplus.de | Revision#Ingrid1 | `KZUXIYKQNR2XGRDFNVXS2SLOM5ZGSZBR` |
| Abrechnung | katrin.lorenz@vitaplus.de | Abrechnung#Katrin1 | `KZUXIYKQNR2XGRDFNVXS2S3BORZGS3RR` |
| Abrechnung | oliver.brandes@vitaplus.de | Abrechnung#Oliver1 | `KZUXIYKQNR2XGRDFNVXS2T3MNF3GK4RR` |
| Kundenberatung | lisa.hoffmann@vitaplus.de | Kundenberatung#Lisa1 | `KZUXIYKQNR2XGRDFNVXS2TDJONQS2MBR` |
| Kundenberatung | deniz.yildiz@vitaplus.de | Kundenberatung#Deniz1 | `KZUXIYKQNR2XGRDFNVXS2RDFNZUXUMBR` |
| Servicecenter | mona.fischer@vitaplus.de | Servicecenter#Mona1 | `KZUXIYKQNR2XGRDFNVXS2TLPNZQS2MBR` |
| Teamleitung Kundenservice | thomas.reuter@vitaplus.de | Teamleitung#Thomas1 | `KZUXIYKQNR2XGRDFNVXS2VDIN5WWC4ZR` |
| CRM-Administration | carina.wolff@vitaplus.de | CrmAdmin#Carina1 | `KZUXIYKQNR2XGRDFNVXS2Q3BOJUW4YJR` |
| Wissensredaktion | jana.koehler@vitaplus.de | Wissen#Jana1 | `KZUXIYKQNR2XGRDFNVXS2STBNZQS2MBR` |
| Beschwerdemanagement | sabine.krause@vitaplus.de | Beschwerde#Sabine1 | `KZUXIYKQNR2XGRDFNVXS2S3SMF2XGZJR` |
| Marketing | vanessa.kessler@vitaplus.de | Marketing#Vanessa1 | `KZUXIYKQNR2XGRDFNVXS2VTBNZSXG43B` |
| Vertriebscontrolling | nora.brueckner@vitaplus.de | Controlling#Nora1 | `KZUXIYKQNR2XGRDFNVXS2TTPOJQS2MBR` |

- **Pipeline:** Kanban-Board über alle Status. Karten lassen sich ziehen oder mit „Weiter“ verschieben, „Verloren“ fragt nach dem Grund.
  Karten ohne Einwilligung und überfällige Wiedervorlagen (Ampel) sind markiert.
- **Leads:** Liste mit Filtern (Status, Quelle, Zuständige, Gebiet, Zeitraum, Einwilligung) und Suche. Die Filter stehen in der URL.
- **Lead:** Stammdaten, Herkunft und Einwilligung, Statusaktionen, „Kontakt erfassen“ (mit Erklärung, wenn er gesperrt ist), Wiedervorlage,
  Notizen, Beitritt (Mitgliedsantrag verknüpfen oder Einladung senden) und Historie.
- **Anlegen/Bearbeiten:** Die Fehlermeldungen des Backends erscheinen am Feld. Bei einer möglichen Dublette gibt es eine Rückfrage
  „trotzdem speichern“.
- **Cockpit:** Kennzahlen, Balken je Status und Quelle, Abschlussquote je Quelle und eine Tabellenansicht.

**Partnermanagement** (`src/app/vertrieb/partner`):

- **Partner:** Liste mit Filtern (Typ, Status, Region, Betreuung, Vertragsablauf) und Suche, Filter in der URL. Die Partnerbetreuung sieht
  die Partner ihrer Gebiete und die eigenen; fremde Partner sind „nicht gefunden“.
- **Partner-Detail:** Reiter Übersicht (Stammdaten, Ansprechpartner, Lebenszyklus, Nachweise mit Upload), Vermittler, Verträge
  (Versionen mit Dokument, Einreichen, Freigabe, Ablehnung, Kündigung), Betreuung (Kontakte, Termine, Aufgaben), Bewertung und
  Vermittlungen, Historie aus dem Revisionsprotokoll.
- **Vermittler-Detail:** Angaben, Berechtigungszeitraum, Nachweise, Lebenszyklus und ob Vermittlungen möglich sind.
- **Partner-Dashboard:** Kennzahlen, ausstehende Freigaben, Vertragsabläufe, Sperren, fällige Aufgaben, Partner je Status und Typ.
- **Protokoll:** alle Änderungen mit Person, Rolle und Grund, Filter und Prüfung der Hash-Kette.
- **Partnertypen:** Pflichtnachweise und Regeln je Typ; pflegen dürfen Compliance und Vertriebsleitung.

Prüfung und Freigabe übernehmen zwei verschiedene Personen (Compliance oder Vertriebsleitung). Im Lead-Formular verlangt die Quelle
„Vermittler“ eine Vermittler-ID; Vermittler gesperrter oder nicht freigegebener Partner lehnt das Backend am Feld ab.

**Vergütung** (`src/app/vertrieb/verguetung`, Startseite der Rolle Abrechnung):

- **Vermittlungen:** Kennzahlen als Filterknöpfe, Liste mit Leadstatus und Vergütungsstatus, Filter in der URL.
- **Vermittlung:** Zuordnung (Vermittler, Partner, Zeitstempel, Herkunft, Klärung), Stand bei der Übermittlung, Berechnungsgrundlage
  (Modell, Höchstbetrag mit Herleitung) oder Mängel, Aktionen je Rolle (Prüfen, Freigeben, Zurückweisen, Stornieren; Compliance:
  Zuordnung bestätigen, verwerfen, korrigieren), Buchungen und Verlauf.
- **Abrechnungen:** Abrechnungen je Partner und Monat, Bankverbindungen zur Freigabe, CSV-Export an die Finanzbuchhaltung. Im Detail
  Rechnung mit Beleg erfassen oder Gutschrift erstellen, prüfen, zurückweisen, Zahlung freigeben, als bezahlt buchen.
- **Buchungen:** alle Buchungen mit Filtern; Korrekturbuchungen beantragen und von einer zweiten Person freigeben lassen.
- **Regelwerk:** gesetzliche Höchstbeträge des Jahres, gültige Modelle je Partnertyp, Modellanträge mit Compliance-Freigabe.
- **Kontrollen:** Kennzahlen, Auffälligkeiten, Werbebudget, dokumentierte Prüfungen.
- Partner-Detail (Reiter „Vergütung“), Vermittler-Detail und Lead-Detail zeigen die Vermittlungen und ihren Vergütungsstatus.

Die Einladung führt auf `/mitglied-werden?einladung=…`. Die Seite füllt die Angaben aus dem Lead vor und schickt das Token beim
Einreichen mit; der Lead steht danach auf „Antrag läuft“.

**Partnerportal intern** (`src/app/vertrieb/portal`, Partnerbetreuung, Compliance, Vertriebsleitung): Nachrichteneingang aus dem
Portal mit Antwort und „erledigt“, Bibliothek der Portaldokumente (Richtlinien nur Compliance und Vertriebsleitung), im Partner-Detail
der Reiter „Partnerportal“ mit Zugängen (einladen, sperren) und Nachrichten an den Partner.

**Kundenservice – Versichertenübersicht 360°** (`src/app/vertrieb/kunden`, Kundenberatung und Servicecenter): Suche nach Name,
Versichertennummer, Kunden-ID, E-Mail oder Telefonnummer (mit Geburtsdatum eingrenzbar, Suche steht in der URL), daneben die eigenen
Wiedervorlagen. Die Übersicht zeigt auf einer Seite Stammdaten, Versicherungsstatus mit Familienversicherung, Ansprechpartner,
Kontaktverlauf über alle Kanäle (neueste zuerst, Filter nach Kanal), offene und abgeschlossene Vorgänge, Beschwerden, interne
Hinweise mit Wiedervorlage, zugeordnete Aufgaben, Einwilligungen und Änderungshistorie, Kampagnen (Herkunft aus dem Vertrieb) und
Dokumente. Bearbeiten lassen sich Telefon, Mobilnummer, Sprache und Kontaktwege (mit Angabe, wie die Änderung mitgeteilt wurde),
ein Widerruf von Werbe-Einwilligungen und interne Hinweise. Das Servicecenter sieht nichts mit Leistungs- oder Gesundheitsbezug
(Leistungsvorgänge nur als „Leistungsvorgang“, keine Nachrichteninhalte, kein Pflegegrad, keine Bonuspunkte). Kommen die Daten
nicht aktuell aus dem Bestand, kennzeichnet ein Hinweis den Stand des letzten Abgleichs; in der Demo lässt sich das über
„Demo: Bestand nicht erreichbar schalten“ ausprobieren.

**Kundenservice – Kontaktcenter** (`/vertrieb/kontakte`, Kundenberatung und Servicecenter): Eingang aller Kanäle mit Filtern, Kontakt
erfassen und – in der Demo – Beispiel-Eingänge simulieren; Telefonie mit Warteschlangen, „Anruf simulieren“ (bekannte Nummern:
030 1234567 Anna Schmidt, 0152 9876543 Max Mustermann), Annahme, Identifikation und Gesprächsleiste in der Versichertenübersicht;
Rückrufliste mit Ergebnis je Versuch; Statistik für 1, 7 oder 30 Tage. Im Kontakt: Zuordnung zu Person und offenem Vorgang
(automatisch oder von Hand), Hinweis auf doppelte Anliegen, Notizen, Weiterleitung, Status, Eingangsbestätigung und der
Kommunikationsstatus. In der Versichertenübersicht stehen unter „Mit der Person kommunizieren“ Nachricht (mit Vorlagen), Rückruf,
Beratungstermin und Kontakt erfassen. Telefonie ist simuliert, Gespräche werden nicht aufgezeichnet.

**Kundenservice – Vorgänge** (`/vertrieb/vorgaenge`, Kundenberatung, Servicecenter und Teamleitung): Arbeitskorb mit den Ansichten
„Meine Vorgänge“, „Nicht zugewiesen“, „Alle offenen“, „Überfällig“, „Eskaliert“, „Wiedervorlage fällig“ und „Abgeschlossen“, Filtern
und den eigenen offenen Aufgaben. Ein Vorgang (Nummer `VG-Jahr-laufende Nummer`) entsteht aus der Versichertenübersicht, aus einem
Kontakt oder über „Neuer Vorgang“; er durchläuft die Schritte seines Workflows (optionale Schritte lassen sich überspringen, zurück nur
mit Begründung) und zeigt jederzeit, wer zuständig ist. Dazu Priorität, Zuweisung an Person und Abteilung, Aufgaben, Wiedervorlage,
Dokumente der Person, interne Kommentare, Verknüpfung mit einem Antrag im Fachsystem (dessen Status nur angezeigt wird – entschieden
wird in der Sachbearbeitung), Abschluss mit Vermerk und Wiedereröffnung mit Grund. Fristen sind interne Servicefristen in
Arbeitstagen und ruhen in Warteschritten; Überschreitungen werden angezeigt, Eskalationsregeln greifen automatisch (Hinweis an die
zuständige Person oder Eskalation an die Teamleitung, die sie mit einer Maßnahme übernimmt und Fristen ändern darf). Das
Servicecenter sieht keine Vorgänge mit Leistungsbezug. Die CRM-Administration pflegt unter `/vertrieb/einstellungen/vorgaenge`
Vorgangsarten, Workflows und Eskalationsregeln, sieht aber keine Vorgänge und keine Kundendaten.

**Wissen** (`/vertrieb/wissen`, alle internen VitaSale-Rollen außer der Revision): Volltextsuche über Leistungen, Prozesse,
Gesprächsleitfäden, Arbeitsanweisungen, FAQ, rechtliche Grundlagen und Zuständigkeiten, Filter nach Art und Bundesland; ohne Auswahl
nur gültige Artikel, unter „Alle Fassungen“ auch angekündigte und nicht mehr gültige (gekennzeichnet). Ein Artikel zeigt die heute
gültige Fassung mit Fundstelle, Gültigkeit und Fassungsverlauf; ältere Fassungen bleiben lesbar. Warnhinweise kennzeichnen
abgelaufene, angekündigte und zur Überprüfung fällige Inhalte; regionale Hinweise für das eigene Bundesland stehen oben. Jede Person
kann einen Artikel als veraltet melden. Vorgänge und Kontakte schlagen passende Artikel zu Vorgangsart bzw. Anliegen vor. Die
Wissensredaktion (und die Teamleitung) legt Artikel und neue Fassungen an (`/vertrieb/wissen/neu`, `/vertrieb/wissen/:id/entwurf`),
reicht sie zur Freigabe ein und gibt Fassungen anderer frei (Vier-Augen-Prinzip) oder mit Begründung zurück; dazu Arbeitslisten für
Entwürfe, Freigaben, fällige Überprüfungen, Meldungen und zurückgezogene Artikel.

**Servicecenter** (`/vertrieb/servicecenter`, Kundenberatung, Servicecenter, Teamleitung, CRM-Administration): Service-Dashboard mit den
Kennzahlen des Pflichtenhefts (eingehende und bearbeitete Kontakte, Ø Bearbeitungs- und Wartezeit, offene und überfällige Vorgänge,
Erstlösungs- und Wiederkontaktquote, Service-Level gegen das Ziel) für heute, 7, 30 oder 90 Tage, Livestand der Warteschlangen,
Verlauf je Tag (auch als Tabelle) und Teamwerten ab drei Mitgliedern. Oben setzt jede Mitarbeiterin und jeder Mitarbeiter den eigenen
Status (Anrufe nur, wenn verfügbar). „Teams & Mitarbeitende“ zeigt Teams mit Standort, Abteilung und Teamleitung sowie Profile mit
Rolle (nur Anzeige), Skills, Sprachen und Durchwahl; Teams und Ziele pflegt die CRM-Administration, Profile auch die eigene
Teamleitung. Die Teamleitung verteilt nicht zugewiesene Vorgänge (mit Vorschlag) und bewertet Stichproben (Coaching nach festem
Kriterienkatalog); die bewertete Person sieht die Bewertung und nimmt Stellung. Persönliche Kennzahlen sind eng begrenzt: nur selbst
und die eigene Teamleitung, ohne Rangliste, ab 20 Kontakten, höchstens 90 Tage, mit Hinweis auf die Dienstvereinbarung. Im Telefonat
führt ein Gesprächsleitfaden durch die Schritte, beim Beenden wird die Lösungsart erfasst.

**Beschwerden** (`/vertrieb/beschwerden`, Beschwerdemanagement und Teamleitung): Beschwerden sind Vorgänge der Art „Beschwerde“
mit Nummer, Zuständigkeit und Status. Das Cockpit zeigt offene Beschwerden mit Fristen (Eingangsbestätigung binnen zwei Arbeitstagen,
Antwortfrist), Eskalationen, Wiederholungs- und Aufsichtsbeschwerden sowie noch nicht erfasste Beschwerden aus Kontakten und dem
Portal („Als Beschwerde erfassen“ öffnet `/vertrieb/vorgaenge/neu` vorbelegt). In der Vorgangsansicht stehen Kategorie, Kanal,
Aufsicht, Ursache mit Notiz, Verbesserungsmaßnahme, Eingangsbestätigung und Lösung; abgeschlossen wird erst, wenn Kategorie,
Ursache, Ergebnis und Lösung vorliegen. Danach lädt das Postfach freiwillig zur Zufriedenheitsbefragung ein (`/befragung/:id`,
1–5 Sterne, 30 Tage, ohne Personenbezug). Der Qualitätsbericht (`?ansicht=BERICHT`) zeigt Eingang und Abschluss je Monat (Diagramm
und Tabelle), Quoten, Fristtreue, Kategorien, Kanäle, Ursachen, Ergebnisse, Maßnahmen und die Zufriedenheit erst ab fünf Antworten –
ohne Werte je Mitarbeiterin oder Mitarbeiter. Betrifft eine Beschwerde eine Person, sieht den Namen nur das Beschwerdemanagement; es
gibt ihn einmal an die zuständige Teamleitung weiter. Das Beschwerdemanagement sieht nur Beschwerden und keine 360°-Sicht.

**Marketing** (`/vertrieb/marketing`, Marketing und Compliance): Kampagnen, Kommunikationsplanung, Vorlagen, Strecken sowie
Einwilligungen und Abmeldungen (nur Anzahlen). Eine Kampagne (`…/kampagnen/neu`) hat Zweck (Werbung, Information, Befragung), Kanal
(E-Mail, App-Mitteilung, Brief), Inhalt mit Platzhaltern, Zielaktion und eine Zielgruppe nur aus Stammdaten (Vorgaben aus dem
Pflichtenheft: neue Mitglieder, Familien, junge Erwachsene, Berufstätige, Rentner, Interessenten, Bonus-Teilnehmende); die Vorschau
zeigt erreichbare Personen und Ausschlussgründe. Marketing reicht ein, Compliance gibt in der Kampagnenansicht frei oder mit
Begründung zurück; versandt wird sofort oder am geplanten Tag. Die Erfolgsmessung (Zustellung, Klicks, Zielaktion, Abmeldungen,
Befragungsergebnis) erscheint erst ab zehn Empfängerinnen und Empfängern. Strecken senden Vorlagen an festen Tagen nach einem
Auslöser (neues Mitglied, neue Interessentin bzw. neuer Interessent, Bonusanmeldung). Jede Sendung enthält einen Kampagnenlink
`/k/:token` (Weiterleitung), `/k/:token/abmelden` und bei Befragungen `/k/:token/befragung` – ohne Anmeldung, ohne Personenangaben.
Versicherte widersprechen allgemeinen Informationen im Datenschutz-Center; der Kundenservice erfasst den Widerspruch in der
Versichertenübersicht, wo auch die Kampagnenhistorie der Person steht.

**Berichte** (`/vertrieb/berichte`, Vertriebscontrolling, Teamleitung, Marketing, Vertriebsleitung, Beschwerdemanagement): persönliches
Dashboard (bis zu 12 Kennzahlen, Zeitraum, Standard je Rolle), die 13 Standardberichte aus dem Pflichtenheft (Vertriebscontrolling alle,
Fachrollen ihre) sowie Abos und Ablage. Ein Bericht (`/vertrieb/berichte/:code`) hat Zeitraum (vorgegeben oder frei, höchstens
24 Monate), Filter (Organisation und Merkmale), Kennzahlen mit Vergleich zum Vorzeitraum, die Zeitreihe der Hauptkennzahl (Säulen,
auch als Tabelle) und eine Aufschlüsselung mit Drill-down bis zum Aggregat; Zeitraum und Filter stehen in der Adresse. Zellen mit 1 bis
4 Fällen erscheinen als „< 5“, Produktivität gibt es nur je Team. CSV-Export (im Protokoll vermerkt) und Berichtsabos (wöchentlich oder
monatlich): Stände liegen in der Ablage, die E-Mail enthält keine Zahlen.

## Partnerportal

Externes Portal für Vertriebspartner und ihre Vermittler unter `/partnerportal`, mit eigener Shell, eigenen öffentlichen Seiten und
eigener Navigation; der Code liegt in `src/app/partnerportal` und teilt mit dem Rest nur Sitzung, Interceptoren und Grundbausteine.
`app.routes.ts` hängt das Portal als dritte Elternroute unter dasselbe Router-Outlet. Anmelden können sich nur die Rollen
`EXTERNER_PARTNER` (Unternehmenskonto) und `EXTERNER_VERMITTLER`; die Authenticator-App ist Pflicht, ohne sie führt jede Seite
zur Einrichtung.

Demo-Zugänge (auch auf `/partnerportal/anmelden`):

| Rolle | Kennung | Passwort | Schlüssel der Authenticator-App |
|---|---|---|---|
| Unternehmen P-1001 | c.reuter@finanzberatung-rhein.example | Portal#Claudia1 | `KZUXIYKQNR2XGRDFNVXS2Q3MMF2WI2LB` |
| Vermittler VM-1001 | s.lorenz@finanzberatung-rhein.example | Portal#Stefan1 | `KZUXIYKQNR2XGRDFNVXS2U3UMVTGC3RR` |
| Einzelvermittlerin P-1008 | petra.lange@example.de | Portal#Petra1 | `KZUXIYKQNR2XGRDFNVXS2UDFORZGCTBR` |
| gesperrter Partner P-1003 (nur lesen) | r.neumann@elbe-vertrieb.example | Portal#Rico1 | `KZUXIYKQNR2XGRDFNVXS2UTJMNXU4MBR` |

- **Zugang:** Anmeldung (`/partnerportal/anmelden`), Online-Registrierung mit E-Mail-Bestätigung, Einladung durch Kasse oder
  Unternehmen, Passwort vergessen und ändern, Einrichtung der App mit Wiederherstellungscodes.
- **Übersicht:** Kennzahlen, Hinweise (Freigabe, Sperre, offene Richtlinien), zuletzt übermittelte Interessenten, Partnerbetreuung.
- **Vermittlungen:** Liste mit Suche und Filter nach Stufe; „Interessent übermitteln“ nur mit Einwilligung der Person (Fassung,
  Art, Datum, bei schriftlicher Einwilligung Datei); Detail mit Stufe, Vergütung, Verlauf, Korrektur bis zum ersten Kontakt, Nachweisen
  und „Rückfrage stellen“.
- **Abrechnungen:** offene Vergütungen, Abrechnungen mit Zahlungsstatus, Beleg als PDF, Rechnung hochladen (Unternehmen); Vermittler
  sehen einen Auszug ihrer Positionen.
- **Dokumente:** Vertragsunterlagen, Werbe- und Informationsmaterial, Richtlinien mit „Gelesen und verstanden“, Abrechnungsbelege.
- **Nachrichten:** Kontakt, Rückfrage (mit Bezug auf eine Vermittlung oder Abrechnung) und Support, mit Anhängen; Benachrichtigungen
  über die Glocke.
- **Unternehmen** (nur Unternehmenskonto): Stammdaten und Ansprechpartner, Nachweise, Vermittler melden und einladen, Zugänge
  sperren und entsperren, Registrierung zur Prüfung einreichen. Vermittler sehen dort nur ihre eigenen Angaben.

Ein gesperrter Partner kann sich weiter anmelden und lesen, aber nichts übermitteln oder ändern. Interessentendaten sind auf Name und
Kontaktdaten beschränkt; Versicherten- oder Gesundheitsdaten zeigt das Portal nicht.

## Fragebögen mit Brief-PIN

Die Kasse fragt Angaben gezielt nach: Die Person bekommt einen Brief mit Vorgangskennung (`FB-XXXX-XXXX`) und Einmal-PIN.
Damit beantwortet sie genau diesen einen Fragebogen, auch ohne Benutzerkonto.

| Fragebogen | Anlass | Wenn-dann-Logik (Beispiele) |
|---|---|---|
| Bestandsprüfung Familienversicherung | jährlich für Familienversicherte ohne Online-Konto oder durch die Sachbearbeitung | Status je Angehöriger (Ausbildung → Enddatum, Minijob/Beschäftigung → Einkommen) |
| Unfallfragebogen | Abrechnung mit Unfallhinweis | Unfallart blendet ganze Schritte ein: Verkehrsunfall, Arbeits-/Wegeunfall, Schule, Tier, Gewalt, Behandlungsfehler |
| Einkommensanfrage | freiwillig Versicherte ohne Online-Konto, einmal im Jahr | Einnahmenliste nur bei Einnahmen, Steuerbescheid nur bei dieser Nachweisart |
| Statusklärung „Wie sind Sie künftig versichert?“ | Abmeldung durch Arbeitgeber, Ende des Leistungsbezugs | Folge (Beschäftigung, Leistung, Studium, Rente, Familie, Ausland, privat) mit eigenem Schritt |

Die Fragebögen stehen in `core/formulare/einmal-katalog.ts`. Sie nutzen dieselbe Formulartechnik wie die Anträge (siehe Formularkatalog), `npm run formularkatalog` schreibt sie mit in `docs/api/formularkatalog.json`.

**Drei Wege**
- **Brief-PIN** (`/fragebogen`, Link im Brief: `/fragebogen?kennung=…`): Versichertennummer und PIN eingeben. Groß-/Kleinschreibung und Trennzeichen in der PIN sind egal. Danach gilt ein eigener Zugang nur für diesen Fragebogen (Kopfzeile `X-VP-Einmal`, keine Anmeldung). „Neuen Brief anfordern“ verlangt Versichertennummer und Geburtsdatum und antwortet immer gleich.
- **Online-Konto:** Offene Fragebögen erscheinen auf der Startseite unter „Für Sie zu erledigen“ und öffnen sich unter `/fragebogen/<Kennung>`. Es ist derselbe Fragebogen mit demselben Zwischenstand: Eine im Konto begonnene Antwort lässt sich mit der Brief-PIN fortsetzen und umgekehrt.
- **Sachbearbeitung** (`/sachbearbeitung/frageboegen`): Fragebögen anstoßen, Liste mit Frist-Ampel, Status und Weg der Antwort, neuen Brief erzeugen, PIN sperren, widerrufen. Pro Person und Fragebogen ist nur ein Brief gleichzeitig unterwegs.

**Ablauf**
1. Brief: Zustellung nach zwei Werktagen Postlaufzeit, Frist 30 Tage ab Zustellung. Die Angaben werden automatisch zwischengespeichert.
2. Ohne Antwort geht 14 Tage nach Zustellung einmal eine Erinnerung mit neuer PIN und neuer Frist raus. Die alte PIN gilt dann nicht mehr.
3. Nach Fristablauf: Status „abgelaufen“ und ein Folgebrief mit der fachlichen Folge, z. B. Ende der Familienversicherung oder Höchstbeitrag.
4. Nach dem Absenden ist die PIN verbraucht. Die Antwort wird ein Vorgang und automatisch ausgewertet, z. B. Unfall → Ersatzanspruch oder Unfallversicherung.
5. Nach fünf falschen PINs ist der Fragebogen gesperrt, dann hilft nur ein neuer Brief.

**Ausprobieren:** Als Versicherte/r anmelden, Demo-Umgebung → Testdaten → „Fragebögen per Brief“ (Unfall, Bestandsprüfung,
Abmeldung durch Arbeitgeber, Ende Leistungsbezug, Einkommensanfrage). Der Brief mit PIN steht danach im Reiter „E-Mail, SMS & Briefe“.
Erinnerung und Fristablauf lassen sich über „+ 30 Tage“ prüfen: einmal vorspulen bringt die Erinnerung, zweimal weiter ist auch die neue Frist abgelaufen.

## Backend-Anbindung

Das Frontend spricht ausschließlich über HTTP mit `/api/**`. Welches Backend antwortet, steht in
`public/konfiguration.json` und wird beim Start geladen – ein neuer Build ist dafür nicht nötig:

```json
{
  "backend": { "basisUrl": "https://vitaplus-backend-latest.onrender.com" },
  "demo": true
}
```

- `basisUrl` leer lassen, wenn das Backend unter demselben Ursprung erreichbar ist (z. B. per Rewrite in `vercel.json`); sonst muss das Backend den Ursprung des Frontends zulassen (CORS, auch für den `Authorization`-Header).
- `demo` blendet Postausgang, Testzugänge und Testdaten-Werkzeuge ein oder aus (ohne Angabe: aus). Die Werkzeuge nutzen die Endpunkte `/api/demo/**` des Backends, die es nur im Demo-Betrieb gibt.
- Fehlt die Datei oder ist sie fehlerhaft, startet die Anwendung nicht, sondern zeigt „Konfiguration konnte nicht geladen werden“.
- Eigene Testdaten: Mit `demo` schickt jeder Browser eine zufällige Kennung im Header `X-VP-Sandbox` mit (gespeichert unter `vp_sandbox`). Das Backend führt dafür einen eigenen Testbestand. Nach „Testdaten zurücksetzen“ wechselt der Browser auf eine neue Kennung und damit auf einen frischen Bestand.
- Dauert eine Anfrage länger als drei Sekunden, erscheint der Hinweis „Der Server wacht auf“ – ein Backend im Free-Tarif braucht nach einer Ruhepause bis zu etwa einer Minute.

**Schnittstelle:**

- `docs/api/openapi.json` – OpenAPI 3.1 mit Endpunkten, Anmeldung, Rollen, Antwortschemas und Fehlercodes. Die Datei ist der letzte
  erzeugte Stand und wird nicht mehr automatisch aktualisiert; maßgeblich ist das Backend.
- `docs/api/formularkatalog.json` – alle Formulare mit Feldern, Regeln und Optionen. `npm run formularkatalog` schreibt die Datei
  aus `core/formulare`; das Backend liest eine Kopie davon.

**Konventionen:**

- Anmeldung per `Authorization: Bearer <token>`; Sitzungen laufen nach 15 Minuten ohne Aktivität ab.
- Fehler kommen als `application/problem+json` nach RFC 9457 (`type`, `title`, `status`, `detail`) mit den Erweiterungen `code`, `feld` und `details`. Angezeigt wird `detail`.
- Dateien werden einzeln per `POST /api/dateien` (multipart, Feld `datei`) hochgeladen; Anträge und Nachrichten verweisen nur auf die zurückgegebenen Anhänge. Inhalte liefert `GET /api/dateien/{id}/inhalt`.

## Bedienelemente

- **Datumsfelder** (`vp-datum`): Eingabe im Format TT.MM.JJJJ (auch „17051990“ oder „17.5.90“) mit Kalender nach dem
  WAI-ARIA-Muster „Date Picker Dialog“ – Pfeiltasten wechseln den Tag, Bild auf/ab den Monat, Umschalt+Bild auf/ab das Jahr,
  Eingabetaste übernimmt, Escape schließt. Der Wert ist ein ISO-Datum; Format, frühestes und spätestes Datum werden geprüft.
  Funktioniert mit Reactive Forms, `ngModel` und in den JSON-Forms-Renderern.
- **Auswahl mit Suche** (`vp-suchauswahl`): Combobox auf Basis von Angular Aria (Combobox, Listbox) für lange Listen
  wie Staatsangehörigkeit, Bundesland oder bisherige Krankenkasse. In JSON Forms automatisch ab 13 Einträgen.
- **Menüs und Reiter** nutzen Angular Aria (Benutzermenü, Reiter der Demo-Umgebung) und sind vollständig per Tastatur bedienbar.
- **Dialoge** (Bestätigungen, Sitzungsablauf, Cookie-Einwilligung, Dokumentbetrachter) sind native modale `<dialog>`-Elemente:
  Der Fokus bleibt im Dialog und kehrt danach an die Ausgangsstelle zurück.

## Formularkatalog

Die Online-Anträge stehen deklarativ in `core/formulare/formular-katalog.ts`. `npm run formularkatalog` erzeugt daraus `docs/api/formularkatalog.json`, das Backend liest dieselbe Datei. Der Formular-Service des Backends liefert je Antrag ein JSON Schema und ein UI Schema für JSON Forms und prüft die Angaben; ausgeblendete Angaben werden verworfen.

**Bedingungen und Pflichtfelder**
- **Bedingungen** (`sichtbarWenn`) gibt es für Felder, ganze Schritte und Optionen:
  - Vergleiche auf Punktpfaden: `gleich`, `ungleich`, `in`, `nichtIn`, `gesetzt`, `groesser`, `kleiner`, `mindestens`, `hoechstens`
  - `alle`, `eine` und `nicht`, beliebig verschachtelt
  - Eine Bedingung wird zu einem JSON-Schema-Ausdruck: als JSON-Forms-Regel mit `scope: "#"` und als `if/then` im Schema.
- **Bedingte Pflichtfelder:** `pflicht` gilt nur, solange das Feld sichtbar ist. `pflichtWenn` macht ein sichtbares Feld nur unter einer Bedingung zur Pflicht. Das gilt auch in Gruppen und Listeneinträgen.

**Feldtypen und Werte**
- **Gruppen** (`typ: 'gruppe'`) fassen verschachtelte Angaben zusammen, z. B. `einkommen.minijob`.
- **Listen** (`typ: 'liste'`) sind wiederholbare Einträge. Bedingungen in Unterfeldern beziehen sich auf den Eintrag selbst.
- **Berechnete Werte** (`berechnet`, Name mit `_`) gibt es auf Formular- und Listenebene: `alter` (zum Stichtag), `summe`, `grenzwert` (Jahr des Stichtags), `vergleich`, `anzahl`, `kopie`.
  - In Listeneinträgen greift `/feld` auf das Formular zu.
  - Der Renderer rechnet die Werte über eine JSON-Forms-Middleware bei jeder Änderung neu, das Backend rechnet sie selbst nach.
  - `typ: 'anzeige'` zeigt einen berechneten Wert live an.
- **Kontextdaten** (`_kontext.…`) kommen vom Backend, z. B. vorhandene Angehörige, das Einkommen des Mitglieds und ob schon ein Partner mitversichert ist. Sie werden nie übermittelt.
- **Fehler** beziehen sich auf Pfade wie `einkommen.minijob` oder `familie[1].geburtsdatum` und erscheinen direkt am Feld.

## Projektstruktur

```
src/app
├── core
│   ├── formulare    Formularkatalog, Bedingungen und berechnete Werte der Online-Anträge
│   ├── inhalte      Leistungskatalog
│   ├── services     API-Zugriff, Sitzung, Guards, Interceptoren (Anmeldung, Backend-Adresse)
│   └── util         Datum, Berechnungen, Prüfroutinen
├── layout           Rahmen, Navigation, Chat
├── shared           wiederverwendbare Bausteine, Pipes, PDF-Erzeugung
├── pages            Seiten (öffentlich, Versicherte, Sachbearbeitung, Administration)
├── partnerportal    Partnerportal: eigene Shell, Zugang, Vermittlungen, Abrechnungen, Dokumente, Nachrichten, Unternehmen
└── vertrieb         VitaSale: eigene Shell, Pipeline, Leads, Cockpit, Partnermanagement (partner/), Vergütung (verguetung/), Partnerportal intern (portal/), API-Zugriff
```

Alle Personen, Daten, Beträge und Rechengrößen sind frei erfunden bzw. vereinfacht und haben keine Rechtsverbindlichkeit.

## Bereitstellung auf Vercel

Die Datei `vercel.json` enthält Build-Befehl, Ausgabeverzeichnis (`dist/vitaplus-geschaeftsstelle/browser`), die Weiterleitung aller App-Routen auf `index.html` und die Sicherheits-Header:

- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (Kamera, Mikrofon, Standort aus)
- `Content-Security-Policy`: `default-src 'self'`; Skripte nur von der eigenen Adresse (kein Inline-Skript, kein `eval`); Stile zusätzlich inline (Angular, Leaflet); Bilder auch `data:`, `blob:` und Kartenkacheln von `tile.openstreetmap.org`; `connect-src` nur die eigene Adresse und das Backend; `frame-src blob:` für die Dokumentvorschau; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`.

Daraus folgt für den Build: Das Inline-Laden kritischer Stile ist aus (es bräuchte ein Inline-Skript), `index.html` hat kein `<base>` (`base-uri 'none'`), alle Adressen sind absolut (`deployUrl: "/"`, Router über `APP_BASE_HREF`). Nur die Entwicklungskonfiguration für `ng serve` setzt `baseHref`. **Zieht das Backend um, muss die Adresse in `connect-src` mitgeändert werden**, sonst blockiert der Browser alle API-Aufrufe.

1. In Vercel „Add New → Project“ wählen und dieses Repository importieren.
2. Im Projekt unter „Analytics“ die Web Analytics aktivieren.
3. Neu deployen – die Besucherstatistik wird im Produktions-Build über `@vercel/analytics` eingebunden (`src/main.ts`), lokal mit `npm start` wird nichts gezählt.

## Bildnachweis

- Illustrationen (`public/bilder/`), Logo und Kartendarstellung: eigene Gestaltung für dieses Projekt.
- Symbole: [Lucide](https://lucide.dev), ISC-Lizenz (Pfade eingebettet in `src/app/shared/symbole.ts`).
- Schrift: Fira Sans von Erik Spiekermann (SIL Open Font License) über `@fontsource/fira-sans`.
