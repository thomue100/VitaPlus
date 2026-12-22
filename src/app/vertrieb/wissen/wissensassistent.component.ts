import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { KI_STIL } from '../assistenz/ki-stil';
import { fehlerAus } from '../vertrieb-bausteine';
import { WISSEN_STIL } from './wissen-stil';
import { Assistentenantwort, Fundstelle, WissenApi } from './wissen-api.service';

interface Stueck { text: string; treffer: boolean }

/**
 * Wissensassistent (Modul 8, statt Chatbot): Frage in eigenen Worten → Fundstellen in gültigen Artikeln, als KI-Vorschlag
 * gekennzeichnet, mit hervorgehobenen passenden Wörtern und Begründung. Keine frei formulierten Antworten; die Frage wird nicht
 * gespeichert. Rückmeldung „hat geholfen“ / „nichts Passendes“ und Meldung einer Wissenslücke an die Redaktion.
 */
@Component({
  selector: 'vs-wissensassistent',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vs-box assistent" aria-labelledby="wa-titel">
      <h2 id="wa-titel"><vp-symbol name="sparkles" [groesse]="16" /> Wissensassistent</h2>
      <form (submit)="$event.preventDefault(); fragen()" aria-label="Frage an das Wissen">
        <label for="wa-frage">Ihre Frage in eigenen Worten</label>
        <div class="zeile">
          <input id="wa-frage" name="frage" [attr.maxlength]="maxFrage()" [(ngModel)]="frage" placeholder="z. B. Kann der Ehemann bei mir mitversichert werden?"
            aria-describedby="wa-hinweis" [attr.aria-invalid]="meldung() ? true : null" />
          <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="search" [groesse]="15" /> Fragen</button>
        </div>
        @if (meldung()) { <p class="feldfehler" role="alert">{{ meldung() }}</p> }
        <p id="wa-hinweis" class="leise klein">Der Assistent zeigt Fundstellen aus gültigen Artikeln und formuliert keine Antworten. Die Frage wird nicht gespeichert –
          geben Sie trotzdem keine Namen oder Versichertennummern ein.</p>
      </form>

      @if (antwort(); as a) {
        <div class="ki" id="wa-ergebnis" role="region" aria-label="Fundstellen des Wissensassistenten">
          <p class="ki-kopf"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="13" /> KI-Vorschlag</span>
            <span class="leise klein" role="status">{{ a.treffer.length === 0 ? 'Keine Fundstelle' : a.treffer.length === 1 ? '1 Fundstelle' : a.treffer.length + ' Fundstellen' }}</span></p>
          @if (a.treffer.length) {
            <ol class="fundstellen">
              @for (t of a.treffer; track t.id) {
                <li [attr.data-artikel]="t.id">
                  <div class="kopf"><span class="art">{{ t.artText }}</span>
                    <a [routerLink]="['/vertrieb/wissen', t.id]">{{ t.titel }}</a>
                    <span class="leise klein">{{ t.id }} · Fassung {{ t.version }} · deckt {{ prozent(t.wert) }} der Frage ab</span></div>
                  <p class="abschnitt"><strong>{{ t.abschnitt.ueberschrift }}:</strong>
                    @for (s of stuecke(t); track $index) { @if (s.treffer) { <mark>{{ s.text }}</mark> } @else { {{ s.text }} } }</p>
                  @if (t.fundstelle) { <p class="leise klein">Rechtsgrundlage: {{ t.fundstelle }}</p> }
                  @if (status() === 'OFFEN') {
                    <button type="button" class="btn klein" (click)="geholfen(t)" [disabled]="arbeitet()" [attr.aria-label]="'„' + t.titel + '“ hat geholfen'">
                      <vp-symbol name="check" [groesse]="14" /> Hat geholfen</button>
                  }
                </li>
              }
            </ol>
          }
          <p [class.leise]="a.treffer.length > 0" class="klein">{{ a.hinweis }}</p>
          <details class="klein">
            <summary>Warum? Begründung und Verfahren</summary>
            <ul>@for (b of a.begruendung; track $index) { <li>{{ b }}</li> }<li>Verfahren: {{ a.modell }}</li></ul>
          </details>
          @if (rueckmeldung()) { <p class="klein" id="wa-rueckmeldung" role="status">{{ rueckmeldung() }}</p> }
          @if (!lueckeOffen()) {
            <div class="knoepfe">
              @if (status() === 'OFFEN' && a.treffer.length) { <button type="button" class="btn klein" (click)="nichtsPassendes()" [disabled]="arbeitet()">Nichts Passendes</button> }
              @if (!gemeldet()) { <button type="button" class="btn klein" (click)="lueckeOffen.set(true)">Lücke melden …</button> }
            </div>
          } @else {
            <form class="luecke" (submit)="$event.preventDefault(); lueckeMelden()" aria-label="Wissenslücke melden">
              <label for="wa-luecke">Welches Wissen fehlt? (nur das Thema, ohne Namen und Versichertendaten)</label>
              <textarea id="wa-luecke" name="luecke" rows="3" maxlength="1000" [(ngModel)]="luecke" [attr.aria-invalid]="lueckeFehler() ? true : null"></textarea>
              @if (lueckeFehler()) { <p class="feldfehler" role="alert">{{ lueckeFehler() }}</p> }
              <div class="knoepfe">
                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">An die Redaktion senden</button>
                <button type="button" class="btn klein" (click)="lueckeOffen.set(false)">Abbrechen</button>
              </div>
            </form>
          }
        </div>
      }
    </section>
  `,
  styles: [WISSEN_STIL, KI_STIL, `
    .assistent h2 { font-size: 1rem; margin: 0 0 .5rem; display: flex; align-items: center; gap: .35rem; }
    .zeile { display: flex; gap: .5rem; flex-wrap: wrap; margin: .2rem 0; }
    .zeile input { flex: 1 1 320px; padding: .4rem .55rem; }
    label { font-weight: 600; font-size: .9rem; }
    .ki { margin-top: .6rem; }
    .fundstellen { margin: .2rem 0 .4rem 1.1rem; padding: 0; display: grid; gap: .6rem; }
    .kopf { display: flex; gap: .45rem; align-items: baseline; flex-wrap: wrap; }
    .kopf a { font-weight: 600; }
    .abschnitt { margin: .2rem 0; font-size: .9rem; }
    .luecke textarea { width: 100%; margin-top: .2rem; }
    .feldfehler { color: var(--vp-fehler, #a61b1b); font-size: .85rem; margin: .2rem 0; }
  `],
})
export class WissensassistentComponent {
  private api = inject(WissenApi);
  private ui = inject(UiService);
  readonly maxFrage = input(300);

  frage = '';
  luecke = '';
  readonly antwort = signal<Assistentenantwort | null>(null);
  readonly status = signal<'OFFEN' | 'UEBERNOMMEN' | 'ABGELEHNT'>('OFFEN');
  readonly rueckmeldung = signal('');
  readonly arbeitet = signal(false);
  readonly meldung = signal('');
  readonly lueckeOffen = signal(false);
  readonly lueckeFehler = signal('');
  readonly gemeldet = signal(false);
  readonly prozent = (w: number) => `${Math.round(w * 100)} %`;
  private readonly cache = computed(() => new Map<string, Stueck[]>(this.antwort()?.treffer.map(t => [t.id, this.zerlegen(t)]) ?? []));

  stuecke(t: Fundstelle): Stueck[] {
    return this.cache().get(t.id) ?? [{ text: t.abschnitt.text, treffer: false }];
  }

  /** Text in Stücke mit und ohne passende Wörter zerlegen (Hervorhebung ohne HTML aus dem Artikel). */
  private zerlegen(t: Fundstelle): Stueck[] {
    const woerter = t.woerter.filter(w => w.length >= 3).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!woerter.length) return [{ text: t.abschnitt.text, treffer: false }];
    const muster = new RegExp(`(${woerter.join('|')})`, 'giu');
    // Beim Teilen an einer Gruppe stehen die Treffer an den ungeraden Stellen
    return t.abschnitt.text.split(muster).map((s, i) => ({ text: s, treffer: i % 2 === 1 })).filter(s => s.text !== '');
  }

  async fragen() {
    const f = this.frage.trim();
    if (!f) { this.meldung.set('Bitte geben Sie Ihre Frage ein.'); return; }
    this.meldung.set('');
    this.arbeitet.set(true);
    try {
      this.antwort.set(await this.api.assistent(f));
      this.status.set('OFFEN');
      this.rueckmeldung.set('');
      this.lueckeOffen.set(false);
      this.gemeldet.set(false);
      this.luecke = '';
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async geholfen(t: Fundstelle) {
    const a = this.antwort();
    if (!a) return;
    await this.rueckmelden(() => this.api.assistentRueckmeldung(a.kiId, 'GEHOLFEN', t.id), 'UEBERNOMMEN', `Danke – „${t.titel}“ hat geholfen.`);
  }

  async nichtsPassendes() {
    const a = this.antwort();
    if (!a) return;
    await this.rueckmelden(() => this.api.assistentRueckmeldung(a.kiId, 'NICHTS_PASSENDES'), 'ABGELEHNT', 'Rückmeldung: nichts Passendes gefunden.');
  }

  private async rueckmelden(aufruf: () => Promise<unknown>, status: 'UEBERNOMMEN' | 'ABGELEHNT', text: string) {
    this.arbeitet.set(true);
    try {
      await aufruf();
      this.status.set(status);
      this.rueckmeldung.set(text);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async lueckeMelden() {
    const text = this.luecke.trim();
    if (!text) { this.lueckeFehler.set('Bitte beschreiben Sie, welches Wissen fehlt.'); return; }
    this.arbeitet.set(true);
    try {
      const l = await this.api.lueckeMelden(text, this.status() === 'OFFEN' ? this.antwort()?.kiId : undefined);
      if (this.status() === 'OFFEN') this.status.set('ABGELEHNT');
      this.lueckeOffen.set(false);
      this.gemeldet.set(true);
      this.lueckeFehler.set('');
      this.rueckmeldung.set(`Die Lücke ist der Redaktion gemeldet (${l.id}).`);
      this.ui.erfolg('Die Wissenslücke ist an die Redaktion gemeldet.');
    } catch (e) {
      this.lueckeFehler.set(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
