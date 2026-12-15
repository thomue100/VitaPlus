import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { PARTNER_STATUS_REIHE, PartnerApi, PartnerDashboard, Partnerkataloge } from './partner-api.service';
import { PARTNER_STIL } from './partner-bausteine';

/** Partner-Dashboard: aktive Partner und Vermittler, Registrierungen, ausstehende Freigaben, Vermittlungen, Sperren und Vertragsabläufe. */
@Component({
  selector: 'vs-partner-dashboard',
  imports: [RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Partner-Dashboard</h1><span class="leise klein">Stand {{ d()?.heute | datum }}</span></div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (d(); as d) {
      <div class="kennzahlen">
        <div class="kennzahl"><div class="wert">{{ d.partnerAktiv }}</div><div class="bez">aktive oder freigegebene Partner</div></div>
        <div class="kennzahl"><div class="wert">{{ d.vermittlerAktiv }}</div><div class="bez">aktive oder freigegebene Vermittler</div></div>
        <div class="kennzahl"><div class="wert">{{ d.neueRegistrierungen }}</div><div class="bez">neue Registrierungen (30 Tage)</div></div>
        <div class="kennzahl" [class.warn]="d.ausstehendeFreigaben.length > 0"><div class="wert">{{ d.ausstehendeFreigaben.length }}</div><div class="bez">ausstehende Freigaben</div></div>
        <div class="kennzahl"><div class="wert">{{ d.vermittlungen }}</div><div class="bez">Vermittlungen gesamt ({{ d.vermittlungen30Tage }} in 30 Tagen)</div></div>
        <div class="kennzahl"><div class="wert">{{ d.bestaetigteMitgliedschaften }}</div><div class="bez">bestätigte Mitgliedschaften</div></div>
        <div class="kennzahl" [class.warn]="d.gesperrt.length > 0"><div class="wert">{{ d.gesperrt.length }}</div><div class="bez">gesperrte Partner</div></div>
        <div class="kennzahl" [class.warn]="d.abgelehnteVermittlungen30Tage > 0"><div class="wert">{{ d.abgelehnteVermittlungen30Tage }}</div><div class="bez">abgelehnte Vermittlungen (30 Tage)</div></div>
        <div class="kennzahl" [class.warn]="d.nachweisMaengel > 0"><div class="wert">{{ d.nachweisMaengel }}</div><div class="bez">Freigegebene mit fehlenden oder abgelaufenen Nachweisen</div></div>
      </div>
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Ausstehende Freigaben</h2>
            <ul class="liste">
              @for (f of d.ausstehendeFreigaben; track f.art + f.id) {
                <li><a [routerLink]="f.art === 'VERMITTLER' ? ['/vertrieb/vermittler', f.id] : ['/vertrieb/partner', f.partnerId]">{{ f.name }}</a>
                  <span class="leise klein"> · {{ arten[f.art] }} · {{ f.art === 'VERTRAG' ? 'erstellt von ' + f.erstelltVon : (f.geprueft ? 'geprüft von ' + f.geprueftVon + ', wartet auf zweite Person' : 'noch nicht geprüft') }}</span></li>
              } @empty { <li class="leise">Keine.</li> }
            </ul>
          </section>
          <section class="vs-box">
            <h2>Vertragsabläufe (90 Tage)</h2>
            <ul class="liste">
              @for (v of d.vertragsablaeufe; track v.id) {
                <li [class.mangel]="v.tage <= 30"><a [routerLink]="['/vertrieb/partner', v.id]">{{ v.name }}</a> – endet {{ v.ende | datum }} (in {{ v.tage }} Tagen){{ v.gekuendigt ? ', gekündigt' : '' }}</li>
              } @empty { <li class="leise">Keine.</li> }
            </ul>
          </section>
          <section class="vs-box">
            <h2>Gesperrte Partner</h2>
            <ul class="liste">@for (g of d.gesperrt; track g.id) { <li><a [routerLink]="['/vertrieb/partner', g.id]">{{ g.name }}</a></li> } @empty { <li class="leise">Keine.</li> }</ul>
          </section>
        </div>
        <div class="stapel">
          <section class="vs-box">
            <h2>Fällige Aufgaben und Termine (7 Tage)</h2>
            <ul class="liste">
              @for (a of d.faelligeAufgaben; track $index) {
                <li [class.mangel]="a.faellig < d.heute">{{ a.faellig | datum }} · <a [routerLink]="['/vertrieb/partner', a.partnerId]">{{ a.partnerName }}</a>: {{ a.betreff }}</li>
              } @empty { <li class="leise">Keine.</li> }
            </ul>
          </section>
          <section class="vs-box">
            <h2>Partner je Status</h2>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Partner je Status</caption>
              <thead><tr><th scope="col">Status</th><th scope="col" class="zahl">Anzahl</th><th scope="col"><span class="sr-only">Anteil</span></th></tr></thead>
              <tbody>
                @for (s of statusReihe; track s) {
                  <tr><td><a [routerLink]="['/vertrieb/partner']" [queryParams]="{ status: s }">{{ kat()?.status?.[s] ?? s }}</a></td><td class="zahl">{{ d.jeStatus[s] }}</td>
                    <td class="balkenzelle"><span class="vs-balken" [style.width.%]="anteil(d.jeStatus[s])"></span></td></tr>
                }
              </tbody>
            </table>
          </section>
          <section class="vs-box">
            <h2>Partner je Typ</h2>
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Partner je Typ</caption>
              <thead><tr><th scope="col">Typ</th><th scope="col" class="zahl">Anzahl</th></tr></thead>
              <tbody>@for (t of jeTyp(); track t[0]) { <tr><td>{{ t[0] }}</td><td class="zahl">{{ t[1] }}</td></tr> }</tbody>
            </table>
          </section>
        </div>
      </div>
    }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .3rem; font-size: .875rem; }
    .zahl { text-align: right; width: 5rem; }
    .balkenzelle { width: 45%; }
    .vs-balken { display: block; height: .55rem; background: var(--vp-primaer); border-radius: 0 4px 4px 0; min-width: 2px; }
  `],
})
export class PartnerDashboardComponent implements OnInit {
  private api = inject(PartnerApi);
  readonly d = signal<PartnerDashboard | null>(null);
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly statusReihe = PARTNER_STATUS_REIHE;
  readonly arten: Record<string, string> = { PARTNER: 'Partner', VERMITTLER: 'Vermittler', VERTRAG: 'Vertragsversion' };
  readonly jeTyp = computed(() => Object.entries(this.d()?.jeTyp ?? {}));
  private readonly max = computed(() => Math.max(1, ...Object.values(this.d()?.jeStatus ?? {})));

  async ngOnInit() {
    try {
      const [k, d] = await Promise.all([this.api.kataloge(), this.api.dashboard()]);
      this.kat.set(k);
      this.d.set(d);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  anteil(n: number) { return (100 * n) / this.max(); }
}
