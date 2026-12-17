import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SymbolComponent } from '../../shared/symbol.component';
import { Leitfaden, ServicecenterApi } from './servicecenter-api.service';

/** Stand eines Leitfadens im Gespräch: abgehakte Schritte (Nummern ab 0). */
export interface Leitfadenstand { artikelId: string; version: number; erledigt: number[] }

/**
 * Gesprächsleitfaden im laufenden Telefonat (Modul 4): freigegebene Leitfäden aus dem Wissensmanagement, die zum Anliegen passen
 * oder allgemein gelten; die Schritte lassen sich abhaken. Der Stand wird beim Beenden am Kontakt gespeichert.
 */
@Component({
  selector: 'vs-gespraechsleitfaden',
  imports: [RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (leitfaeden().length) {
      <section class="leitfaden" aria-labelledby="lf-titel">
        <div class="kopf">
          <h3 id="lf-titel"><vp-symbol name="list-checks" [groesse]="15" /> Gesprächsleitfaden</h3>
          @if (leitfaeden().length > 1) {
            <label class="sr-only" for="lf-wahl">Leitfaden wählen</label>
            <select id="lf-wahl" name="leitfaden" [value]="aktiv()?.id ?? ''" (change)="waehlen($any($event.target).value)">
              @for (l of leitfaeden(); track l.id) { <option [value]="l.id">{{ l.titel }}@if (l.passend) { (zum Anliegen) }</option> }</select>
          }
        </div>
        @if (aktiv(); as l) {
          <p class="leise klein">{{ l.titel }} · <a [routerLink]="['/vertrieb/wissen', l.id]" target="_blank" rel="noopener">Artikel öffnen</a> · {{ erledigt().length }} von {{ l.schritte.length }} Schritten</p>
          <ul class="lf-schritte">
            @for (s of l.schritte; track $index) {
              <li><label><input type="checkbox" [checked]="erledigt().includes($index)" (change)="umschalten($index)" />
                <span><strong>{{ s.ueberschrift }}</strong> {{ s.text }}</span></label></li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: [`
    .leitfaden { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .5rem .75rem; margin: .5rem 0; background: var(--vp-flaeche); }
    .kopf { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
    .kopf h3 { margin: 0; font-size: .9rem; display: inline-flex; align-items: center; gap: .3rem; }
    .kopf select { padding: .2rem .4rem; font-size: .85rem; }
    .lf-schritte { margin: .25rem 0 0; padding-left: 0; list-style: none; display: grid; gap: .3rem; }
    .lf-schritte label { display: flex; gap: .45rem; align-items: flex-start; font-weight: normal; font-size: .875rem; }
    .lf-schritte input { margin-top: .2rem; }
  `],
})
export class GespraechsleitfadenComponent {
  private api = inject(ServicecenterApi);
  readonly anliegen = input<string>('');
  readonly stand = model<Leitfadenstand | null>(null);

  readonly leitfaeden = signal<Leitfaden[]>([]);
  private readonly gewaehlt = signal('');
  readonly aktiv = computed(() => this.leitfaeden().find(l => l.id === this.gewaehlt()) ?? this.leitfaeden()[0] ?? null);
  readonly erledigt = computed(() => {
    const s = this.stand(), a = this.aktiv();
    return s && a && s.artikelId === a.id ? s.erledigt : [];
  });

  constructor() {
    effect(() => {
      const anliegen = this.anliegen();
      this.api.leitfaeden(anliegen ?? '').then(l => this.leitfaeden.set(l)).catch(() => this.leitfaeden.set([]));
    });
  }

  waehlen(id: string) {
    this.gewaehlt.set(id);
    this.stand.set(null);
  }

  umschalten(i: number) {
    const a = this.aktiv();
    if (!a) return;
    const e = new Set(this.erledigt());
    if (e.has(i)) e.delete(i); else e.add(i);
    this.stand.set({ artikelId: a.id, version: a.version, erledigt: [...e].sort((x, y) => x - y) });
  }
}
