import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PortalApi, PortalDokument } from './portal-api.service';
import { oeffnen, PORTAL_STIL } from './portal-teile';

const REIHENFOLGE = ['RICHTLINIE', 'VERTRAG', 'ABRECHNUNG', 'WERBEMATERIAL', 'INFORMATION'];

/** Dokumentbibliothek: Richtlinien (mit Kenntnisnahme), Vertragsunterlagen, Abrechnungsbelege, Werbe- und Informationsmaterial. */
@Component({
  selector: 'pp-dokumente',
  imports: [DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Dokumente</h1></div>
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="dok-meldung">{{ m.text }}</div> }
    @if (offen() > 0) { <div class="hinweis warnung" role="status">Bitte lesen Sie {{ offen() === 1 ? 'die markierte Richtlinie' : 'die ' + offen() + ' markierten Richtlinien' }} und bestätigen Sie die Kenntnisnahme.</div> }
    @for (g of gruppen(); track g.kategorie) {
      <section class="pp-box">
        <h2>{{ g.text }}</h2>
        <ul class="dokumente">
          @for (d of g.dokumente; track d.id) {
            <li [class.offen]="d.bestaetigungOffen">
              <div class="was">
                <strong>{{ d.titel }}</strong>@if (d.version) { <span class="leise klein"> · Fassung {{ d.version }}</span> }
                @if (d.beschreibung) { <div class="klein">{{ d.beschreibung }}</div> }
                <div class="klein leise">Stand {{ d.stand | datum }} · {{ d.dateiname }}</div>
                @if (d.bestaetigtAm) { <div class="klein gut"><vp-symbol name="circle-check" [groesse]="14" /> Kenntnisnahme bestätigt am {{ d.bestaetigtAm | datum: true }}</div> }
              </div>
              <div class="pp-aktionen">
                <button type="button" class="btn klein" (click)="ansehen(d)"><vp-symbol name="eye" [groesse]="15" /> Ansehen</button>
                @if (d.bestaetigungOffen) { <button type="button" class="btn primaer klein" (click)="bestaetigen(d)">Gelesen und verstanden</button> }
              </div>
            </li>
          }
        </ul>
      </section>
    } @empty { @if (geladen()) { <p class="pp-leer">Keine Dokumente.</p> } @else { <p class="leise">Wird geladen …</p> } }
  `,
  styles: [PORTAL_STIL, `
    .dokumente { list-style: none; padding: 0; margin: 0; display: grid; gap: .6rem; }
    .dokumente li { display: flex; gap: 1rem; justify-content: space-between; align-items: center; flex-wrap: wrap; padding: .6rem .75rem; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); }
    .dokumente li.offen { border-left: 4px solid var(--vp-akzent); }
    .was { flex: 1 1 20rem; }
    .gut { color: var(--vp-erfolg); display: inline-flex; gap: .25rem; align-items: center; }
  `],
})
export class PortalDokumenteComponent implements OnInit {
  private api = inject(PortalApi);
  readonly liste = signal<PortalDokument[]>([]);
  readonly geladen = signal(false);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly offen = computed(() => this.liste().filter(d => d.bestaetigungOffen).length);
  readonly gruppen = computed(() => {
    const m = new Map<string, PortalDokument[]>();
    for (const d of this.liste()) m.set(d.kategorie, [...(m.get(d.kategorie) ?? []), d]);
    return [...m.entries()].sort((a, b) => REIHENFOLGE.indexOf(a[0]) - REIHENFOLGE.indexOf(b[0]))
      .map(([kategorie, dokumente]) => ({ kategorie, text: dokumente[0].kategorieText, dokumente }));
  });

  async ngOnInit() {
    try {
      this.liste.set(await this.api.dokumente());
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    } finally {
      this.geladen.set(true);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('dok-meldung')?.focus());
  }

  async ansehen(d: PortalDokument) {
    const f = await oeffnen(() => this.api.dokumentInhalt(d.id), d.titel, d.dateiname);
    if (f) this.zeigen(f, true);
  }

  async bestaetigen(d: PortalDokument) {
    try {
      this.liste.set(await this.api.kenntnisnehmen(d.id));
      this.zeigen(`Kenntnisnahme bestätigt: ${d.titel}.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}
