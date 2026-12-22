import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { SERVICECENTER_STIL } from '../servicecenter/servicecenter-api.service';
import { ROLLEN_TEXT } from '../vertrieb-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { DatenschutzApi, Zugriffsliste, Zugriffsmeldung } from './datenschutz-api.service';

/** Auffällige Zugriffe: Meldungen nach festen Regeln, Bewertung durch den Datenschutz, Schutzvermerke. */
@Component({
  selector: 'vs-ds-zugriffe',
  imports: [RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (liste(); as l) {
      <div class="kacheln">
        <div class="kachel" [class.gelb]="l.kennzahlen.offen > 0"><p class="titel">Offen</p><p class="wert" id="dz-offen">{{ l.kennzahlen.offen }}</p><p class="unter">Meldungen zu bewerten</p></div>
        <div class="kachel"><p class="titel">Verstöße {{ jahr }}</p><p class="wert">{{ l.kennzahlen.verstoesseImJahr }}</p><p class="unter">bewertet</p></div>
        <div class="kachel"><p class="titel">Berechtigt {{ jahr }}</p><p class="wert">{{ l.kennzahlen.berechtigtImJahr }}</p><p class="unter">bewertet</p></div>
        <div class="kachel"><p class="titel">Schutzvermerke</p><p class="wert">{{ l.schutzvermerke.length }}</p><p class="unter">geschützte Datensätze</p></div>
      </div>
      <p class="hinweis klein">{{ l.hinweis }}</p>

      <section class="vs-box" aria-labelledby="dz-regeln-t">
        <h2 id="dz-regeln-t">Regeln</h2>
        <dl class="regeln" id="dz-regeln">
          @for (r of l.regeln; track r.code) { <div><dt>{{ r.name }}</dt><dd class="klein">{{ r.beschreibung }}</dd></div> }
        </dl>
      </section>

      <section class="vs-box" aria-labelledby="dz-liste-t">
        <h2 id="dz-liste-t">Meldungen</h2>
        <div class="tabelle-scroll">
          <table class="vs-tabelle" id="dz-liste">
            <thead><tr><th scope="col">Nummer</th><th scope="col">Regel</th><th scope="col">Mitarbeitende</th><th scope="col">Tag</th><th scope="col">Erklärung</th>
              <th scope="col" class="zahl">Aufrufe</th><th scope="col">Status</th></tr></thead>
            <tbody>
              @for (m of l.meldungen; track m.id) {
                <tr [attr.data-meldung]="m.id" [class.gewaehlt]="m.id === id()">
                  <th scope="row"><a [routerLink]="[]" [queryParams]="{ meldung: m.id }" queryParamsHandling="merge" [attr.aria-current]="m.id === id() ? 'true' : null">{{ m.id }}</a></th>
                  <td>{{ m.regelName }}</td>
                  <td>{{ m.benutzer }}<div class="leise klein">{{ rolle(m.rolle) }}</div></td>
                  <td class="nowrap">{{ m.tag | datum }}</td>
                  <td class="klein">{{ m.erklaerung }}</td>
                  <td class="zahl">{{ m.anzahl }}</td>
                  <td><span class="marke" [class]="'marke ' + m.status">{{ m.statusName }}</span></td>
                </tr>
              } @empty { <tr><td colspan="7" class="leise">Keine Meldungen.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
    } @else if (!fehler()) { <p class="leise" role="status">Meldungen werden geladen …</p> }
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (m(); as m) {
      <section class="vs-box" id="dz-detail" aria-labelledby="dz-titel">
        <div class="kopf">
          <h2 id="dz-titel" tabindex="-1">{{ m.id }}: {{ m.regelName }}</h2>
          <span class="marke" [class]="'marke ' + m.status">{{ m.statusName }}</span>
          <a class="btn klein" [routerLink]="[]" [queryParams]="{ meldung: null }" queryParamsHandling="merge">Schließen</a>
        </div>
        <p id="dz-erklaerung"><strong>{{ m.benutzer }}</strong> ({{ rolle(m.rolle) }}), {{ m.tag | datum }}: {{ m.erklaerung }}</p>
        <p class="leise klein">Regel: {{ m.beschreibung }}</p>
        <h3>Aufrufe</h3>
        <div class="tabelle-scroll">
          <table class="vs-tabelle" id="dz-zugriffe">
            <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Person</th><th scope="col">Erkennbarer Anlass</th></tr></thead>
            <tbody>@for (z of m.zugriffe ?? []; track $index) {
              <tr><td class="nowrap">{{ z.zeitpunkt | datum: true }}</td><td>{{ z.name }} <span class="leise klein">{{ z.kundenId }}</span></td><td>{{ z.anlass ?? '–' }}</td></tr>
            }</tbody>
          </table>
        </div>

        @if (m.bewertung; as b) {
          <h3>Bewertung</h3>
          <div id="dz-bewertung" tabindex="-1">
            <p><span class="marke" [class]="'marke ' + b.ergebnis">{{ b.ergebnis === 'VERSTOSS' ? 'Verstoß' : 'Berechtigt' }}</span>
              <span class="leise klein"> am {{ b.am | datum }} von {{ b.von }}</span></p>
            <p class="klein">{{ b.begruendung }}</p>
            @if (b.hinweis) { <p class="hinweis klein" [class.warnung]="b.art33">{{ b.hinweis }}</p> }
          </div>
        }
        @if (m.rechte?.bewerten) {
          <h3>Bewerten</h3>
          @if (bFehler()) { <div class="hinweis fehler" role="alert" id="dz-fehler" tabindex="-1">{{ bFehler() }}</div> }
          <fieldset class="schritt">
            <legend>Ergebnis der Prüfung</legend>
            <label class="wahl"><input type="radio" name="dz-ergebnis" id="dz-berechtigt" [checked]="ergebnis() === 'BERECHTIGT'" (change)="ergebnis.set('BERECHTIGT')" /> Berechtigt (dienstlicher Anlass)</label>
            <label class="wahl"><input type="radio" name="dz-ergebnis" id="dz-verstoss" [checked]="ergebnis() === 'VERSTOSS'" (change)="ergebnis.set('VERSTOSS')" /> Verstoß</label>
            @if (ergebnis() === 'VERSTOSS') {
              <label class="wahl"><input type="checkbox" id="dz-art33" [checked]="art33()" (change)="art33.set(!art33())" /> Meldung an die Aufsichtsbehörde erforderlich (Art. 33 DSGVO, 72 Stunden)</label>
            }
            <label class="breit">Begründung (Pflicht) <textarea #grund id="dz-grund" rows="2" maxlength="2000"></textarea></label>
            <button type="button" class="btn klein primaer" id="dz-bewerten" [disabled]="arbeitet()" (click)="bewerten(grund.value)">Bewertung speichern</button>
          </fieldset>
        }
      </section>
    }

    @if (liste(); as l) {
      <section class="vs-box" aria-labelledby="dz-schutz-t">
        <h2 id="dz-schutz-t">Besonders geschützte Datensätze</h2>
        <p class="leise klein">Jeder Aufruf dieser Personen wird gemeldet; die Versichertenübersicht weist darauf hin.</p>
        <table class="vs-tabelle" id="dz-schutz">
          <thead><tr><th scope="col">Person</th><th scope="col">Grund</th><th scope="col">Seit</th>@if (l.rechte.bewerten) { <th scope="col"><span class="sr-only">Aktion</span></th> }</tr></thead>
          <tbody>
            @for (v of l.schutzvermerke; track v.kundenId) {
              <tr [attr.data-vermerk]="v.kundenId"><td>{{ v.name }} <span class="leise klein">{{ v.kundenId }}</span></td><td>{{ v.grundName }}</td>
                <td class="nowrap">{{ v.am | datum }} · {{ v.von }}</td>
                @if (l.rechte.bewerten) { <td><button type="button" class="btn klein" (click)="entfernen(v.kundenId)" [disabled]="arbeitet()"
                  [attr.aria-label]="'Schutzvermerk für ' + v.name + ' entfernen'">Entfernen</button></td> }</tr>
            } @empty { <tr><td colspan="4" class="leise">Keine Schutzvermerke.</td></tr> }
          </tbody>
        </table>
        @if (l.rechte.bewerten) {
          @if (vFehler()) { <div class="hinweis fehler" role="alert">{{ vFehler() }}</div> }
          <div class="vermerk">
            <label>Kunden- oder Versichertennummer <input #vk id="dz-v-kunde" autocomplete="off" /></label>
            <label>Grund <select #vg id="dz-v-grund"><option value="">Bitte wählen</option>@for (g of gruende(); track g[0]) { <option [value]="g[0]">{{ g[1] }}</option> }</select></label>
            <button type="button" class="btn klein" id="dz-v-setzen" [disabled]="arbeitet()" (click)="setzen(vk.value, vg.value)"><vp-symbol name="plus" [groesse]="15" /> Schutzvermerk setzen</button>
          </div>
        }
      </section>
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .tabelle-scroll { overflow-x: auto; }
    .kachel.gelb { border-color: #d99a00; }
    .nowrap { white-space: nowrap; }
    tr.gewaehlt { background: var(--vp-primaer-hell); }
    .regeln { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: .5rem 1rem; margin: 0; }
    .regeln dt { font-weight: 700; }
    .regeln dd { margin: .15rem 0 0; }
    .kopf { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
    .kopf h2 { margin: 0; flex: 1; }
    h3 { font-size: 1rem; margin: 1rem 0 .35rem; }
    .schritt { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .55rem .7rem; display: flex; flex-wrap: wrap; align-items: flex-end; gap: .5rem .8rem; }
    .schritt legend { font-weight: 700; padding: 0 .3rem; }
    .schritt label { display: flex; flex-direction: column; gap: .2rem; font-size: .85rem; font-weight: 600; }
    .schritt .breit { flex-basis: 100%; }
    .wahl { flex-direction: row !important; align-items: center; font-weight: 400 !important; }
    .vermerk { display: flex; flex-wrap: wrap; gap: .5rem .8rem; align-items: flex-end; margin-top: .6rem; }
    .vermerk label { display: flex; flex-direction: column; gap: .2rem; font-size: .85rem; font-weight: 600; }
    .marke.OFFEN { background: var(--vp-warnung-hell, #fef3c7); color: #78350f; }
    .marke.BERECHTIGT { background: var(--vp-erfolg-hell, #dcfce7); color: var(--vp-erfolg, #166534); }
    .marke.VERSTOSS { background: var(--vp-fehler-hell, #fde2e2); color: var(--vp-fehler, #9b1c1c); }
  `],
})
export class DatenschutzZugriffeComponent {
  private api = inject(DatenschutzApi);
  private ui = inject(UiService);

  /** Gewählte Meldung aus der Adresse (?meldung=…) */
  readonly id = input<string>('');

  readonly liste = signal<Zugriffsliste | null>(null);
  readonly m = signal<Zugriffsmeldung | null>(null);
  readonly fehler = signal('');
  readonly bFehler = signal('');
  readonly vFehler = signal('');
  readonly arbeitet = signal(false);
  readonly ergebnis = signal<'BERECHTIGT' | 'VERSTOSS'>('BERECHTIGT');
  readonly art33 = signal(false);
  readonly gruende = computed(() => Object.entries(this.liste()?.gruende ?? {}));
  readonly jahr = new Date().getFullYear();

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.laden());
    });
  }

  rolle(r: string) { return ROLLEN_TEXT[r] ?? r; }

  async laden() {
    this.fehler.set('');
    try {
      if (!this.liste()) this.liste.set(await this.api.zugriffe());
      const id = this.id();
      if (id) {
        if (this.m()?.id !== id) {
          this.bFehler.set('');
          this.ergebnis.set('BERECHTIGT');
          this.art33.set(false);
          this.m.set(await this.api.zugriffsmeldung(id));
          setTimeout(() => document.getElementById('dz-titel')?.focus());
        }
      } else {
        this.m.set(null);
      }
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  async bewerten(begruendung: string) {
    const m = this.m();
    if (!m) return;
    this.arbeitet.set(true);
    this.bFehler.set('');
    try {
      this.m.set(await this.api.bewerten(m.id, { ergebnis: this.ergebnis(), begruendung, art33: this.ergebnis() === 'VERSTOSS' && this.art33() }));
      this.liste.set(await this.api.zugriffe());
      this.ui.erfolg('Bewertung gespeichert.');
      setTimeout(() => document.getElementById('dz-bewertung')?.focus());
    } catch (e) {
      this.bFehler.set(fehlerAus(e).text);
      setTimeout(() => document.getElementById('dz-fehler')?.focus());
    } finally {
      this.arbeitet.set(false);
    }
  }

  async setzen(kundenId: string, grund: string) {
    this.arbeitet.set(true);
    this.vFehler.set('');
    try {
      this.liste.set(await this.api.vermerkSetzen({ kundenId, grund }));
      this.ui.erfolg('Schutzvermerk gesetzt.');
    } catch (e) {
      this.vFehler.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async entfernen(kundenId: string) {
    this.arbeitet.set(true);
    try {
      this.liste.set(await this.api.vermerkEntfernen(kundenId));
      this.ui.erfolg('Schutzvermerk entfernt.');
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
