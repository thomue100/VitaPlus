import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Bewertung, Bewertungen, SERVICECENTER_STIL, ServicecenterApi, Servicecenteruebersicht, Stichprobenkontakt } from './servicecenter-api.service';

/**
 * Stichproben-Coaching: Die Teamleitung bewertet einzelne Kontakte ihres Teams nach festem Kriterienkatalog; die bewertete Person
 * sieht jede Bewertung und kann Stellung nehmen. Keine Aufzeichnung, Löschung nach zwölf Monaten.
 */
@Component({
  selector: 'vs-sc-coaching',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hinweis-dv"><vp-symbol name="shield-check" [groesse]="15" /> {{ u().hinweisBewertung }}</p>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (u().rechte.bewerten) {
      <section class="vs-box" aria-labelledby="nb-titel">
        <h2 id="nb-titel">Neue Stichprobe</h2>
        @if (!kontakt()) {
          <p class="leise klein">Kontakte Ihres Teams aus den letzten {{ u().grenzen.stichprobeTage }} Tagen, noch nicht bewertet.</p>
          <div class="knoepfe">
            <button type="button" class="btn klein" (click)="zufall()" [disabled]="!offene().length"><vp-symbol name="list-checks" [groesse]="15" /> Zufällige Stichprobe</button>
          </div>
          <table class="vs-tabelle" id="stichprobe">
            <thead><tr><th scope="col">Kontakt</th><th scope="col">Eingang</th><th scope="col">Kanal</th><th scope="col">Anliegen</th><th scope="col">Bearbeitung</th><th scope="col">Lösung</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
            <tbody>
              @for (k of offene(); track k.id) {
                <tr [attr.data-id]="k.id"><th scope="row"><a [routerLink]="['/vertrieb/kontakte', k.id]">{{ k.id }}</a></th><td>{{ k.eingang | datum }}</td><td>{{ k.kanalText }}</td><td>{{ k.anliegenText }}</td>
                  <td>{{ k.mitarbeiter }}</td><td>{{ k.loesungText || '–' }}</td>
                  <td><button type="button" class="btn klein" (click)="waehlen(k)" [attr.aria-label]="'Kontakt ' + k.id + ' bewerten'">Bewerten</button></td></tr>
              } @empty { <tr><td colspan="7" class="leise">Keine offenen Kontakte für eine Stichprobe.</td></tr> }
            </tbody>
          </table>
        } @else if (kontakt(); as k) {
          <form class="formular-dicht" (submit)="$event.preventDefault(); speichern()" aria-label="Gesprächsbewertung">
            <p><strong>{{ k.id }}</strong> · {{ k.eingang | datum }} · {{ k.kanalText }} · {{ k.anliegenText }} · bearbeitet von <strong>{{ k.mitarbeiter }}</strong>
              · <a [routerLink]="['/vertrieb/kontakte', k.id]" target="_blank" rel="noopener">Kontakt öffnen</a></p>
            <table class="vs-tabelle kriterien">
              <thead><tr><th scope="col">Kriterium</th>@for (s of skala(); track s[0]) { <th scope="col" class="mitte">{{ s[0] }}<br /><span class="leise klein">{{ s[1] }}</span></th> }
                <th scope="col" class="mitte">nicht beurteilbar</th></tr></thead>
              <tbody>
                @for (c of kriterien(); track c[0]) {
                  <tr role="radiogroup" [attr.aria-label]="c[1]"><th scope="row">{{ c[1] }}</th>
                    @for (s of skala(); track s[0]) {
                      <td class="mitte"><input type="radio" [name]="'k-' + c[0]" [value]="+s[0]" [(ngModel)]="werte[c[0]]" [attr.aria-label]="c[1] + ': ' + s[0] + ' – ' + s[1]" /></td>
                    }
                    <td class="mitte"><input type="radio" [name]="'k-' + c[0]" [value]="0" [(ngModel)]="werte[c[0]]" [attr.aria-label]="c[1] + ': nicht beurteilbar'" /></td></tr>
                }
              </tbody>
            </table>
            <div class="zwei">
              <div class="feld"><label for="bw-st">Stärken</label><textarea id="bw-st" name="staerken" rows="3" maxlength="2000" [(ngModel)]="staerken"></textarea></div>
              <div class="feld"><label for="bw-en">Entwicklungsfelder</label><textarea id="bw-en" name="entwicklung" rows="3" maxlength="2000" [(ngModel)]="entwicklung"></textarea></div>
            </div>
            @if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung() }}</div> }
            <div class="knoepfe">
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Bewertung speichern</button>
              <button type="button" class="btn klein" (click)="kontakt.set(null)">Abbrechen</button>
            </div>
          </form>
        }
      </section>
    }

    @if (b(); as b) {
      <section class="vs-box" aria-labelledby="mb-titel" id="meine-bewertungen">
        <h2 id="mb-titel">Meine Bewertungen</h2>
        @for (q of b.meine; track q.id) { <ng-container *ngTemplateOutlet="karte; context: { $implicit: q }" /> }
        @empty { <p class="leise">Für Sie gibt es keine Bewertungen.</p> }
      </section>
      @if (u().rechte.bewerten) {
        <section class="vs-box" aria-labelledby="tb-titel" id="team-bewertungen">
          <h2 id="tb-titel">Bewertungen im Team</h2>
          <p class="leise klein">Nach Datum – ohne Durchschnitte oder Vergleiche zwischen Personen.</p>
          @for (q of b.team; track q.id) { <ng-container *ngTemplateOutlet="karte; context: { $implicit: q }" /> }
          @empty { <p class="leise">Noch keine Bewertungen.</p> }
        </section>
      }
    }

    <ng-template #karte let-q>
      <article class="bewertung" [attr.data-id]="q.id" [attr.aria-labelledby]="'bw-' + q.id">
        <h3 [id]="'bw-' + q.id">{{ q.id }} · Kontakt {{ q.kontaktId }} vom {{ q.kontaktEingang | datum }}@if (!q.eigene) { · {{ q.mitarbeiter }} }</h3>
        <p class="leise klein">{{ q.kanalText }} · {{ q.anliegenText }} · bewertet von {{ q.bewerter }} am {{ q.am | datum }}@if (q.prozent !== undefined) { · {{ q.prozent }} % der möglichen Punkte }
          · wird am {{ q.loeschenAm | datum }} gelöscht</p>
        @if (q.leitfaden) { <p class="klein">Leitfaden: {{ q.leitfaden }}</p> }
        <dl class="werte">
          @for (c of q.kriterienListe; track c.code) { <dt>{{ c.text }}</dt><dd>@if (c.wert) { <strong>{{ c.wert }}</strong> – } {{ c.wertText }}</dd> }
        </dl>
        @if (q.staerken) { <p><strong>Stärken:</strong> {{ q.staerken }}</p> }
        @if (q.entwicklung) { <p><strong>Entwicklungsfelder:</strong> {{ q.entwicklung }}</p> }
        @if (q.kenntnisnahme; as kn) {
          <p class="kenntnis"><vp-symbol name="check" [groesse]="14" /> Zur Kenntnis genommen am {{ kn.am | datum }}@if (kn.stellungnahme) { – Stellungnahme: „{{ kn.stellungnahme }}“ }</p>
        } @else if (q.kannStellungNehmen) {
          <form class="formular-dicht" (submit)="$event.preventDefault(); kenntnis(q)" [attr.aria-label]="'Stellungnahme zu ' + q.id">
            <div class="feld"><label [for]="'sn-' + q.id">Ihre Stellungnahme (freiwillig)</label>
              <textarea [id]="'sn-' + q.id" [name]="'sn-' + q.id" rows="2" maxlength="2000" [(ngModel)]="stellungnahme[q.id]"></textarea></div>
            <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Zur Kenntnis genommen</button>
          </form>
        } @else { <p class="leise klein">Noch nicht zur Kenntnis genommen.</p> }
      </article>
    </ng-template>
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .vs-box + .vs-box { margin-top: .75rem; }
    .mitte { text-align: center; }
    .kriterien { margin-bottom: .75rem; }
    .bewertung { border-top: 1px solid var(--vp-rand); padding: .6rem 0; }
    .bewertung:first-of-type { border-top: 0; }
    .bewertung h3 { margin: 0 0 .2rem; }
    .kenntnis { color: var(--vp-erfolg); display: flex; gap: .3rem; align-items: center; }
  `],
})
export class CoachingComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private ui = inject(UiService);
  readonly u = input.required<Servicecenteruebersicht>();

  readonly b = signal<Bewertungen | null>(null);
  readonly stich = signal<Stichprobenkontakt[]>([]);
  readonly kontakt = signal<Stichprobenkontakt | null>(null);
  readonly fehler = signal('');
  readonly meldung = signal('');
  readonly arbeitet = signal(false);
  werte: Record<string, number | undefined> = {};
  staerken = '';
  entwicklung = '';
  stellungnahme: Record<string, string> = {};

  readonly offene = computed(() => this.stich().filter(k => !k.bewertet));
  readonly kriterien = computed(() => Object.entries(this.u().kataloge.kriterien));
  readonly skala = computed(() => Object.entries(this.u().kataloge.skala).sort((a, b) => +a[0] - +b[0]));

  ngOnInit() { this.laden(); }

  async laden() {
    try {
      this.b.set(await this.api.bewertungen());
      if (this.u().rechte.bewerten) this.stich.set(await this.api.stichprobe());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  waehlen(k: Stichprobenkontakt) {
    this.werte = {};
    this.staerken = '';
    this.entwicklung = '';
    this.meldung.set('');
    this.kontakt.set(k);
  }

  zufall() {
    const l = this.offene();
    if (l.length) this.waehlen(l[Math.floor(Math.random() * l.length)]);
  }

  async speichern() {
    const k = this.kontakt();
    if (!k) return;
    const kriterien: Record<string, number | null> = {};
    for (const [c] of this.kriterien()) { const w = this.werte[c]; kriterien[c] = w ? w : null; }
    this.arbeitet.set(true);
    this.meldung.set('');
    try {
      await this.api.bewerten({ kontaktId: k.id, kriterien, staerken: this.staerken, entwicklung: this.entwicklung });
      this.ui.erfolg(`Die Bewertung zu ${k.id} ist gespeichert. ${k.mitarbeiter} sieht sie im Coaching.`);
      this.kontakt.set(null);
      await this.laden();
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async kenntnis(q: Bewertung) {
    this.arbeitet.set(true);
    try {
      await this.api.kenntnisnahme(q.id, this.stellungnahme[q.id] ?? '');
      this.ui.erfolg('Die Bewertung ist zur Kenntnis genommen.');
      await this.laden();
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
