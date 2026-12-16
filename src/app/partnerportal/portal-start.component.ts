import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PortalApi, PortalStart, PortalVermittlung } from './portal-api.service';
import { PORTAL_STIL } from './portal-teile';

/** Übersicht: Zustand des Zugangs, Kennzahlen, letzte Vermittlungen, Ansprechpartner. */
@Component({
  selector: 'pp-start',
  imports: [RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (s(); as s) {
      <div class="pp-kopf">
        <h1>Guten Tag, {{ s.konto.name }}</h1>
        <span class="leise">{{ s.partner.name }} ({{ s.partner.id }})@if (s.vermittler) { · Vermittler {{ s.vermittler.id }} }</span>
        <div class="rechts">
          @if (s.kannVermitteln && !s.nurLesen) { <a class="btn primaer" routerLink="/partnerportal/vermittlungen/neu"><vp-symbol name="plus" [groesse]="16" /> Interessent übermitteln</a> }
        </div>
      </div>
      @for (h of s.hinweise; track h) { <div class="hinweis warnung" role="status">{{ h }}
        @if (s.unternehmen && s.partner.status === 'REGISTRIERUNG_BEGONNEN') { <a routerLink="/partnerportal/unternehmen">Zu den Nachweisen</a> } </div> }

      <div class="kacheln">
        <a class="kachel" routerLink="/partnerportal/vermittlungen"><span class="zahl">{{ s.vermittlungenLaufend }}</span><span>laufende Vermittlungen</span>
          <span class="klein leise">von {{ s.vermittlungen }} insgesamt</span></a>
        <a class="kachel" routerLink="/partnerportal/abrechnungen"><span class="zahl">{{ s.offeneVerguetung }}</span><span>freigegeben für die nächste Abrechnung</span></a>
        <a class="kachel" routerLink="/partnerportal/nachrichten" [class.achtung]="s.offeneRueckfragen > 0"><span class="zahl">{{ s.offeneRueckfragen }}</span><span>Nachrichten der VitaPlus</span>
          <span class="klein leise">neu oder beantwortet</span></a>
        <a class="kachel" routerLink="/partnerportal/dokumente" [class.achtung]="s.offeneRichtlinien > 0"><span class="zahl">{{ s.offeneRichtlinien }}</span><span>Richtlinien zur Kenntnisnahme</span></a>
      </div>

      <div class="pp-spalten mt">
        <section class="pp-box">
          <h2>Zuletzt übermittelt</h2>
          @if (letzte().length) {
            <table class="tabelle pp-tabelle"><caption class="sr-only">Zuletzt übermittelte Interessenten</caption>
              <thead><tr><th scope="col">Interessent</th><th scope="col">Übermittelt</th><th scope="col">Stand</th><th scope="col">Vergütung</th></tr></thead>
              <tbody>
                @for (v of letzte(); track v.id) {
                  <tr><td><a class="zeile" [routerLink]="['/partnerportal/vermittlungen', v.id]">{{ v.interessent }}</a></td><td>{{ v.uebermitteltAm | datum }}</td>
                    <td>{{ v.stand }}</td><td>{{ v.verguetung }}</td></tr>
                }
              </tbody>
            </table>
            <p class="mt"><a routerLink="/partnerportal/vermittlungen">Alle Vermittlungen</a></p>
          } @else { <p class="pp-leer">Noch keine Vermittlungen.</p> }
        </section>
        <div class="pp-stapel">
          <section class="pp-box">
            <h2>Ihr Zugang</h2>
            <dl class="pp-daten">
              <dt>Partner</dt><dd>{{ s.partner.name }} · {{ s.partner.typName }}</dd>
              <dt>Status</dt><dd>{{ s.partner.statusText }}</dd>
              @if (s.vermittler) { <dt>Vermittler</dt><dd>{{ s.vermittler.name }} ({{ s.vermittler.statusText }})</dd> }
              <dt>Zugang</dt><dd>{{ s.konto.rolleText }}{{ s.nurLesen ? ' – nur lesen' : '' }}</dd>
            </dl>
          </section>
          <section class="pp-box">
            <h2>Ihre Partnerbetreuung</h2>
            @if (s.betreuung.name) {
              <p><strong>{{ s.betreuung.name }}</strong><br /><a [href]="'mailto:' + s.betreuung.email">{{ s.betreuung.email }}</a></p>
            } @else { <p class="pp-leer">Wird noch zugeordnet.</p> }
            <p><a routerLink="/partnerportal/nachrichten/neu">Nachricht schreiben</a></p>
          </section>
        </div>
      </div>
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `
    .kacheln { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem; }
    .kachel { display: flex; flex-direction: column; gap: .2rem; background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius);
      padding: 1rem; text-decoration: none; color: var(--vp-text); }
    .kachel:hover { border-color: var(--vp-primaer); }
    .kachel .zahl { font-size: 1.6rem; font-weight: 700; color: var(--vp-primaer-dunkel); }
    .kachel.achtung { border-left: 4px solid var(--vp-akzent); }
  `],
})
export class PortalStartComponent implements OnInit {
  private api = inject(PortalApi);
  readonly s = signal<PortalStart | null>(null);
  readonly letzte = signal<PortalVermittlung[]>([]);
  readonly fehler = signal<string | null>(null);

  async ngOnInit() {
    try {
      const [s, v] = await Promise.all([this.api.start(), this.api.vermittlungen()]);
      this.s.set(s);
      this.letzte.set([...v].sort((a, b) => b.uebermitteltAm.localeCompare(a.uebermitteltAm)).slice(0, 5));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}
