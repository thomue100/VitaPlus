import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Modell, Regelwerk, VerguetungApi } from './verguetung-api.service';
import { VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

/**
 * Regelwerk der Vergütung: gesetzliche Höchstbeträge, gültiges Vergütungsmodell je Partnertyp, Anträge auf neue Modelle und
 * ihre Compliance-Prüfung (Vier-Augen-Prinzip).
 */
@Component({
  selector: 'vs-regelwerk',
  imports: [FormsModule, DatumPipe, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Regelwerk der Vergütung</h1></div>
    <vs-verguetung-nav />
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
    @if (r(); as r) {
      <div class="spalten">
        <div class="stapel">
          <section class="vs-box">
            <h2>Höchstbeträge je aufgenommenes Mitglied</h2>
            <table class="tabelle vs-tabelle"><caption class="sr-only">Höchstbeträge nach Jahr</caption>
              <thead><tr><th scope="col">Jahr</th><th scope="col">Bezugsgröße (monatlich)</th><th scope="col">Gewerbliche Vermittler</th><th scope="col">Laienwerber</th></tr></thead>
              <tbody>@for (g of r.grenzen; track g.jahr) {
                <tr><td>{{ g.jahr }}</td><td>{{ g.bezugsgroesse }}</td><td [title]="g.GEWERBLICH.herleitung">{{ g.GEWERBLICH.betrag }}</td><td [title]="g.LAIE.herleitung">{{ g.LAIE.betrag }}</td></tr>
              }</tbody></table>
            <p class="leise klein">Gemeinsame Wettbewerbsgrundsätze der Aufsichtsbehörden: gewerbliche Vermittler höchstens 3 % der monatlichen Bezugsgröße (Rz. 35a),
              Laienwerber höchstens 0,7 %, aufgerundet auf volle durch 5 teilbare Euro (Rz. 34, 35). Keine Zusatzzahlungen, keine Staffel-, Mengen- oder
              Bestandsprämien, keine nach Risiko gestaffelten Beträge; gewerbliche Vermittler nur mit Erlaubnis nach § 34d GewO.</p>
          </section>
          <section class="vs-box">
            <h2>Gültige Modelle je Partnertyp</h2>
            <table class="tabelle vs-tabelle"><caption class="sr-only">Gültige Vergütungsmodelle</caption>
              <thead><tr><th scope="col">Partnertyp</th><th scope="col">Klasse</th><th scope="col">Modell</th><th scope="col">Höchstbetrag</th></tr></thead>
              <tbody>@for (t of r.typen; track t.schluessel) {
                <tr><td>{{ t.name }}</td><td>{{ t.klasseText }}</td>
                  <td>@if (t.gueltig; as m) { {{ m.betragText }} je Mitgliedschaft · Haftung {{ m.haftungMonate }} Monate · {{ m.abrechnungswegText }}
                    <div class="leise klein">{{ m.id }}, gültig ab {{ m.gueltigAb | datum }}</div> }
                    @else if (t.klasse) { <span class="mangel">kein freigegebenes Modell</span> } @else { – }</td>
                  <td>{{ t.hoechstbetrag ?? '–' }}</td></tr>
              }</tbody></table>
          </section>
        </div>
        <div class="stapel">
          @if (rolle() === 'ABRECHNUNG' || rolle() === 'VERTRIEBSLEITUNG') {
            <form class="vs-box formular" (submit)="$event.preventDefault(); beantragen()" aria-label="Neues Vergütungsmodell beantragen">
              <h2>Neues Modell beantragen</h2>
              <p class="leise klein">Ein fester Betrag je vom führenden System bestätigter Mitgliedschaft. Wirksam erst nach der Freigabe durch die Compliance.</p>
              <div class="inline">
                <div class="feld"><label for="m-typ">Partnertyp</label>
                  <select id="m-typ" name="typ" [(ngModel)]="m.typ" [attr.aria-invalid]="!!felder()['typ']"><option value="">Bitte wählen</option>
                    @for (t of verguetbar(); track t.schluessel) { <option [value]="t.schluessel">{{ t.name }} (höchstens {{ t.hoechstbetrag }})</option> }</select></div>
                <div class="feld"><label for="m-ab">Gültig ab</label><input id="m-ab" name="gueltigAb" type="date" [(ngModel)]="m.gueltigAb" [attr.aria-invalid]="!!felder()['gueltigAb']" /></div>
                <div class="feld"><label for="m-betrag">Betrag (€)</label><input id="m-betrag" name="betrag" inputmode="decimal" [(ngModel)]="m.betrag" [attr.aria-invalid]="!!felder()['betrag']" /></div>
                <div class="feld"><label for="m-haftung">Haftungszeit (Monate)</label><input id="m-haftung" name="haftungMonate" inputmode="numeric" [(ngModel)]="m.haftungMonate" [attr.aria-invalid]="!!felder()['haftungMonate']" /></div>
                <div class="feld"><label for="m-weg">Abrechnung</label>
                  <select id="m-weg" name="abrechnungsweg" [(ngModel)]="m.abrechnungsweg" [attr.aria-invalid]="!!felder()['abrechnungsweg']">
                    @for (w of eintraege(r.abrechnungswege); track w[0]) { <option [value]="w[0]">{{ w[1] }}</option> }</select></div>
              </div>
              <div class="feld"><label for="m-begruendung">Begründung</label><input id="m-begruendung" name="begruendung" [(ngModel)]="m.begruendung" [attr.aria-invalid]="!!felder()['begruendung']" /></div>
              @for (f of fehlerListe(); track f) { <p class="feldfehler">{{ f }}</p> }
              <button type="submit" class="btn primaer klein">Zur Compliance-Prüfung einreichen</button>
            </form>
          }
          <section class="vs-box">
            <h2>Anträge und Versionen</h2>
            <ul class="modelle">
              @for (x of r.modelle; track x.id) {
                <li>
                  <div><strong>{{ x.typName }}</strong>: {{ x.betragText }}, Haftung {{ x.haftungMonate }} Monate, {{ x.abrechnungswegText }}, ab {{ x.gueltigAb | datum }}
                    <vs-vstatus [status]="x.status" [text]="x.statusText" /></div>
                  <div class="leise klein">{{ x.id }} · beantragt von {{ x.beantragtVon }} am {{ x.beantragtAm | datum }}: {{ x.begruendung }}
                    @if (x.freigegebenVon) { · freigegeben von {{ x.freigegebenVon }} }
                    @if (x.ablehnungsgrund) { · abgelehnt: {{ x.ablehnungsgrund }} }</div>
                  @if (x.status === 'BEANTRAGT') {
                    @if (rolle() === 'COMPLIANCE') {
                      @if (x.beantragtVonId === ich()) { <p class="leise klein">Eigener Antrag – die Freigabe erteilt eine andere Person.</p> }
                      @else {
                        <div class="knopfreihe">
                          <button type="button" class="btn primaer klein" (click)="entscheiden(x, 'FREIGEBEN')">Freigeben</button>
                          <button type="button" class="btn klein" (click)="ablehnen.set(x.id)">Ablehnen</button>
                        </div>
                        @if (ablehnen() === x.id) {
                          <form class="inline" (submit)="$event.preventDefault(); entscheiden(x, 'ABLEHNEN')" aria-label="Modell ablehnen">
                            <div class="feld wachsen"><label [for]="'mabl-' + x.id">Grund der Ablehnung</label><input [id]="'mabl-' + x.id" name="grund" [(ngModel)]="grund" /></div>
                            <button type="submit" class="btn klein">Ablehnen</button>
                          </form>
                        }
                      }
                    } @else if (x.beantragtVonId === ich()) {
                      <button type="button" class="btn link klein" (click)="entscheiden(x, 'ZURUECKZIEHEN')">Antrag zurückziehen</button>
                    }
                  }
                </li>
              } @empty { <li class="leise">Noch keine Modelle.</li> }
            </ul>
          </section>
        </div>
      </div>
    } @else { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .formular { display: grid; gap: .5rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; margin: 0; }
    .modelle { list-style: none; margin: 0; padding: 0; display: grid; gap: .6rem; font-size: .9rem; }
    .modelle li { border-left: 3px solid var(--vp-rand); padding-left: .55rem; display: grid; gap: .25rem; }
  `],
})
export class RegelwerkComponent implements OnInit {
  private api = inject(VerguetungApi);
  readonly r = signal<Regelwerk | null>(null);
  readonly rolle = signal('');
  readonly ich = signal('');
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly felder = signal<Record<string, string>>({});
  readonly ablehnen = signal<string | null>(null);
  readonly verguetbar = computed(() => (this.r()?.typen ?? []).filter(t => !!t.klasse));
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.felder()))]);
  m = { typ: '', gueltigAb: '', betrag: '', haftungMonate: '12', abrechnungsweg: 'RECHNUNG', begruendung: '' };
  grund = '';

  async ngOnInit() {
    try {
      const k = await this.api.kataloge();
      this.rolle.set(k.rolle);
      this.ich.set(k.ich);
      this.r.set(await this.api.regelwerk());
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async beantragen() {
    this.felder.set({});
    try {
      const x = await this.api.modellBeantragen(this.m);
      this.m = { typ: '', gueltigAb: '', betrag: '', haftungMonate: '12', abrechnungsweg: 'RECHNUNG', begruendung: '' };
      this.r.set(await this.api.regelwerk());
      this.zeigen(`Modell ${x.id} beantragt. Wirksam wird es mit der Freigabe durch die Compliance.`);
    } catch (e) {
      const f = fehlerAus(e);
      this.felder.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async entscheiden(x: Modell, aktion: 'FREIGEBEN' | 'ABLEHNEN' | 'ZURUECKZIEHEN') {
    try {
      const n = await this.api.modellEntscheiden(x.id, { aktion, grund: aktion === 'ABLEHNEN' ? this.grund : undefined });
      this.ablehnen.set(null);
      this.grund = '';
      this.r.set(await this.api.regelwerk());
      this.zeigen(`Modell ${n.id}: ${n.statusText}.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}
