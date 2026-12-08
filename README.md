# VitaPlus – Online-Geschäftsstelle

Web-Frontend der Online-Geschäftsstelle der (fiktiven) VitaPlus Krankenkasse für Versicherte, Sachbearbeitung und Administration.

## Voraussetzungen

- Node.js 22 (LTS) oder neuer
- npm 10

## Start

```bash
npm install
npm start
```

Danach unter http://localhost:4200 öffnen.

Produktions-Build: `npm run build` (Ausgabe unter `dist/`).

## Backend

Die Anwendung bringt ein simuliertes Backend mit (`src/app/core/backend`). Alle Aufrufe an `/api/**` werden von
einem HTTP-Interceptor lokal beantwortet. Die Daten liegen im `localStorage` des Browsers (Schlüssel `vp_db`,
Sitzungen in `vp_sessions`). Zum Zurücksetzen auf den Auslieferungszustand diese Einträge in den Entwicklertools
löschen und die Seite neu laden.

- **Formular-Service:** Online-Anträge werden als JSON Schema und UI Schema ausgeliefert
  (`GET /api/formulare/{code}/definition`) und im Frontend mit [JSON Forms](https://jsonforms.io) und einem eigenen
  Renderer-Set (`src/app/shared/json-forms`) dargestellt. Jeder Schritt wird zusätzlich serverseitig vorgeprüft
  (`POST /api/formulare/{code}/pruefung`).
- **Weiterverarbeitung:** Eingegangene Anliegen durchlaufen eine Hintergrundverarbeitung (`core/backend/verarbeitung.ts`,
  Steuerung über `VERARBEITUNG` in `core/konfiguration.ts`).
- **Versand:** E-Mails, SMS und Briefe der Kasse landen in der Demo im Postausgang, erreichbar über den Knopf „Demo: E-Mail, SMS & Testdaten“ unten rechts
  rechts unten in der Anwendung.

## Demo-Zugänge

| Rolle | Kennung | Passwort | Simulation: SMS-Code | Echtes Backend: Schlüssel der Authenticator-App |
|---|---|---|---|---|
| Versicherte | anna.schmidt@example.de | VitaPlus2026! | – | – |
| Versicherter | max.mustermann@example.de | Sicher#2026 | 246810 | `KZUXIYKQNR2XGRDFNVXS2TLBPAWTAMBR` |
| Versicherte | erika.weber@example.de | Erika!Weber1 | – | – |
| Versicherter | jonas.klein@example.de | Jonas#Klein9 | – | – |
| Versicherter | paul.weber@example.de | Paul#Weber90 | – | – |
| Sachbearbeitung | sabine.mueller@vitaplus.de | Sachbearbeitung1! | 135790 | `KZUXIYKQNR2XGRDFNVXS2U3BMJUW4ZJR` |
| Sachbearbeitung | nicole.hartmann@vitaplus.de | Mitgliedschaft1! | 246802 | `KZUXIYKQNR2XGRDFNVXS2TTJMNXWYZJR` |
| Sachbearbeitung | oemer.arslan@vitaplus.de | Pflegekasse1! | 135791 | `KZUXIYKQNR2XGRDFNVXS2T3FNVSXEMBR` |
| Teamleitung | kai.brandt@vitaplus.de | Teamleitung1! | 864200 | `KZUXIYKQNR2XGRDFNVXS2S3BNEWTAMBR` |
| Administration | admin@vitaplus.de | Administration1! | 102938 | `KZUXIYKQNR2XGRDFNVXS2QLENVUW4MBR` |

Die Zugänge können auf der Anmeldeseite unter „Testzugänge für die Demo“ per Klick übernommen werden.

- **Simulation:** Der zweite Faktor ist ein SMS-Code; er steht zusätzlich im Demo-Postausgang.
- **Echtes Backend:** Der zweite Faktor ist eine Authenticator-App (TOTP, 6 Ziffern, 30 Sekunden). Im Demo-Betrieb zeigen die
  Liste der Testzugänge und die Code-Seite den aktuellen Code an; jeder Code gilt nur einmal. Wer eine echte App nutzen möchte,
  trägt den Schlüssel aus der Tabelle ein. Unter Einstellungen → Sicherheit lässt sich die App für jedes Konto einrichten
  (QR-Code, danach zehn Wiederherstellungscodes für den Notfall). Mitarbeitende ohne eingerichtete App werden dorthin geleitet.

Anmeldung mit GesundheitsID/Online-Ausweis (simuliert): Versichertennummer und eine beliebige 6-stellige PIN.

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
  anstoßen (siehe unten) und – nur mit dem echten Backend – das Demo-Datum um 30 Tage, ein Jahr oder bis zum 31.12. vorspulen
- **Andere Krankenkasse (Demo):** simuliert die Gegenstelle im elektronischen Meldeverfahren beim Kassenwechsel. Offene Meldungen
  lassen sich bestätigen („Kündigungsbestätigung eingehen lassen“ bzw. „Aufnahme bestätigen“) oder ablehnen; ohne Antwort antwortet
  sie nach Ablauf der Rückmeldefrist von 14 Tagen von selbst. „Zusatzbeitrag erhöhen“ kündigt eine Erhöhung zum nächsten Monat an und
  schickt allen Mitgliedern einen Hinweisbrief auf das Sonderkündigungsrecht. Den Stand eines Wechsels zeigt „Meine Versicherung“.

Hochgeladene Dateien werden im Browser (IndexedDB) gespeichert und lassen sich im Dokumentbetrachter öffnen.
Angefangene Formulare werden sieben Tage lang lokal zwischengespeichert.

## Fragebögen mit Brief-PIN

Die Kasse fragt Angaben gezielt nach: Die Person bekommt einen Brief mit Vorgangskennung (`FB-XXXX-XXXX`) und Einmal-PIN.
Damit beantwortet sie genau diesen einen Fragebogen, auch ohne Benutzerkonto.

| Fragebogen | Anlass | Wenn-dann-Logik (Beispiele) |
|---|---|---|
| Bestandsprüfung Familienversicherung | jährlich für Familienversicherte ohne Online-Konto oder durch die Sachbearbeitung | Status je Angehöriger (Ausbildung → Enddatum, Minijob/Beschäftigung → Einkommen) |
| Unfallfragebogen | Abrechnung mit Unfallhinweis | Unfallart blendet ganze Schritte ein: Verkehrsunfall, Arbeits-/Wegeunfall, Schule, Tier, Gewalt, Behandlungsfehler |
| Einkommensanfrage | freiwillig Versicherte ohne Online-Konto, einmal im Jahr | Einnahmenliste nur bei Einnahmen, Steuerbescheid nur bei dieser Nachweisart |
| Statusklärung „Wie sind Sie künftig versichert?“ | Abmeldung durch Arbeitgeber, Ende des Leistungsbezugs | Folge (Beschäftigung, Leistung, Studium, Rente, Familie, Ausland, privat) mit eigenem Schritt |

Die Fragebögen stehen in `core/formulare/einmal-katalog.ts`. Sie nutzen dieselbe Formulartechnik wie die Anträge (siehe Formularkatalog), `npm run api:vertrag` schreibt sie mit in `docs/api/formularkatalog.json`.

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
Erinnerung und Fristablauf lassen sich mit dem echten Backend über „+ 30 Tage“ prüfen: einmal vorspulen bringt die Erinnerung, zweimal weiter ist auch die neue Frist abgelaufen.

## Backend-Anbindung

Das Frontend spricht ausschließlich über HTTP mit `/api/**`. Welches Backend antwortet, steht in
`public/konfiguration.json` und wird beim Start geladen – ein neuer Build ist dafür nicht nötig:

```json
{
  "backend": { "modus": "simulation", "basisUrl": "", "echteRouten": [] },
  "demo": true
}
```

| Modus | Verhalten |
| --- | --- |
| `simulation` | Alle Aufrufe beantwortet das eingebaute Simulations-Backend im Browser (Standard). |
| `mischbetrieb` | Aufrufe, die auf ein Muster in `echteRouten` passen, gehen an `basisUrl`, alle anderen an die Simulation. Muster: `"/api/auth/**"`, `"GET /api/vorgaenge/*"` (`*` = ein Pfadabschnitt, `**` = beliebig viele, auch keiner – `"/api/dateien/**"` umfasst also `POST /api/dateien`). |
| `echt` | Alle Aufrufe gehen an `basisUrl`. |

- `basisUrl` leer lassen, wenn das Backend unter demselben Ursprung erreichbar ist (z. B. per Rewrite in `vercel.json`); sonst muss das Backend CORS für den `Authorization`-Header erlauben.
- `demo` blendet Postausgang, Testzugänge und Testdaten-Werkzeuge ein oder aus (Standard: an in der Simulation, sonst aus).
- Im Mischbetrieb übernimmt die Simulation die Sitzungen, die das echte Backend bei der Anmeldung ausstellt. Voraussetzung sind dieselben Benutzer-IDs wie in den Testdaten. Daten eines Bereichs sollten vollständig in einem der beiden Backends liegen – am besten Bereich für Bereich umstellen.
- Demo-Werkzeuge betreffen im Mischbetrieb beide Backends: Der Demo-Postausgang zeigt die Nachrichten aus beiden (z. B. SMS-Codes des echten Backends), „Störung simulieren“, Zeitraffer und „Testdaten zurücksetzen“ gelten in beiden. Ist das echte Backend nicht erreichbar, zählt nur die Simulation.
- Eigene Testdaten im echten Backend: Mit `demo` schickt jeder Browser eine zufällige Kennung im Header `X-VP-Sandbox` mit (gespeichert unter `vp_sandbox`). Das Backend führt dafür einen eigenen Testbestand, wie die Simulation im Browser. Nach „Testdaten zurücksetzen“ wechselt der Browser auf eine neue Kennung und damit auf einen frischen Bestand.
- Dauert eine Anfrage an das echte Backend länger als drei Sekunden, erscheint der Hinweis „Der Server wacht auf“ – ein Backend im Free-Tarif braucht nach einer Ruhepause bis zu etwa einer Minute.

**Vertrag:** `npm run api:vertrag` erzeugt aus den Routen und Typen des Simulations-Backends

- `docs/api/openapi.json` – OpenAPI 3.1 mit allen Endpunkten, Anmeldung, Rollen, Antwortschemas und Fehlercodes
- `docs/api/formularkatalog.json` – alle Formulare mit Feldern, Regeln und Optionen, damit ein anderes Backend dieselben Formulare ausliefert und prüft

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

Die Online-Anträge stehen deklarativ in `core/formulare/formular-katalog.ts`. `npm run api:vertrag` erzeugt daraus `docs/api/formularkatalog.json`, das Backend liest dieselbe Datei. Der Formular-Service liefert je Antrag ein JSON Schema und ein UI Schema für JSON Forms. Frontend, Simulation und Backend prüfen nach denselben Regeln; ausgeblendete Angaben werden auf allen Seiten verworfen.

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
│   ├── backend      simuliertes Backend (Routen, Handler, Startdaten)
│   ├── formulare    Formularkatalog und Prüfungen der Online-Anträge
│   ├── inhalte      Leistungskatalog
│   ├── services     API-Zugriff, Sitzung, Guards, Interceptor
│   └── util         Datum, Berechnungen, Prüfroutinen
├── layout           Rahmen, Navigation, Chat
├── shared           wiederverwendbare Bausteine, Pipes, PDF-Erzeugung
└── pages            Seiten (öffentlich, Versicherte, Sachbearbeitung, Administration)
```

Alle Personen, Daten, Beträge und Rechengrößen sind frei erfunden bzw. vereinfacht und haben keine Rechtsverbindlichkeit.

## Bereitstellung auf Vercel

Die Datei `vercel.json` enthält Build-Befehl, Ausgabeverzeichnis (`dist/vitaplus-geschaeftsstelle/browser`) und die Weiterleitung aller App-Routen auf `index.html`.

1. In Vercel „Add New → Project“ wählen und dieses Repository importieren.
2. Im Projekt unter „Analytics“ die Web Analytics aktivieren.
3. Neu deployen – die Besucherstatistik wird im Produktions-Build über `@vercel/analytics` eingebunden (`src/main.ts`), lokal mit `npm start` wird nichts gezählt.

## Bildnachweis

- Illustrationen (`public/bilder/`), Logo und Kartendarstellung: eigene Gestaltung für dieses Projekt.
- Symbole: [Lucide](https://lucide.dev), ISC-Lizenz (Pfade eingebettet in `src/app/shared/symbole.ts`).
- Schrift: Fira Sans von Erik Spiekermann (SIL Open Font License) über `@fontsource/fira-sans`.
