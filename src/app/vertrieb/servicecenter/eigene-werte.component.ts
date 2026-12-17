import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Auswertung, dauerText, Personal, prozentText, SERVICECENTER_STIL, ServicecenterApi, Servicecenteruebersicht } from './servicecenter-api.service';

/**
 * Persönliche Kennzahlen (eng begrenzt): eigene Werte, für die Teamleitung auch die einer Person aus dem eigenen Team –
 * einzeln, ohne Rangliste, erst ab der Mindestzahl an Kontakten und nur für die letzten 90 Tage.
 */
@Component({
  selector: 'vs-sc-werte',
  imports: [FormsModule, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hinweis-dv" id="dv-hinweis"><vp-symbol name="shield-check" [groesse]="15" /> {{ u().hinweisAuswertung }}</p>
    <form class="vs-filter" (submit)="$event.preventDefault(); laden()" aria-label="Zeitraum und Person wählen">
      @if (auswahl().length > 1) {
        <div class="feld"><label for="ew-person">Person</label>
          <select id="ew-person" name="person" [(ngModel)]="person">
            @for (m of auswahl(); track m.id) { <option [value]="m.id">{{ m.name }}@if (m.ich) { (Sie) }</option> }</select></div>
      }
      <div class="feld"><label for="ew-von">Von</label><input id="ew-von" name="von" type="date" [min]="fruehestens()" [(ngModel)]="von" [attr.aria-invalid]="feld() === 'von' ? true : null" /></div>
      <div class="feld"><label for="ew-bis">Bis</label><input id="ew-bis" name="bis" type="date" [(ngModel)]="bis" [attr.aria-invalid]="feld() === 'bis' ? true : null" /></div>
      <button type="submit" class="btn klein primaer" [disabled]="laedt()"><vp-symbol name="search" [groesse]="15" /> Anzeigen</button>
    </form>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (a(); as a) {
      <section class="vs-box" aria-labelledby="ew-titel" id="auswertung">
        <h2 id="ew-titel">{{ a.selbst ? 'Ihre Kennzahlen' : 'Kennzahlen von ' + a.name }} · {{ a.von | datum }} – {{ a.bis | datum }}</h2>
        @if (!a.ausreichend) {
          <p class="hinweis" role="status">Im Zeitraum gibt es {{ a.kontakte }} {{ a.kontakte === 1 ? 'Kontakt' : 'Kontakte' }}. Persönliche Werte werden erst ab {{ a.mindestKontakte }} Kontakten gezeigt, damit einzelne Gespräche nicht ins Gewicht fallen.</p>
        } @else if (a.kennzahlen; as k) {
          <div class="kacheln">
            <div class="kachel"><p class="titel">Kontakte</p><p class="wert">{{ k.kontakte }}</p><p class="unter">davon {{ k.bearbeitet }} abgeschlossen</p></div>
            <div class="kachel"><p class="titel">Gespräche</p><p class="wert">{{ k.angenommen }}</p><p class="unter">angenommene Anrufe</p></div>
            <div class="kachel"><p class="titel">Ø Gesprächsdauer</p><p class="wert">{{ dauer(k.bearbeitungszeitSek) }}</p><p class="unter">je Gespräch</p></div>
            <div class="kachel"><p class="titel">Erstlösungsquote</p><p class="wert">{{ prozent(k.erstloesungsquote) }}</p>
              <p class="unter">{{ k.kategorisiert }} kategorisiert · Teamziel {{ a.ziele?.erstloesungZiel }} %</p></div>
          </div>
          <p class="leise klein">Ohne Vergleich mit anderen. Das Teamziel gilt für das Team als Ganzes, nicht als persönliche Vorgabe.</p>
        }
      </section>
    }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL],
})
export class EigeneWerteComponent implements OnInit {
  private api = inject(ServicecenterApi);
  readonly u = input.required<Servicecenteruebersicht>();

  readonly a = signal<Auswertung | null>(null);
  readonly personal = signal<Personal | null>(null);
  readonly fehler = signal('');
  readonly feld = signal('');
  readonly laedt = signal(false);
  person = '';
  von = '';
  bis = '';

  readonly auswahl = computed(() => (this.personal()?.mitarbeitende ?? []).filter(m => m.auswertbar));
  readonly fruehestens = computed(() => this.a()?.fruehestens ?? '');
  readonly dauer = dauerText;
  readonly prozent = prozentText;

  async ngOnInit() {
    this.person = this.u().ich?.id ?? '';
    if (this.u().rechte.aufgabenverteilung) {
      try { this.personal.set(await this.api.personal()); } catch { /* ohne Auswahl nur eigene Werte */ }
    }
    await this.laden();
  }

  async laden() {
    this.laedt.set(true);
    this.feld.set('');
    try {
      const a = await this.api.auswertung(this.person === this.u().ich?.id ? '' : this.person, this.von, this.bis);
      this.a.set(a);
      this.von = a.von;
      this.bis = a.bis;
      this.fehler.set('');
    } catch (e) {
      const f = fehlerAus(e);
      this.fehler.set(f.text);
      this.feld.set(f.feld ?? '');
    } finally {
      this.laedt.set(false);
    }
  }
}
