import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { ROLLEN_TEXT } from '../vertrieb-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Berechtigungskonzept, DatenschutzApi, Loeschkonzept } from './datenschutz-api.service';
import { DatenschutzAnfragenComponent } from './datenschutz-anfragen.component';
import { DatenschutzZugriffeComponent } from './datenschutz-zugriffe.component';

type Ansicht = 'ANFRAGEN' | 'ZUGRIFFE' | 'LOESCHEN' | 'BERECHTIGUNGEN';

const STAND: Record<string, string> = { UMGESETZT: 'umgesetzt', KONZEPT: 'Konzept', GEPLANT: 'geplant', IN_ARBEIT: 'in Arbeit' };
const AUSLOESER: Record<string, string> = { TAEGLICH: 'täglicher Lauf', MANUELL: 'von Hand' };

/**
 * Datenschutz (Modul 10): Anfragen von Betroffenen mit Monatsfrist, Lösch- und Aufbewahrungskonzept mit Löschprotokoll und das aus dem System erzeugte Datenschutz- und
 * Berechtigungskonzept. Datenschutz bearbeitet, Revision liest mit; das Berechtigungskonzept sieht auch die CRM-Administration.
 */
@Component({
  selector: 'vs-datenschutz',
  imports: [RouterLink, DatumPipe, SymbolComponent, DatenschutzAnfragenComponent, DatenschutzZugriffeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Datenschutz</h1>
      <span class="leise klein">Sozialdatenschutz nach DSGVO, § 35 SGB I, §§ 67 ff. SGB X, § 284 SGB V</span>
    </div>
    <nav class="reiter" aria-label="Bereiche des Datenschutzes">
      @for (r of reiter(); track r[0]) {
        <a [routerLink]="[]" [queryParams]="{ ansicht: r[0] === reiter()[0][0] ? null : r[0], anfrage: null, meldung: null }" [attr.aria-current]="ansicht() === r[0] ? 'page' : null">{{ r[1] }}</a>
      }
    </nav>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @switch (ansicht()) {
      @case ('ANFRAGEN') { <vs-ds-anfragen [id]="anfrage()" /> }
      @case ('ZUGRIFFE') { <vs-ds-zugriffe [id]="meldung()" /> }
      @case ('LOESCHEN') {
        @if (lk(); as lk) {
          <p class="hinweis klein">{{ lk.hinweis }}</p>
          <div class="kacheln">
            <div class="kachel"><p class="titel">Löschregeln</p><p class="wert">{{ lk.regeln.length }}</p><p class="unter">täglich durchgesetzt</p></div>
            <div class="kachel"><p class="titel">Heute fällig</p><p class="wert" id="ds-heute">{{ summe('faelligHeute') }}</p><p class="unter">Datensätze</p></div>
            <div class="kachel"><p class="titel">In {{ lk.vorschauTage }} Tagen fällig</p><p class="wert" id="ds-vorschau">{{ summe('faelligVorschau') }}</p><p class="unter">Datensätze (Vorschau)</p></div>
            <div class="kachel" [class.alarm]="lk.ohneFrist.length > 0"><p class="titel">Ohne Frist</p><p class="wert">{{ lk.ohneFrist.length }}</p><p class="unter">Datenarten, Frist festzulegen</p></div>
            <div class="kachel"><p class="titel">Letzter Löschlauf</p>
              @if (lk.laeufe[0]; as l) { <p class="wert klein-wert">{{ l.zeitpunkt | datum: true }}</p><p class="unter">{{ l.summe }} Datensätze · {{ ausloeser(l.ausloeser) }}</p> }
              @else { <p class="wert">–</p> }</div>
          </div>
          @if (lk.rechte.ausfuehren) {
            <p><button type="button" class="btn klein primaer" id="ds-lauf" (click)="loeschlauf()" [disabled]="arbeitet()">
              <vp-symbol name="trash-2" [groesse]="15" /> Löschlauf jetzt ausführen</button>
              <span class="leise klein"> Löscht nur, was nach den Regeln heute fällig ist. Der Lauf steht im Löschprotokoll und im Revisionsprotokoll.</span></p>
          }

          <section class="vs-box" aria-labelledby="ds-regeln-t">
            <h2 id="ds-regeln-t">Löschregeln</h2>
            <div class="tabelle-scroll">
              <table class="vs-tabelle" id="ds-regeln">
                <thead><tr><th scope="col">Datenart</th><th scope="col">Bereich</th><th scope="col">Frist</th><th scope="col">Rechtsgrundlage</th><th scope="col">Aktion</th>
                  <th scope="col" class="zahl">Heute fällig</th><th scope="col" class="zahl">In {{ lk.vorschauTage }} Tagen</th></tr></thead>
                <tbody>
                  @for (r of lk.regeln; track r.code) {
                    <tr [attr.data-regel]="r.code"><th scope="row">{{ r.datenart }}<div class="leise klein">Modul {{ r.modul }}</div></th><td>{{ r.bereichName }}</td><td>{{ r.frist }}</td>
                      <td class="klein">{{ r.rechtsgrundlage }}</td><td>{{ r.aktion === 'ANONYMISIEREN' ? 'Personenbezug entfernen' : 'Löschen' }}</td>
                      <td class="zahl">{{ r.faelligHeute }}</td><td class="zahl">{{ r.faelligVorschau }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          <section class="vs-box warnbox" aria-labelledby="ds-ohne-t" id="ds-ohne">
            <h2 id="ds-ohne-t"><vp-symbol name="shield-alert" [groesse]="17" /> Datenarten ohne festgelegte Frist</h2>
            <p class="klein">Für diese Daten löscht VitaSale noch nicht automatisch. Die Frist legt der Auftraggeber mit dem Datenschutz fest; die Vorschläge sind ein Entwurf.</p>
            <div class="tabelle-scroll">
              <table class="vs-tabelle">
                <thead><tr><th scope="col">Datenart</th><th scope="col">Bereich</th><th scope="col">Vorschlag</th><th scope="col">Grundlage</th></tr></thead>
                <tbody>
                  @for (o of lk.ohneFrist; track o.code) {
                    <tr [attr.data-ohne]="o.code"><th scope="row">{{ o.datenart }}</th><td>{{ o.bereichName }}</td><td>{{ o.vorschlag }}</td><td class="klein">{{ o.grundlage }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          <section class="vs-box" aria-labelledby="ds-protokoll-t">
            <h2 id="ds-protokoll-t" tabindex="-1">Löschprotokoll</h2>
            <p class="leise klein">Nur Anzahlen je Regel – keine Inhalte und keine Personen.</p>
            <table class="vs-tabelle" id="ds-protokoll">
              <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Auslöser</th><th scope="col">Ergebnis</th><th scope="col" class="zahl">Summe</th></tr></thead>
              <tbody>
                @for (l of lk.laeufe; track l.id) {
                  <tr><td class="nowrap">{{ l.zeitpunkt | datum: true }}</td><td>{{ ausloeser(l.ausloeser) }}@if (l.von) { · {{ l.von }} }</td>
                    <td>@for (e of l.ergebnis; track e.code) { <div>{{ e.datenart }}: {{ e.anzahl }} {{ e.aktion === 'ANONYMISIEREN' ? 'anonymisiert' : 'gelöscht' }}</div> }
                      @empty { <span class="leise">nichts fällig</span> }</td>
                    <td class="zahl">{{ l.summe }}</td></tr>
                } @empty { <tr><td colspan="4" class="leise">Noch kein Löschlauf.</td></tr> }
              </tbody>
            </table>
          </section>
        } @else if (!fehler()) { <p class="leise" role="status">Löschkonzept wird geladen …</p> }
      }
      @case ('BERECHTIGUNGEN') {
        @if (bk(); as bk) {
          <div class="kopfzeile">
            <p class="hinweis klein">{{ bk.hinweis }}</p>
            <button type="button" class="btn klein" (click)="drucken()"><vp-symbol name="printer" [groesse]="15" /> Drucken</button>
          </div>
          <section class="vs-box" aria-labelledby="ds-matrix-t">
            <h2 id="ds-matrix-t">Rollen und Datenbereiche</h2>
            <p class="leise klein" id="ds-erzeugt">Erzeugt aus den Rollenangaben von {{ bk.endpunkte }} Endpunkten am {{ bk.erzeugt | datum: true }}.
              „ändern“: mindestens ein ändernder Zugriff; „lesen“: nur lesend. Einschränkungen innerhalb eines Bereichs stehen darunter.</p>
            <div class="tabelle-scroll">
              <table class="vs-tabelle matrix" id="ds-matrix">
                <caption class="sr-only">Zugriff je Rolle und Datenbereich</caption>
                <thead><tr><th scope="col">Rolle</th>@for (b of bk.bereiche; track b.code) { <th scope="col" [attr.data-bereich]="b.code">{{ b.name }}</th> }</tr></thead>
                <tbody>
                  @for (r of bk.rollen; track r) {
                    <tr [attr.data-rolle]="r"><th scope="row">{{ rolle(r) }}</th>
                      @for (b of bk.bereiche; track b.code) {
                        <td [class]="b.zugriff[r] ?? 'kein'">{{ b.zugriff[r] === 'AENDERN' ? 'ändern' : b.zugriff[r] === 'LESEN' ? 'lesen' : '–' }}</td>
                      }</tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          <section class="vs-box" aria-labelledby="ds-bereiche-t">
            <h2 id="ds-bereiche-t">Datenbereiche und Schutzregeln</h2>
            @for (b of bk.bereiche; track b.code) {
              <article class="bereich" [id]="'ds-b-' + b.code" [attr.aria-labelledby]="'ds-bt-' + b.code">
                <h3 [id]="'ds-bt-' + b.code">{{ b.name }}</h3>
                <p class="klein">{{ b.daten }}</p>
                <ul class="klein">@for (i of b.inhaltsregeln; track $index) { <li>{{ i.text }} <span class="leise">({{ i.fundstelle }})</span></li> }</ul>
                @if (b.endpunkte.length) {
                  <details class="klein"><summary>{{ b.endpunkte.length }} Endpunkte</summary>
                    <table class="vs-tabelle"><thead><tr><th scope="col">Pfad</th><th scope="col">Methoden</th><th scope="col">Rollen</th></tr></thead>
                      <tbody>@for (e of b.endpunkte; track e.pfad + e.methoden) { <tr><td><code>{{ e.pfad }}</code></td><td>{{ e.methoden }}</td><td>{{ rollenText(e.rollen) }}</td></tr> }</tbody></table>
                  </details>
                }
              </article>
            }
          </section>

          <section class="vs-box" aria-labelledby="ds-tom-t">
            <h2 id="ds-tom-t">Technische und organisatorische Maßnahmen</h2>
            <table class="vs-tabelle" id="ds-massnahmen">
              <thead><tr><th scope="col">Anforderung (12.3)</th><th scope="col">Stand</th><th scope="col">Umsetzung</th></tr></thead>
              <tbody>@for (m of bk.massnahmen; track m.code) {
                <tr [attr.data-massnahme]="m.code"><th scope="row">{{ m.name }}</th><td><span class="marke" [class]="'marke ' + m.stand">{{ stand(m.stand) }}</span></td><td class="klein">{{ m.text }}</td></tr>
              }</tbody>
            </table>
          </section>
        } @else if (!fehler()) { <p class="leise" role="status">Berechtigungskonzept wird erzeugt …</p> }
      }
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .tabelle-scroll { overflow-x: auto; }
    .kachel.alarm { border-color: var(--vp-warnung, #b45309); }
    .klein-wert { font-size: 1rem !important; }
    .warnbox { border-left: 4px solid var(--vp-warnung, #b45309); }
    .warnbox h2 { display: flex; align-items: center; gap: .35rem; }
    .kopfzeile { display: flex; gap: .75rem; align-items: flex-start; }
    .kopfzeile .hinweis { flex: 1; margin: 0 0 .75rem; }
    .matrix th[data-bereich] { font-size: .75rem; vertical-align: bottom; min-width: 5.5rem; }
    .matrix td { text-align: center; font-size: .8rem; }
    .matrix td.AENDERN { font-weight: 700; background: var(--vp-primaer-hell); }
    .matrix td.LESEN { background: var(--vp-hintergrund, #f4f6f8); }
    .matrix td.kein { color: var(--vp-text-leise); }
    .bereich { border-top: 1px solid var(--vp-rand); padding: .5rem 0; }
    .bereich h3 { font-size: 1rem; margin: 0 0 .2rem; }
    .marke.UMGESETZT { background: var(--vp-erfolg-hell, #dcfce7); color: var(--vp-erfolg, #166534); }
    .marke.KONZEPT, .marke.IN_ARBEIT { background: var(--vp-warnung-hell, #fef3c7); color: #78350f; }
    .marke.GEPLANT { background: var(--vp-hintergrund, #eef1f4); color: var(--vp-text); }
    .nowrap { white-space: nowrap; }
    @media print {
      .reiter, .kopfzeile button, details { display: none; }
      .tabelle-scroll { overflow: visible; }
    }
  `],
})
export class DatenschutzComponent implements OnInit {
  private api = inject(DatenschutzApi);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  private sitzung = inject(SitzungService);
  private readonly param = signal('');
  readonly anfrage = signal('');
  readonly meldung = signal('');

  readonly lk = signal<Loeschkonzept | null>(null);
  readonly bk = signal<Berechtigungskonzept | null>(null);
  readonly fehler = signal('');
  readonly arbeitet = signal(false);

  readonly reiter = computed<[Ansicht, string][]>(() => {
    const alle: [Ansicht, string][] = [['ANFRAGEN', 'Anfragen von Betroffenen'], ['ZUGRIFFE', 'Auffällige Zugriffe'], ['LOESCHEN', 'Löschkonzept'], ['BERECHTIGUNGEN', 'Berechtigungskonzept']];
    // Die CRM-Administration sieht nur das Berechtigungskonzept
    return this.sitzung.benutzer()?.rolle === 'CRM_ADMINISTRATOR' ? alle.filter(r => r[0] === 'BERECHTIGUNGEN') : alle;
  });
  readonly ansicht = computed<Ansicht>(() => this.reiter().find(r => r[0] === this.param())?.[0] ?? this.reiter()[0][0]);

  ngOnInit() {
    this.route.queryParamMap.subscribe(q => {
      this.param.set(q.get('ansicht') ?? '');
      this.anfrage.set(q.get('anfrage') ?? '');
      this.meldung.set(q.get('meldung') ?? '');
      this.laden();
    });
  }

  rolle(r: string) { return ROLLEN_TEXT[r] ?? ({ EXTERNER_PARTNER: 'Partnerportal: Partnerunternehmen', EXTERNER_VERMITTLER: 'Partnerportal: Vermittler' } as Record<string, string>)[r] ?? r; }
  rollenText(r: string[]) { return r.length ? r.map(x => this.rolle(x)).join(', ') : 'alle angemeldeten Mitarbeitenden'; }
  stand(s: string) { return STAND[s] ?? s; }
  ausloeser(a: string) { return AUSLOESER[a] ?? a; }
  summe(feld: 'faelligHeute' | 'faelligVorschau') { return (this.lk()?.regeln ?? []).reduce((s, r) => s + r[feld], 0); }
  drucken() { window.print(); }

  async laden() {
    this.fehler.set('');
    try {
      if (this.ansicht() === 'LOESCHEN') this.lk.set(await this.api.loeschkonzept());
      else if (this.ansicht() === 'BERECHTIGUNGEN') this.bk.set(await this.api.berechtigungskonzept());
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async loeschlauf() {
    this.arbeitet.set(true);
    try {
      const l = await this.api.loeschlauf();
      this.ui.erfolg(l.summe ? `Löschlauf ausgeführt: ${l.summe} Datensätze gelöscht oder anonymisiert.` : 'Löschlauf ausgeführt: nichts fällig.');
      this.lk.set(await this.api.loeschkonzept());
      setTimeout(() => document.getElementById('ds-protokoll-t')?.focus());
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
