import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { WISSEN_STIL } from './wissen-stil';
import { Artikelkurz, WissenApi } from './wissen-api.service';

/** Gültige Wissensartikel zur Vorgangsart bzw. zum Anliegen (in Vorgang und Kontakt). Ohne Treffer bleibt der Kasten weg. */
@Component({
  selector: 'vs-passendes-wissen',
  imports: [RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (artikel().length) {
      <section class="vs-box" aria-labelledby="pw-titel">
        <h2 id="pw-titel"><vp-symbol name="book-open-text" [groesse]="16" /> Passende Wissensartikel</h2>
        <ul class="pw">
          @for (a of artikel(); track a.id) {
            <li>
              <span class="art">{{ a.artText }}</span> <a [routerLink]="['/vertrieb/wissen', a.id]">{{ a.titel }}</a>
              @if (a.gueltigBis) { <span class="klein leise"> · gilt bis {{ a.gueltigBis | datum }}</span> }
              @if (a.neueFassungAb) { <span class="klein m z-GEPLANT">neue Fassung ab {{ a.neueFassungAb | datum }}</span> }
              @if (a.pruefungUeberfaellig) { <span class="klein m warn">Überprüfung überfällig</span> }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [WISSEN_STIL, `
    h2 { font-size: 1rem; margin: 0 0 .4rem; display: flex; align-items: center; gap: .35rem; }
    .pw { list-style: none; margin: 0; padding: 0; }
    .pw li { padding: .3rem 0; border-bottom: 1px solid var(--vp-rand); }
    .pw li:last-child { border-bottom: none; }
    .m { margin-left: .3rem; }
  `],
})
export class PassendesWissenComponent {
  private api = inject(WissenApi);
  readonly vorgangsart = input<string | null | undefined>(null);
  readonly anliegen = input<string | null | undefined>(null);
  readonly artikel = signal<Artikelkurz[]>([]);

  constructor() {
    effect(() => {
      const vorgangsart = this.vorgangsart() ?? '', anliegen = this.anliegen() ?? '';
      if (!vorgangsart && !anliegen) { this.artikel.set([]); return; }
      // Vorschläge sind eine Hilfe: ein Fehler beim Laden blendet den Kasten nur aus
      this.api.passend({ vorgangsart, anliegen }).then(l => this.artikel.set(l), () => this.artikel.set([]));
    });
  }
}
