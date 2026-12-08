import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { BeitragsUebersicht, KrankengeldFall, KrankengeldUebersicht, ZuzahlungsUebersicht } from '../../core/api-typen';
import { Api } from '../../core/services/api.service';
import { SitzungService } from '../../core/services/sitzung.service';
import { DatumPipe, EuroPipe } from '../../shared/pipes';
import { pdfHerunterladen } from '../../shared/pdf';
import { DateienComponent, StatusComponent } from '../../shared/bausteine';
import { UiService } from '../../core/services/ui.service';
import { fehlertext } from '../../core/services/auth.interceptor';
import { Anhang, KrankengeldZahlung } from '../../core/models';
import { ScrollbereichDirective } from '../../shared/scrollbereich.directive';

@Component({
  selector: 'vp-krankengeld',
  imports: [ScrollbereichDirective, RouterLink, DatumPipe, EuroPipe, StatusComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Krankengeld</h1><p class="leise">Lohnersatz bei längerer Arbeitsunfähigkeit</p></div><a class="btn" routerLink="/krankmeldung">Krankmeldung erfassen</a></div>
    @if (k(); as k) {
      @if (!k.anspruch) { <div class="hinweis info">Nach Ihrer Versicherungsart besteht kein Anspruch auf Krankengeld.</div> }
      <div class="raster-3">
        <div class="karte"><h2>So funktioniert's</h2><p class="klein">Ihr Arbeitgeber zahlt bis zu 6 Wochen Ihr Gehalt weiter. Danach zahlen wir {{ k.regeln.prozentBrutto }} % Ihres Bruttoentgelts,
          höchstens {{ k.regeln.maxProzentNetto }} % des Nettoentgelts – bis zu {{ k.regeln.maxWochen }} Wochen.</p></div>
        <div class="karte"><h2>Ihr Krankengeld (Schätzung)</h2><p class="kennzahl">{{ k.schaetzungTag | euro }}</p><p class="klein leise">brutto pro Kalendertag, vor Abzug der Sozialversicherungsbeiträge</p></div>
        <div class="karte"><h2>Fälle mit Krankengeld</h2>
          <ul class="liste-ohne">@for (f of k.faelle; track f.id) {
            <li><a [routerLink]="['/vorgaenge', f.id]">{{ f.titel }}</a> @if (f.status) { <vp-status [wert]="f.status" /> }
              @if (f.kettenTage) { <span class="klein leise">({{ f.kettenTage }} Tage)</span> }
              @if (f.status === 'RUECKFRAGE') { <br /><span class="klein">Wir warten auf die Entgeltbescheinigung Ihres Arbeitgebers.</span> }
              @if (f.bezahltBis && f.beginn && f.bezahltBis >= f.beginn) { <br /><span class="klein leise">gezahlt bis {{ f.bezahltBis | datum }}</span> }
              @if (f.endeAm) { <br /><span class="klein leise">beendet am {{ f.endeAm | datum }}</span> }</li> }
            @empty { <li class="leer">Keine</li> }</ul></div>
      </div>
      @if (berechneterFall(k); as f) {
        <section class="karte"><h2>Ihre Berechnung ({{ f.titel }})</h2>
          <dl class="daten">
            <dt>Regelentgelt je Kalendertag</dt><dd>{{ f.berechnung.regelentgeltTag | euro }}</dd>
            <dt>Krankengeld brutto</dt><dd>{{ f.berechnung.bruttoTag | euro }} <span class="klein leise">({{ f.berechnung.begrenzung }})</span></dd>
            <dt>Rentenversicherung</dt><dd>− {{ f.berechnung.rentenversicherungTag | euro }}</dd>
            <dt>Arbeitslosenversicherung</dt><dd>− {{ f.berechnung.arbeitslosenversicherungTag | euro }}</dd>
            <dt>Pflegeversicherung ({{ f.berechnung.pflegeSatz }} %)</dt><dd>− {{ f.berechnung.pflegeversicherungTag | euro }}</dd>
            <dt>Auszahlung je Kalendertag</dt><dd class="fett">{{ f.berechnung.auszahlungTag | euro }}</dd>
          </dl>
          <p class="klein leise">Die Beiträge werden aus 80 % des Regelentgelts berechnet; Krankenversicherungsbeiträge fallen nicht an. Wir zahlen alle 14 Tage nachträglich.</p>
        </section>
      }
      <section class="karte"><h2>Zahlungen</h2>
        <div class="tabelle-wrapper"><table class="tabelle"><thead><tr><th>Zeitraum</th><th>Tage</th><th class="betrag">Brutto</th><th class="betrag">Abzüge</th><th class="betrag">Ausgezahlt</th><th>Datum</th><th></th></tr></thead><tbody>
          @for (z of k.zahlungen; track z.id) {
            <tr><td>{{ z.zeitraumVon | datum }} – {{ z.zeitraumBis | datum }}</td><td>{{ z.tage }}</td><td class="betrag">{{ z.brutto | euro }}</td><td class="betrag">{{ z.abzuege | euro }}</td>
              <td class="betrag fett">{{ z.netto | euro }}</td><td>{{ z.ausgezahltAm | datum }}</td>
              <td><button class="btn link klein" type="button" (click)="bescheinigung(z)">Bescheinigung</button></td></tr>
          } @empty { <tr><td colspan="7" class="leer">Bisher wurde kein Krankengeld gezahlt.</td></tr> }
        </tbody></table></div>
      </section>
    }`,
})
export class KrankengeldComponent implements OnInit {
  private api = inject(Api);
  berechneterFall = (k: KrankengeldUebersicht) => k.faelle.find((f): f is KrankengeldFall & Required<Pick<KrankengeldFall, 'berechnung'>> => !!f.berechnung) ?? null;
  private sitzung = inject(SitzungService);
  readonly k = signal<KrankengeldUebersicht | null>(null);
  async ngOnInit() {
    this.k.set(await this.api.get<KrankengeldUebersicht>('/api/krankengeld'));
  }
  bescheinigung(z: KrankengeldZahlung) {
    const b = this.sitzung.benutzer()!;
    const d = new DatumPipe();
    const e = new EuroPipe();
    pdfHerunterladen('Bescheinigung über den Bezug von Krankengeld', [
      `${b.vorname} ${b.nachname}, Versichertennummer ${b.versichertennummer}`, '',
      `Zeitraum: ${d.transform(z.zeitraumVon)} bis ${d.transform(z.zeitraumBis)} (${z.tage} Kalendertage)`,
      `Krankengeld brutto: ${e.transform(z.brutto)}`, `Abzüge (Renten-, Arbeitslosen-, Pflegeversicherung): ${e.transform(z.abzuege)}`,
      `Ausgezahlt am ${d.transform(z.ausgezahltAm)}: ${e.transform(z.netto)}`, '',
      'Diese Bescheinigung dient zur Vorlage beim Finanzamt (Progressionsvorbehalt) und wurde maschinell erstellt.',
    ], `Krankengeldbescheinigung_${z.zeitraumVon}.pdf`);
  }
}

const ZUZAHLUNGSARTEN: Record<string, string> = { ARZNEIMITTEL: 'Arzneimittel', KRANKENHAUS: 'Krankenhaus', HEILMITTEL: 'Heilmittel', HILFSMITTEL: 'Hilfsmittel', FAHRKOSTEN: 'Fahrkosten', HAUSLICHE_PFLEGE: 'Häusliche Krankenpflege' };

@Component({
  selector: 'vp-zuzahlungen',
  imports: [ScrollbereichDirective, RouterLink, FormsModule, DatumPipe, EuroPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Zuzahlungen</h1><p class="leise">Ihre gesetzlichen Eigenanteile und Ihre persönliche Belastungsgrenze</p></div>
      <div class="feld"><label for="zz-jahr">Jahr</label><select id="zz-jahr" [(ngModel)]="jahr" (ngModelChange)="laden()">@for (j of jahre; track j) { <option [value]="j">{{ j }}</option> }</select></div></div>
    @if (z(); as z) {
      @if (z.befreit) { <div class="hinweis erfolg">Sie sind für {{ z.jahr }} von Zuzahlungen befreit (Vorgang {{ z.befreiungsnummer }}).</div> }
      <div class="raster-3">
        <div class="karte"><h2>Gezahlt {{ z.jahr }}</h2><p class="kennzahl">{{ z.summe | euro }}</p></div>
        <div class="karte"><h2>Ihre Belastungsgrenze</h2><p class="kennzahl">{{ z.schaetzung.grenze | euro }}</p>
          <p class="klein leise">{{ z.schaetzung.prozent }} % Ihrer Bruttoeinnahmen{{ z.schaetzung.chroniker ? ' (chronisch krank)' : '' }} – Schätzung</p></div>
        <div class="karte hervor"><h2>Fortschritt</h2>
          <div class="balken" role="progressbar" aria-label="Fortschritt bis zur Belastungsgrenze" [attr.aria-valuenow]="z.schaetzung.prozentErreicht" aria-valuemin="0" aria-valuemax="100"><span [style.width.%]="z.schaetzung.prozentErreicht"></span></div>
          <p class="klein">{{ z.schaetzung.prozentErreicht }} % erreicht</p>
          @if (z.schaetzung.erreicht && !z.befreit) { <a class="btn primaer klein" routerLink="/antraege/neu/ZUZAHLUNGSBEFREIUNG">Befreiung beantragen</a> }
          @else if (!z.befreit) { <a class="klein" routerLink="/rechner/zuzahlung">Belastungsgrenze genau berechnen</a> }</div>
      </div>
      <section class="karte"><h2>Einzelaufstellung</h2>
        <p class="klein">@for (a of arten(z); track a[0]) { <span class="badge">{{ artText[a[0]] }}: {{ a[1] | euro }}</span> }</p>
        <div class="tabelle-wrapper"><table class="tabelle"><thead><tr><th>Datum</th><th>Person</th><th>Art</th><th>Leistungserbringer</th><th class="betrag">Betrag</th></tr></thead><tbody>
          @for (x of z.liste; track x.id) { <tr><td>{{ x.datum | datum }}</td><td>{{ x.person }}</td><td>{{ artText[x.art] }}</td><td>{{ x.leistungserbringer }}</td><td class="betrag">{{ x.betrag | euro }}</td></tr> }
          @empty { <tr><td colspan="5" class="leer">Für {{ z.jahr }} sind keine Zuzahlungen erfasst.</td></tr> }
        </tbody></table></div>
        <p class="klein leise">Zuzahlungen in Apotheken werden uns mit Verzögerung gemeldet. Quittungen anderer Stellen reichen Sie mit dem Befreiungsantrag ein.</p>
      </section>
    }`,
})
export class ZuzahlungenComponent implements OnInit {
  private api = inject(Api);
  readonly z = signal<ZuzahlungsUebersicht | null>(null);
  readonly jahre = [String(new Date().getFullYear()), String(new Date().getFullYear() - 1)];
  readonly artText = ZUZAHLUNGSARTEN;
  jahr = this.jahre[0];
  ngOnInit() {
    this.laden();
  }
  async laden() {
    this.z.set(await this.api.get<ZuzahlungsUebersicht>('/api/zuzahlungen', { jahr: this.jahr }));
  }
  arten(z: ZuzahlungsUebersicht): [string, number][] {
    return Object.entries(z.nachArt);
  }
}

const BUCHUNGSART: Record<string, string> = { SOLL: 'Beitrag', ZAHLUNG: 'Zahlung', GUTSCHRIFT: 'Gutschrift', SAEUMNISZUSCHLAG: 'Säumniszuschlag', MAHNGEBUEHR: 'Mahngebühr', RATE: 'Rate' };
const ZAHLUNGSWEG: Record<string, string> = { ARBEITGEBER: 'über Ihren Arbeitgeber', RENTENVERSICHERUNG: 'über die Rentenversicherung', LASTSCHRIFT: 'per SEPA-Lastschrift', UEBERWEISUNG: 'per Überweisung' };

@Component({
  selector: 'vp-beitraege',
  imports: [ScrollbereichDirective, RouterLink, DatumPipe, EuroPipe, FormsModule, DateienComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Beiträge</h1><p class="leise">Beitragshöhe, Zahlungen und Bescheinigungen</p></div>
      <div class="aktionen"><a class="btn" routerLink="/rechner/beitrag">Beitragsrechner</a><a class="btn" routerLink="/dokumente">Beitragsbescheinigung</a></div></div>
    @if (b(); as b) {
      @if (b.kontostand?.mahnstufe) {
        <div class="hinweis fehler" role="alert"><strong>Zahlungsrückstand:</strong> {{ b.kontostand.ueberfaellig | euro }} überfällig seit {{ b.kontostand.aeltesteFaelligkeit | datum }} (Mahnstufe {{ b.kontostand.mahnstufe }}).
          Weitere Säumniszuschläge: ca. {{ b.kontostand.saeumniszuschlagVorschau | euro }}.
          <div class="aktionen"><a class="btn klein" routerLink="/antraege/neu/RATENZAHLUNG">Ratenzahlung beantragen</a><a class="btn klein" routerLink="/antraege/neu/STUNDUNG">Stundung beantragen</a>
            @if (b.freiwillig) { <button class="btn klein primaer" type="button" (click)="rueckstandZahlen()">Rückstand jetzt überweisen (Demo)</button> }</div></div>
      }
      @if (b.freiwillig; as fw) {
        @if (fw.einkommensanfrage; as a) {
          <section class="karte hervor"><h2>Einkommensnachweis {{ a.daten.steuerjahr }}</h2>
            <p>{{ a.rueckfrage }}</p>
            <div class="feldgruppe">
              <div class="feld"><label for="fw-eink" class="pflicht">Summe der Einkünfte laut Steuerbescheid (€ im Jahr)</label>
                <input id="fw-eink" type="number" min="0" step="1" [(ngModel)]="jahreseinkommen" /></div>
              <div class="breit"><vp-dateien label="Einkommensteuerbescheid" [pflicht]="true" [max]="1" [(dateien)]="steuerbescheid" /></div>
            </div>
            <div class="aktionen"><button class="btn primaer" type="button" (click)="einkommenSenden()" [disabled]="!jahreseinkommen || !steuerbescheid().length">Nachweis einreichen</button></div>
          </section>
        }
        @if (fw.hoechstbeitragSeit) { <div class="hinweis warnung">Seit {{ fw.hoechstbeitragSeit | datum }} zahlen Sie den Höchstbeitrag, weil uns kein Einkommensnachweis vorlag. Reichen Sie den Steuerbescheid nach, setzen wir den Beitrag rückwirkend neu fest.</div> }
        <div class="raster-2">
          <section class="karte"><h2>SEPA-Lastschriftmandat</h2>
            @if (fw.mandat?.sepaMandat) {
              <dl class="daten">
                <dt>Mandatsreferenz</dt><dd>{{ fw.mandat.mandatsreferenz }}</dd>
                <dt>Gläubiger-ID</dt><dd>{{ fw.glaeubigerId }}</dd>
                <dt>Konto</dt><dd>{{ fw.mandat.iban.slice(0, 4) }} **** **** {{ fw.mandat.iban.slice(-4) }} ({{ fw.mandat.kontoinhaber }})</dd>
                <dt>Erteilt am</dt><dd>{{ fw.mandat.mandatErteiltAm | datum }}</dd>
              </dl>
              @if (fw.naechsteFaelligkeit; as n) { <p class="klein">Nächste Lastschrift: <strong>{{ n.betrag | euro }}</strong> am {{ n.datum | datum }}{{ n.angekuendigt ? ' (angekündigt)' : '' }}</p> }
              <button class="btn link klein" type="button" (click)="mandatWiderrufen()">Mandat widerrufen</button>
            } @else {
              <p class="klein">Erteilen Sie uns ein SEPA-Lastschriftmandat – wir kündigen jede Abbuchung vorher an.</p>
              <div class="feld"><label for="fw-iban" class="pflicht">IBAN</label><input id="fw-iban" [(ngModel)]="mandatIban" autocomplete="off" /></div>
              <div class="feld"><label for="fw-inhaber" class="pflicht">Kontoinhaber/in</label><input id="fw-inhaber" [(ngModel)]="mandatInhaber" /></div>
              <label class="auswahl klein"><input type="checkbox" [(ngModel)]="mandatZustimmung" /> Ich ermächtige die VitaPlus (Gläubiger-ID {{ fw.glaeubigerId }}), Zahlungen von meinem Konto mittels Lastschrift einzuziehen. Zugleich weise ich mein Kreditinstitut an, die Lastschriften einzulösen. Ich kann innerhalb von acht Wochen ab Belastungsdatum die Erstattung verlangen.</label>
              <div class="aktionen"><button class="btn klein primaer" type="button" (click)="mandatErteilen()" [disabled]="!mandatZustimmung">Mandat erteilen</button></div>
            }
          </section>
          <section class="karte"><h2>Freiwillige Versicherung</h2>
            <p>Monatsbeitrag: <strong>{{ fw.monatsbeitrag | euro }}</strong></p>
            <p class="klein leise">Die Beiträge richten sich nach Ihren gesamten Einnahmen (§ 240 SGB V). Einmal im Jahr fragen wir Ihren Einkommensteuerbescheid an; ohne Nachweis gilt der Höchstbeitrag.</p>
            @if (fw.mahnung) { <p class="klein"><span class="badge rot">Mahnstufe {{ fw.mahnung.stufe }}</span> seit {{ fw.mahnung.am | datum }}</p> }
          </section>
        </div>
      }
      <div class="raster-2">
        <section class="karte hervor"><h2>Ihr monatlicher Beitrag</h2>
          <p class="kennzahl">{{ b.aktuell.summeVersicherter | euro }}</p>
          <p class="leise">Zahlung {{ zahlungsweg[b.zahlungsweg] }}</p>
          <table class="tabelle mt"><tbody>
            @if (b.aktuell.bemessungsgrundlage) { <tr><td>Beitragspflichtige Einnahmen</td><td class="betrag">{{ b.aktuell.bemessungsgrundlage | euro }}</td></tr> }
            <tr><td>Krankenversicherung {{ b.aktuell.kvSatz ? '(' + komma(b.aktuell.kvSatz) + ' %)' : '' }}</td><td class="betrag">{{ b.aktuell.kvAnteilVersicherter | euro }}</td></tr>
            <tr><td>Zusatzbeitrag ({{ komma(b.zusatzbeitrag) }} %)</td><td class="betrag">{{ b.aktuell.zusatzAnteilVersicherter | euro }}</td></tr>
            <tr><td>Pflegeversicherung</td><td class="betrag">{{ b.aktuell.pvAnteilVersicherter | euro }}</td></tr>
            @if (b.aktuell.summeArbeitgeber) { <tr><td>Anteil Arbeitgeber / Rentenversicherung</td><td class="betrag leise">{{ b.aktuell.summeArbeitgeber | euro }}</td></tr> }
          </tbody></table>
          @for (h of b.aktuell.hinweise; track h) { <p class="klein leise">{{ h }}</p> }
        </section>
        <section class="karte"><h2>Beitragsentwicklung</h2>
          <p class="klein leise">Ihr Anteil am Monatsbeitrag für Kranken- und Pflegeversicherung</p>
          <div class="diagramm" role="img" [attr.aria-label]="'Beitragsentwicklung ' + entwicklungText()">
            @for (e of b.entwicklung; track e.jahr; let letzte = $last; let erste = $first) {
              <div class="saeule" tabindex="0" [attr.title]="e.jahr + ': ' + (e.monatsbeitrag | euro) + ' im Monat, Zusatzbeitrag ' + komma(e.zusatzbeitrag) + ' %'">
                <span class="flaeche"><span class="bar" [style.height.%]="hoehe(e.monatsbeitrag)">
                  <span class="wert" [class.immer]="erste || letzte">{{ e.monatsbeitrag | euro }}</span></span></span>
                <span class="jahr">{{ e.jahr }}</span>
              </div>
            }
          </div>
          <table class="tabelle klein mt"><thead><tr><th>Jahr</th><th>Zusatzbeitrag</th><th class="betrag">Ihr Monatsbeitrag</th></tr></thead><tbody>
            @for (e of b.entwicklung; track e.jahr) { <tr><td>{{ e.jahr }}</td><td>{{ komma(e.zusatzbeitrag) }} %</td><td class="betrag">{{ e.monatsbeitrag | euro }}</td></tr> }
          </tbody></table>
        </section>
      </div>
      @if (b.selbstzahler) {
        <section class="karte"><h2>Beitragskonto</h2>
          @if (b.kontostand; as k) {
            <div class="raster-3"><div><span class="leise">Soll gesamt</span><br /><strong>{{ k.soll | euro }}</strong></div><div><span class="leise">Gezahlt</span><br /><strong>{{ k.gezahlt | euro }}</strong></div>
              <div><span class="leise">Offen</span><br /><strong [class.feldfehler]="k.offen > 0">{{ k.offen | euro }}</strong></div></div>
          }
          @if (b.ratenplan) {
            <h3>Ihr Ratenplan</h3>
            <ul>@for (r of b.ratenplan; track r.faellig) { <li>{{ r.faellig | datum }}: {{ r.betrag | euro }}</li> }</ul>
          }
          <div class="tabelle-wrapper mt"><table class="tabelle"><thead><tr><th>Datum</th><th>Fällig</th><th>Buchung</th><th>Text</th><th class="betrag">Betrag</th></tr></thead><tbody>
            @for (x of b.konto; track x.id) { <tr><td>{{ x.datum | datum }}</td><td>{{ x.faellig ? (x.faellig | datum) : '' }}</td><td>{{ buchungsart[x.art] }}</td><td>{{ x.text }}</td>
              <td class="betrag" [class.leise]="x.art === 'SOLL'">{{ (['ZAHLUNG', 'GUTSCHRIFT', 'RATE'].includes(x.art) ? '+' : '−') }} {{ x.betrag | euro }}</td></tr> }
          </tbody></table></div>
        </section>
      }
      @if (b.arbeitgebermeldungen.length) {
        <section class="karte"><h2>Meldungen Ihres Arbeitgebers</h2>
          <table class="tabelle"><thead><tr><th>Zeitraum</th><th>Arbeitgeber</th><th>Grund</th><th class="betrag">Entgelt</th><th>Eingang</th></tr></thead><tbody>
            @for (m of b.arbeitgebermeldungen; track m.id) { <tr><td>{{ m.zeitraumVon | datum }} – {{ m.zeitraumBis | datum }}</td><td>{{ m.arbeitgeber }}</td><td>{{ meldegrund[m.grund] }}</td>
              <td class="betrag">{{ m.entgelt ? (m.entgelt | euro) : '–' }}</td><td>{{ m.eingang | datum }}</td></tr> }
          </tbody></table>
        </section>
      }
      <section class="karte"><h2>Weitere Möglichkeiten</h2><ul class="liste-ohne">
        <li><a routerLink="/profil">Bankverbindung und SEPA-Mandat verwalten</a></li>
        <!-- Nur Anträge, die für die Versicherungsart der Person verfügbar sind (z. B. Einkommen nur für Selbstzahlende) -->
        @if (verfuegbar('EINKOMMEN')) { <li><a routerLink="/antraege/neu/EINKOMMEN">Einkommensänderung mitteilen</a></li> }
        @if (verfuegbar('STEUERBESCHEID')) { <li><a routerLink="/antraege/neu/STEUERBESCHEID">Einkommensteuerbescheid hochladen</a></li> }
        @if (verfuegbar('RATENZAHLUNG') && verfuegbar('STUNDUNG')) {
          <li><a routerLink="/antraege/neu/RATENZAHLUNG">Ratenzahlung</a> oder <a routerLink="/antraege/neu/STUNDUNG">Stundung</a> beantragen</li>
        } @else if (verfuegbar('RATENZAHLUNG')) { <li><a routerLink="/antraege/neu/RATENZAHLUNG">Ratenzahlung beantragen</a></li>
        } @else if (verfuegbar('STUNDUNG')) { <li><a routerLink="/antraege/neu/STUNDUNG">Stundung beantragen</a></li> }
      </ul></section>
    }`,
  styles: [`
    /* Säulen ab Null: Die Fläche hat eine feste Höhe, die Säule füllt sie anteilig */
    .diagramm{display:flex;padding-top:1.6rem}
    .saeule{flex:1;display:flex;flex-direction:column;align-items:center;outline-offset:2px}
    .flaeche{height:150px;width:100%;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid var(--vp-text-leise)}
    .bar{position:relative;width:55%;max-width:3rem;background:var(--vp-primaer);border-radius:4px 4px 0 0;min-height:2px}
    .wert{position:absolute;bottom:calc(100% + .25rem);left:50%;transform:translateX(-50%);white-space:nowrap;font-size:.8rem;color:var(--vp-text);visibility:hidden}
    .wert.immer,.saeule:hover .wert,.saeule:focus .wert{visibility:visible}
    .saeule:hover .bar,.saeule:focus .bar{background:var(--vp-primaer-dunkel)}
    .jahr{font-size:.85rem;color:var(--vp-text-leise);margin-top:.3rem}
  `],
})
export class BeitraegeComponent implements OnInit {
  private api = inject(Api);
  private ui = inject(UiService);
  readonly b = signal<BeitragsUebersicht | null>(null);
  readonly steuerbescheid = signal<Anhang[]>([]);
  jahreseinkommen: number | null = null;
  mandatIban = '';
  mandatInhaber = '';
  mandatZustimmung = false;

  private async ausfuehren(f: () => Promise<unknown>, meldung: string) {
    try {
      await f();
      this.ui.erfolg(meldung);
      this.b.set(await this.api.get<BeitragsUebersicht>('/api/beitraege'));
    } catch (e) {
      this.ui.fehler(fehlertext(e));
    }
  }

  einkommenSenden() {
    return this.ausfuehren(() => this.api.post('/api/beitraege/einkommen', { jahreseinkommen: this.jahreseinkommen, dateiId: this.steuerbescheid()[0]?.id }),
      'Danke! Ihren neuen Beitragsbescheid finden Sie im Postfach.');
  }

  mandatErteilen() {
    return this.ausfuehren(() => this.api.post('/api/beitraege/sepa-mandat', { iban: this.mandatIban, kontoinhaber: this.mandatInhaber, einwilligung: this.mandatZustimmung }),
      'Ihr SEPA-Lastschriftmandat ist erteilt.');
  }

  async mandatWiderrufen() {
    if (!(await this.ui.bestaetigen('Mandat widerrufen', 'Künftige Beiträge überweisen Sie dann selbst. Fortfahren?', { bestaetigen: 'Widerrufen', gefaehrlich: true }))) return;
    await this.ausfuehren(() => this.api.delete('/api/beitraege/sepa-mandat'), 'Das Mandat ist widerrufen.');
  }

  rueckstandZahlen() {
    return this.ausfuehren(() => this.api.post('/api/beitraege/rueckstand/zahlen', {}), 'Überweisung ausgeführt – der Rückstand ist ausgeglichen.');
  }
  readonly buchungsart = BUCHUNGSART;
  readonly zahlungsweg = ZAHLUNGSWEG;
  readonly meldegrund: Record<string, string> = { ANMELDUNG: 'Anmeldung', JAHRESMELDUNG: 'Jahresmeldung', ABMELDUNG: 'Abmeldung', UNTERBRECHUNG: 'Unterbrechung (Krankengeld)' };
  private max = computed(() => Math.max(1, ...(this.b()?.entwicklung ?? []).map(e => e.monatsbeitrag)));
  /** Codes der Anträge, die der Person zur Verfügung stehen */
  private readonly verfuegbareAntraege = signal<Set<string>>(new Set());
  async ngOnInit() {
    const [b, formulare] = await Promise.all([this.api.get<BeitragsUebersicht>('/api/beitraege'), this.api.get<{ code: string; verfuegbar: boolean }[]>('/api/formulare')]);
    this.verfuegbareAntraege.set(new Set(formulare.filter(f => f.verfuegbar).map(f => f.code)));
    this.b.set(b);
  }
  verfuegbar(code: string) {
    return this.verfuegbareAntraege().has(code);
  }
  hoehe(w: number) {
    return (w / this.max()) * 100;
  }
  komma(n: number) {
    return String(n).replace('.', ',');
  }
  entwicklungText() {
    return (this.b()?.entwicklung ?? []).map(e => `${e.jahr}: ${e.monatsbeitrag} Euro`).join(', ');
  }
}
