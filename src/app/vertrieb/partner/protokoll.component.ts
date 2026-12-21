import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { MITARBEITERROLLEN } from '../../core/models';
import { PartnerApi, Partnerkataloge, ProtokollFilter, Protokolleintrag } from './partner-api.service';
import { PARTNER_STIL } from './partner-bausteine';

/** Revisionsprotokoll des Partnermanagements (nur lesen): Filter, Änderungen mit altem und neuem Wert, Prüfung der Hash-Kette. */
@Component({
  selector: 'vs-protokoll',
  imports: [FormsModule, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Protokoll Partnermanagement</h1>
      <span class="leise klein" role="status">{{ eintraege().length }} Einträge{{ eintraege().length >= 1000 ? ' (die neuesten 1000)' : '' }}</span>
      <div class="rechts"><button type="button" class="btn klein" (click)="pruefen()"><vp-symbol name="shield-alert" [groesse]="15" /> Integrität prüfen</button></div>
    </div>
    @if (pruefung(); as p) {
      <div class="hinweis" [class.erfolg]="p.intakt" [class.fehler]="!p.intakt" role="alert">
        @if (p.intakt) { Hash-Kette intakt: {{ p.eintraege }} Einträge lückenlos und unverändert. } @else { Hash-Kette unterbrochen ab Eintrag {{ p.fehlerAb }} – das Protokoll wurde verändert. }
      </div>
    }
    <p class="hilfe">Jede Änderung und jeder Statuswechsel an Partnern, Vermittlern, Verträgen und Partnertypen, mit Person, Rolle, Zeitpunkt und Grund. Einträge lassen sich weder ändern noch löschen.</p>
    <form class="vs-filter" (submit)="$event.preventDefault(); laden()" aria-label="Protokoll filtern">
      <div class="feld"><label for="pr-partner">Partner-Nr.</label><input id="pr-partner" name="partner" [(ngModel)]="f.partner" placeholder="P-1001" /></div>
      <div class="feld"><label for="pr-objekt">Objekt</label>
        <select id="pr-objekt" name="objekt" [(ngModel)]="f.objekt" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (o of objekte; track o[0]) { <option [value]="o[0]">{{ o[1] }}</option> }</select></div>
      <div class="feld"><label for="pr-aktion">Aktion</label>
        <select id="pr-aktion" name="aktion" [(ngModel)]="f.aktion" (ngModelChange)="laden()"><option value="">Alle</option>
          @for (a of aktionen; track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
      <div class="feld"><label for="pr-von">von</label><input id="pr-von" name="von" type="date" [(ngModel)]="f.von" (change)="laden()" /></div>
      <div class="feld"><label for="pr-bis">bis</label><input id="pr-bis" name="bis" type="date" [(ngModel)]="f.bis" (change)="laden()" /></div>
      <button type="submit" class="btn klein primaer">Anzeigen</button>
    </form>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Protokolleinträge</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Zeitpunkt</th><th scope="col">Wer</th><th scope="col">Objekt</th><th scope="col">Aktion</th><th scope="col">Inhalt</th></tr></thead>
        <tbody>
          @for (e of eintraege(); track e.nr) {
            <tr>
              <td class="nowrap">{{ e.nr }}</td>
              <td class="nowrap">{{ e.zeitpunkt | datum: true }}</td>
              <td>{{ e.wer }}@if (e.rolle) { <div class="leise klein">{{ rollen[e.rolle] ?? e.rolle }}</div> }</td>
              <td class="nowrap">{{ objektText(e.objekt) }}<div class="leise klein">{{ e.partnerId }}{{ e.objektId && e.objektId !== e.partnerId ? ' · ' + e.objektId : '' }}</div></td>
              <td>{{ aktionText(e.aktion) }}</td>
              <td>{{ e.text }}
                @if (e.vonStatus && e.nachStatus && e.vonStatus !== e.nachStatus) { <div class="leise klein">{{ kat()?.status?.[e.vonStatus] }} → {{ kat()?.status?.[e.nachStatus] }}</div> }
                @if (e.grund) { <div class="leise klein">Grund: {{ e.grund }}</div> }
                @for (a of e.aenderungen ?? []; track a.feld) { <div class="leise klein">{{ a.feld }}: {{ kurz(a.vorher) }} → {{ kurz(a.nachher) }}</div> }
                <div class="hash" [title]="e.hash">#{{ e.hash.slice(0, 12) }}</div></td>
            </tr>
          } @empty { <tr><td colspan="6" class="leise">{{ laedt() ? 'Wird geladen …' : 'Keine Einträge zu diesen Filtern.' }}</td></tr> }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `.hash { font-family: monospace; font-size: .72rem; color: var(--vp-text-leise); }`],
})
export class ProtokollComponent implements OnInit {
  private api = inject(PartnerApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly eintraege = signal<Protokolleintrag[]>([]);
  readonly laedt = signal(true);
  readonly fehler = signal<string | null>(null);
  readonly pruefung = signal<{ intakt: boolean; eintraege: number; fehlerAb?: number } | null>(null);
  readonly rollen = MITARBEITERROLLEN as Record<string, string>;
  readonly objekte: [string, string][] = [['PARTNER', 'Partner'], ['VERMITTLER', 'Vermittler'], ['VERTRAG', 'Vertrag'], ['BETREUUNG', 'Betreuung'], ['PARTNERTYP', 'Partnertyp'], ['KUNDE', 'Kunde (360°)'], ['KONTAKT', 'Kontakt (Kontaktcenter)'], ['RUECKRUF', 'Rückruf'], ['VORGANG', 'Vorgang (Kundenservice)'], ['VORGANGSKONFIGURATION', 'Konfiguration Vorgangsmanagement'], ['WISSENSARTIKEL', 'Wissensartikel'], ['SERVICECENTER', 'Servicecenter'], ['BESCHWERDE', 'Beschwerde'], ['KAMPAGNE', 'Kampagne'], ['STRECKE', 'Kommunikationsstrecke'], ['VORLAGE', 'Kommunikationsvorlage'], ['WERBEWIDERSPRUCH', 'Widerspruch gegen Informationen'], ['BERICHT', 'Bericht (Reporting)'], ['BERICHTSABO', 'Berichtsabo'], ['KI_MODELL', 'KI-Modell'], ['KI_BEISPIEL', 'KI-Trainingsbeispiel']];
  readonly aktionen: [string, string][] = [['ANGESEHEN', 'Angesehen'], ['HINWEIS', 'Interner Hinweis'], ['WIDERRUF', 'Widerruf erfasst'], ['BESTAND', 'Bestandssystem (Demo)'], ['ANGELEGT', 'Angelegt'], ['GEAENDERT', 'Geändert'], ['STATUS', 'Statuswechsel'], ['PRUEFUNG', 'Prüfung'], ['NACHWEIS', 'Nachweis'],
    ['VERMITTLUNG_ABGELEHNT', 'Vermittlung abgelehnt'], ['VERTRAG_ENTWURF', 'Vertragsentwurf'], ['VERTRAG_EINREICHEN', 'Vertrag eingereicht'], ['VERTRAG_FREIGEBEN', 'Vertrag freigegeben'],
    ['VERTRAG_ABLEHNEN', 'Vertrag abgelehnt'], ['VERTRAG_KUENDIGEN', 'Vertrag gekündigt'], ['BETREUUNG', 'Betreuung'], ['ERLEDIGT', 'Erledigt'], ['ERINNERUNG', 'Erinnerung'], ['SYSTEM', 'System'],
    ['ERFASST', 'Kontakt erfasst'], ['ZUGEORDNET', 'Zugeordnet'], ['ANLIEGEN', 'Anliegen geändert'], ['NOTIZ', 'Notiz'], ['WEITERGELEITET', 'Weitergeleitet'],
    ['VERKNUEPFT', 'Verknüpft'], ['BESTAETIGUNG', 'Eingangsbestätigung'], ['VERSANDT', 'Nachricht versandt'], ['ANRUF', 'Anruf'], ['IDENTIFIZIERT', 'Identifiziert'],
    ['IDENTIFIKATION', 'Identifikation gescheitert'], ['BEENDET', 'Gespräch beendet'], ['TERMIN', 'Termin gebucht'], ['VERSUCH', 'Rückrufversuch'],
    ['SCHRITT', 'Workflow-Schritt'], ['PRIORITAET', 'Priorität'], ['FRIST', 'Frist geändert'], ['AUFGABE', 'Aufgabe'], ['KOMMENTAR', 'Kommentar'], ['WIEDERVORLAGE', 'Wiedervorlage'],
    ['DOKUMENT', 'Dokument'], ['FACHVORGANG', 'Antrag verknüpft'], ['ABGESCHLOSSEN', 'Abgeschlossen'], ['WIEDEREROEFFNET', 'Wiedereröffnet'], ['ESKALIERT', 'Eskaliert'],
    ['ESKALATION_QUITTIERT', 'Eskalation übernommen'], ['GELOESCHT', 'Gelöscht'], ['EXPORT', 'Exportiert'],
    ['TEAM_ANGELEGT', 'Team angelegt'], ['TEAM_GEAENDERT', 'Team geändert'], ['PROFIL_GEAENDERT', 'Mitarbeiterprofil geändert'], ['ZIELE_GEAENDERT', 'Service-Level-Ziele geändert'],
    ['AUSWERTUNG_ABGERUFEN', 'Persönliche Kennzahlen abgerufen'], ['BEWERTUNG_ANGELEGT', 'Gesprächsbewertung angelegt'], ['BEWERTUNG_KENNTNIS', 'Bewertung zur Kenntnis genommen'],
    ['FASSUNG_ANGELEGT', 'Neue Fassung'], ['ENTWURF_GEAENDERT', 'Entwurf bearbeitet'], ['EINGEREICHT', 'Zur Freigabe eingereicht'], ['FREIGEGEBEN', 'Freigegeben'],
    ['ZURUECKGEWIESEN', 'Zur Überarbeitung zurückgegeben'], ['VERWORFEN', 'Entwurf verworfen'], ['GEPRUEFT', 'Überprüfung bestätigt'], ['ZURUECKGEZOGEN', 'Zurückgezogen'],
    ['REAKTIVIERT', 'Wieder veröffentlicht'], ['GEMELDET', 'Als veraltet gemeldet'], ['MELDUNG_ERLEDIGT', 'Meldung erledigt'],
    ['GEAENDERT', 'Angaben geändert'], ['EINGANG_BESTAETIGT', 'Eingang bestätigt'], ['LOESUNG', 'Lösung dokumentiert'], ['WEITERGEGEBEN', 'An die Teamleitung weitergegeben'],
    ['ZURUECKGEGEBEN', 'Zurückgegeben'], ['ABGEBROCHEN', 'Abgebrochen'], ['ABMELDUNG', 'Abmeldung über den Kampagnenlink'], ['PAUSIERT', 'Pausiert'], ['FORTGESETZT', 'Fortgesetzt'],
    ['WIDERSPRUCH_ERFASST', 'Widerspruch erfasst'], ['WIDERSPRUCH_AUFGEHOBEN', 'Widerspruch aufgehoben']];
  f: ProtokollFilter = {};

  async ngOnInit() {
    this.f = { ...this.route.snapshot.queryParams } as ProtokollFilter;
    try {
      this.kat.set(await this.api.kataloge());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
    await this.laden();
  }

  objektText(o: string) { return this.objekte.find(x => x[0] === o)?.[1] ?? o; }
  aktionText(a: string) { return this.aktionen.find(x => x[0] === a)?.[1] ?? a; }
  kurz(w: unknown): string {
    if (w === null || w === undefined || w === '') return '–';
    if (typeof w === 'object') return Array.isArray(w) ? w.map(x => typeof x === 'object' ? Object.values(x as object).filter(y => y).join(' ') : x).join('; ') : Object.values(w as object).filter(x => x).join(', ');
    return String(w);
  }

  async laden() {
    this.laedt.set(true);
    this.fehler.set(null);
    const filter = Object.fromEntries(Object.entries(this.f).filter(([, v]) => !!v)) as ProtokollFilter;
    this.router.navigate([], { queryParams: filter, replaceUrl: true });
    try {
      this.eintraege.set(await this.api.protokoll(filter));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.laedt.set(false);
    }
  }

  async pruefen() {
    try {
      this.pruefung.set(await this.api.kettePruefen());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}
