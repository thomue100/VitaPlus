import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { speichern } from '../verguetung/verguetung-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Abo, BerichteApi, Berichtsbeschreibung, Dashboard, Kachel, Katalog, saeulen, Stand, veraenderung, wertText } from './berichte-api.service';

type Ansicht = 'DASHBOARD' | 'BERICHTE' | 'ABOS';

/**
 * Reporting (Modul 9): persönliches Dashboard, Standardberichte (nach Rolle) sowie Berichtsabos mit Ablage. Werte mit 1–4 Fällen
 * erscheinen in Aufschlüsselungen als „< 5“; Produktivität nur je Team.
 */
@Component({
  selector: 'vs-berichte',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Berichte</h1>
      @if (k(); as k) { <span class="leise klein">{{ k.alle ? 'Alle Standardberichte' : k.berichte.length === 1 ? '1 Bericht für Ihre Rolle' : k.berichte.length + ' Berichte für Ihre Rolle' }}</span> }
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (k(); as k) {
      <nav class="reiter" aria-label="Bereiche des Reportings">
        @for (r of reiter; track r[0]) {
          <a [routerLink]="[]" [queryParams]="{ ansicht: r[0] === 'DASHBOARD' ? null : r[0] }" [attr.aria-current]="ansicht() === r[0] ? 'page' : null">{{ r[1] }}</a>
        }
      </nav>
      <p class="hinweis-dv">Berichte zeigen nur zusammengefasste Werte. Zellen mit 1 bis 4 Fällen erscheinen als „&lt; 5“; Leistungswerte gibt es nur je Team, nicht je Person.</p>

      @switch (ansicht()) {
        @case ('BERICHTE') {
          @for (g of gruppen(); track g.bereich) {
            <section class="vs-box" [attr.aria-labelledby]="'bg-' + $index">
              <h2 [id]="'bg-' + $index">{{ g.bereich }}</h2>
              <ul class="berichtsliste">
                @for (r of g.berichte; track r.code) {
                  <li [attr.data-bericht]="r.code">
                    <a [routerLink]="['/vertrieb/berichte', r.code]"><strong>{{ r.titel }}</strong></a>
                    <span class="leise klein">{{ r.beschreibung }}</span>
                    <span class="klein kennz">{{ kennzahlenText(r) }}</span>
                  </li>
                }
              </ul>
            </section>
          }
        }
        @case ('ABOS') {
          <section class="vs-box" aria-labelledby="ab-titel" id="ab-abos">
            <h2 id="ab-titel">Meine Berichtsabos</h2>
            <p class="klein leise">Abos erstellen den Bericht wöchentlich (montags, für die Vorwoche) oder monatlich (am 1., für den Vormonat) und legen ihn hier ab. Die E-Mail-Benachrichtigung enthält keine Zahlen.</p>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Berichtsabos</caption>
              <thead><tr><th scope="col">Bericht</th><th scope="col">Rhythmus</th><th scope="col">Filter</th><th scope="col">Nächster Stand</th><th scope="col"><span class="sr-only">Aktionen</span></th></tr></thead>
              <tbody>
                @for (a of abos(); track a.id) {
                  <tr [attr.data-abo]="a.id">
                    <th scope="row">{{ a.berichtTitel }}</th>
                    <td>{{ a.rhythmusText }}</td>
                    <td>{{ filterText(a.filter) }}</td>
                    <td>@if (a.aktiv) { {{ a.naechsterLauf | datum }} } @else { <span class="angehalten">Angehalten: {{ a.angehalten }}</span> }</td>
                    <td class="aktion">
                      @if (a.aktiv) { <button type="button" class="btn klein" (click)="jetzt(a)" [disabled]="arbeitet()">Jetzt ablegen</button> }
                      <button type="button" class="btn klein" (click)="beenden(a)" [disabled]="arbeitet()" [attr.aria-label]="'Abo ' + a.berichtTitel + ' beenden'"><vp-symbol name="trash-2" [groesse]="14" /> Beenden</button>
                    </td>
                  </tr>
                } @empty { <tr><td colspan="5" class="leise">Noch keine Abos. Ein Abo legen Sie in einem Bericht über „Berichtsabo“ an.</td></tr> }
              </tbody>
            </table>
          </section>
          <section class="vs-box" aria-labelledby="al-titel" id="ab-ablage">
            <h2 id="al-titel">Ablage</h2>
            <p class="klein leise">Abgelegte Stände bleiben 13 Monate und sind nur für Sie sichtbar.</p>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Abgelegte Berichtsstände</caption>
              <thead><tr><th scope="col">Bericht</th><th scope="col">Zeitraum</th><th scope="col">Abgelegt</th><th scope="col"><span class="sr-only">Aktionen</span></th></tr></thead>
              <tbody>
                @for (s of ablage(); track s.id) {
                  <tr [attr.data-stand]="s.id">
                    <th scope="row"><a [routerLink]="['/vertrieb/berichte', s.bericht]" [queryParams]="{ stand: s.id }">{{ s.berichtTitel }}</a>@if (filterText(s.filter) !== 'keine') { <span class="leise klein"> · {{ filterText(s.filter) }}</span> }</th>
                    <td>{{ s.zeitraumText }}</td>
                    <td>{{ s.erstellt | datum:true }}</td>
                    <td class="aktion"><button type="button" class="btn klein" (click)="standExport(s)" [disabled]="arbeitet()" [attr.aria-label]="'Stand ' + s.berichtTitel + ' ' + s.zeitraumText + ' als CSV'"><vp-symbol name="download" [groesse]="14" /> CSV</button></td>
                  </tr>
                } @empty { <tr><td colspan="4" class="leise">Noch keine abgelegten Berichte.</td></tr> }
              </tbody>
            </table>
          </section>
        }
        @default {
          @if (d(); as d) {
            <div class="dash-kopf">
              <form class="formular-dicht dash-zeit" (submit)="$event.preventDefault()" aria-label="Zeitraum des Dashboards">
                <div class="feld"><label for="db-zeitraum">Zeitraum</label>
                  <select id="db-zeitraum" name="zeitraum" [ngModel]="d.zeitraum" (ngModelChange)="zeitraumSetzen($event)" [disabled]="arbeitet()">
                    @for (z of zeitraeume(); track z[0]) { <option [value]="z[0]">{{ z[1] }}</option> }
                  </select></div>
              </form>
              <span class="leise klein" id="db-zeitraum-text">{{ d.zeitraumText }} · Vergleich {{ d.vorherText }}</span>
              <div class="rechts">
                <button type="button" class="btn klein" id="db-anpassen" (click)="bearbeitenUmschalten()" [attr.aria-expanded]="bearbeiten()"><vp-symbol name="settings" [groesse]="15" /> Kennzahlen wählen</button>
              </div>
            </div>

            @if (bearbeiten()) {
              <form class="vs-box" id="db-auswahl" (submit)="$event.preventDefault(); auswahlSpeichern()" aria-label="Kennzahlen des Dashboards">
                <p class="klein">Wählen Sie bis zu {{ k.maxKacheln }} Kennzahlen ({{ gewaehlt().size }} gewählt).</p>
                <div class="auswahl">
                  @for (b of d.auswahl; track b.bericht) {
                    <fieldset>
                      <legend>{{ b.titel }}</legend>
                      @for (x of b.kennzahlen; track x.code) {
                        <label class="haken"><input type="checkbox" [checked]="gewaehlt().has(b.bericht + '/' + x.code)" (change)="umschalten(b.bericht + '/' + x.code)"
                          [disabled]="!gewaehlt().has(b.bericht + '/' + x.code) && gewaehlt().size >= k.maxKacheln" /> {{ x.titel }}</label>
                      }
                    </fieldset>
                  }
                </div>
                <div class="knoepfe">
                  <button type="submit" class="btn primaer klein" [disabled]="arbeitet() || !gewaehlt().size">Speichern</button>
                  <button type="button" class="btn klein" (click)="bearbeiten.set(false)">Abbrechen</button>
                  @if (!d.standard) { <button type="button" class="btn klein" id="db-standard" (click)="zuruecksetzen()" [disabled]="arbeitet()">Standard für meine Rolle</button> }
                </div>
              </form>
            }

            <div class="dash" id="db-kacheln">
              @for (x of d.kacheln; track x.bericht + x.kennzahl) {
                <a class="dkachel" [routerLink]="['/vertrieb/berichte', x.bericht]" [queryParams]="{ zeitraum: d.zeitraum }" [attr.data-kachel]="x.bericht + '/' + x.kennzahl">
                  <span class="b">{{ x.berichtTitel }}</span>
                  <span class="t">{{ x.titel }}</span>
                  <span class="w" [class.ohne]="x.wert == null">{{ wert(x, x.einheit) }}</span>
                  <span class="u">@if (delta(x); as dd) { <strong>{{ dd.text }}</strong> ggü. Vorzeitraum } @else { kein Vergleich }</span>
                  @if (mini(x); as m) {
                    <svg class="spark" viewBox="0 0 200 40" aria-hidden="true" focusable="false">
                      @for (s of m.saeulen; track $index) {
                        @if (s.leer) { <rect class="leer" [attr.x]="s.x" [attr.y]="m.null - 2" [attr.width]="s.w" height="2" /> }
                        @else { <rect [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" rx="1" /> }
                      }
                    </svg>
                  }
                </a>
              } @empty { <p class="leise">Keine Kennzahlen gewählt.</p> }
            </div>
          } @else { <p class="leise" role="status">Dashboard wird geladen …</p> }
        }
      }
    } @else if (!fehler()) { <p class="leise" role="status">Berichte werden geladen …</p> }
  `,
  styles: [VS_STIL, SERVICECENTER_STIL, `
    .berichtsliste { list-style: none; margin: 0; padding: 0; }
    .berichtsliste li { display: flex; flex-direction: column; gap: .1rem; padding: .55rem 0; border-bottom: 1px solid var(--vp-rand); }
    .berichtsliste li:last-child { border-bottom: 0; }
    .kennz { color: var(--vp-text-leise); }
    .aktion { text-align: right; white-space: nowrap; }
    .aktion .btn + .btn { margin-left: .3rem; }
    .angehalten { color: #7a5200; }
    .dash-kopf { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .75rem; margin-bottom: .75rem; }
    .dash-kopf .rechts { margin-left: auto; }
    .dash-zeit .feld { margin: 0; }
    .auswahl { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: .5rem .9rem; }
    fieldset { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .4rem .7rem .55rem; margin: 0; }
    legend { font-weight: 600; font-size: .85rem; padding: 0 .25rem; }
    .haken { display: flex; gap: .4rem; align-items: center; font-size: .88rem; padding: .1rem 0; }
    .knoepfe { display: flex; gap: .4rem; margin-top: .75rem; flex-wrap: wrap; }
    .dash { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: .75rem; }
    .dkachel { display: flex; flex-direction: column; gap: .1rem; background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .7rem .85rem .6rem;
      text-decoration: none; color: var(--vp-text); }
    .dkachel:hover, .dkachel:focus-visible { border-color: var(--vp-primaer); box-shadow: 0 1px 4px rgba(0,0,0,.08); }
    .dkachel .b { font-size: .74rem; color: var(--vp-text-leise); text-transform: uppercase; letter-spacing: .03em; }
    .dkachel .t { font-size: .88rem; font-weight: 600; }
    .dkachel .w { font-size: 1.6rem; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: .15rem; }
    .dkachel .w.ohne { color: var(--vp-text-leise); font-size: 1.15rem; }
    .dkachel .u { font-size: .78rem; color: var(--vp-text-leise); }
    .dkachel .u strong { color: var(--vp-text); font-weight: 600; }
    .spark { width: 100%; height: 40px; margin-top: .4rem; display: block; }
    .spark rect { fill: #257de0; }
    .spark rect.leer { fill: #9aa5b1; }
  `],
})
export class BerichteComponent implements OnInit {
  private api = inject(BerichteApi);
  private route = inject(ActivatedRoute);
  private ui = inject(UiService);

  readonly reiter: [Ansicht, string][] = [['DASHBOARD', 'Dashboard'], ['BERICHTE', 'Berichte'], ['ABOS', 'Abos und Ablage']];
  readonly k = signal<Katalog | null>(null);
  readonly d = signal<Dashboard | null>(null);
  readonly abos = signal<Abo[]>([]);
  readonly ablage = signal<Stand[]>([]);
  readonly fehler = signal('');
  readonly arbeitet = signal(false);
  readonly bearbeiten = signal(false);
  readonly gewaehlt = signal<Set<string>>(new Set());
  private readonly param = signal('');

  readonly ansicht = computed<Ansicht>(() => {
    const p = this.param();
    return p === 'ABLAGE' ? 'ABOS' : (this.reiter.find(r => r[0] === p)?.[0] ?? 'DASHBOARD');
  });
  readonly zeitraeume = computed(() => Object.entries(this.k()?.zeitraeume ?? {}).filter(z => z[0] !== 'FREI'));
  readonly gruppen = computed(() => {
    const m = new Map<string, Berichtsbeschreibung[]>();
    for (const r of this.k()?.berichte ?? []) m.set(r.bereich, [...(m.get(r.bereich) ?? []), r]);
    return [...m.entries()].map(([bereich, berichte]) => ({ bereich, berichte }));
  });

  readonly wert = wertText;
  readonly delta = veraenderung;

  ngOnInit() {
    this.route.queryParamMap.subscribe(q => {
      this.param.set(q.get('ansicht') ?? '');
      this.nachladen();
    });
    this.laden();
  }

  async laden() {
    try {
      this.k.set(await this.api.katalog());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  private async nachladen() {
    try {
      if (this.ansicht() === 'DASHBOARD') this.d.set(await this.api.dashboard());
      if (this.ansicht() === 'ABOS') {
        const [a, s] = await Promise.all([this.api.abos(), this.api.ablage()]);
        this.abos.set(a);
        this.ablage.set(s);
      }
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  kennzahlenText(r: Berichtsbeschreibung) {
    return r.kennzahlen.map(k => k.titel).join(' · ');
  }

  filterText(f: Record<string, string>) {
    const e = Object.entries(f ?? {});
    return e.length ? e.map(([, v]) => v).join(', ') : 'keine';
  }

  mini(x: Kachel) {
    return x.punkte?.length > 1 ? saeulen(x.punkte, 200, 40, 0, 2, 0) : null;
  }

  bearbeitenUmschalten() {
    const d = this.d();
    if (!this.bearbeiten() && d) this.gewaehlt.set(new Set(d.kacheln.map(x => x.bericht + '/' + x.kennzahl)));
    this.bearbeiten.set(!this.bearbeiten());
  }

  umschalten(schluessel: string) {
    const s = new Set(this.gewaehlt());
    if (s.has(schluessel)) s.delete(schluessel);
    else s.add(schluessel);
    this.gewaehlt.set(s);
  }

  private async speichernMit(zeitraum: string, kacheln: { bericht: string; kennzahl: string }[], meldung: string) {
    this.arbeitet.set(true);
    try {
      this.d.set(await this.api.dashboardSpeichern({ zeitraum, kacheln }));
      this.bearbeiten.set(false);
      this.ui.erfolg(meldung);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  auswahlSpeichern() {
    const d = this.d();
    if (!d) return;
    // Reihenfolge: bisherige Kacheln zuerst, neue in Katalogreihenfolge dahinter
    const g = this.gewaehlt();
    const alt = d.kacheln.map(x => x.bericht + '/' + x.kennzahl).filter(x => g.has(x));
    const neu = d.auswahl.flatMap(b => b.kennzahlen.map(x => b.bericht + '/' + x.code)).filter(x => g.has(x) && !alt.includes(x));
    const kacheln = [...alt, ...neu].map(x => { const [bericht, kennzahl] = x.split('/'); return { bericht, kennzahl }; });
    this.speichernMit(d.zeitraum, kacheln, 'Ihr Dashboard wurde gespeichert.');
  }

  zeitraumSetzen(z: string) {
    const d = this.d();
    if (!d) return;
    this.speichernMit(z, d.kacheln.map(x => ({ bericht: x.bericht, kennzahl: x.kennzahl })), 'Zeitraum des Dashboards geändert.');
  }

  async zuruecksetzen() {
    this.arbeitet.set(true);
    try {
      this.d.set(await this.api.dashboardZuruecksetzen());
      this.bearbeiten.set(false);
      this.ui.erfolg('Das Dashboard zeigt wieder die Standardauswahl Ihrer Rolle.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async jetzt(a: Abo) {
    this.arbeitet.set(true);
    try {
      const s = await this.api.aboJetzt(a.id);
      this.ablage.set(await this.api.ablage());
      this.ui.erfolg(`Stand für ${s.zeitraumText} abgelegt.`);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async beenden(a: Abo) {
    if (!confirm(`Abo „${a.berichtTitel}“ beenden? Bereits abgelegte Stände bleiben erhalten.`)) return;
    this.arbeitet.set(true);
    try {
      await this.api.aboLoeschen(a.id);
      this.abos.set(await this.api.abos());
      this.ui.erfolg('Das Berichtsabo wurde beendet.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async standExport(s: Stand) {
    this.arbeitet.set(true);
    try {
      speichern(await this.api.standExport(s.id), `bericht-${s.bericht.toLowerCase()}-${s.von}-${s.bis}.csv`);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
