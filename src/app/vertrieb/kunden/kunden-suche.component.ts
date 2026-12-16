import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { ART_TEXT, KundenApi, MERKMAL_TEXT, Suchergebnis, Suchtreffer, VERSICHERUNGSSTATUS_TEXT, Wiedervorlage } from './kunden-api.service';

/** Kundensuche nach zulässigen Merkmalen und eigene Wiedervorlagen; die Suche steht in der URL. */
@Component({
  selector: 'vs-kunden-suche',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Kunden</h1>
      <span class="leise klein">Versichertenübersicht (360°)</span>
    </div>
    <div class="ks-raster">
      <section aria-labelledby="ks-such-titel">
        <h2 id="ks-such-titel" class="sr-only">Suche</h2>
        <form class="vs-filter" (submit)="$event.preventDefault(); suchen()" aria-label="Kunden suchen">
          <div class="feld breit"><label for="ks-q">Name, Versichertennummer, Kunden-ID, E-Mail oder Telefon</label>
            <input id="ks-q" name="q" type="search" [(ngModel)]="q" autocomplete="off" aria-describedby="ks-q-hilfe" [attr.aria-invalid]="feldfehler() === 'q' ? true : null" />
            <span id="ks-q-hilfe" class="leise klein">Name ab 3 Zeichen, Telefon ab 6 Ziffern. Gesucht wird nur nach diesen Merkmalen.</span></div>
          <div class="feld"><label for="ks-geb">Geburtsdatum (optional)</label>
            <input id="ks-geb" name="geburtsdatum" type="date" [(ngModel)]="geburtsdatum" [attr.aria-invalid]="feldfehler() === 'geburtsdatum' ? true : null" /></div>
          <button type="submit" class="btn klein primaer"><vp-symbol name="search" [groesse]="15" /> Suchen</button>
        </form>
        @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
        @if (ergebnis(); as e) {
          <p class="leise klein" role="status">{{ e.anzahl }} {{ e.anzahl === 1 ? 'Treffer' : 'Treffer' }} · gesucht nach {{ merkmalText[e.merkmal] }}
            @if (e.mehr) { · <strong>Es werden die ersten 25 angezeigt – bitte grenzen Sie die Suche ein (z. B. mit Geburtsdatum).</strong> }</p>
          <div class="tabelle-wrapper vs-box" style="padding:0">
            <table class="tabelle vs-tabelle">
              <caption class="sr-only">Suchtreffer</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">Geburtsdatum</th><th scope="col">Art</th><th scope="col">Versichertennr.</th>
                <th scope="col">Ort</th><th scope="col">Kunden-ID</th></tr></thead>
              <tbody>
                @for (t of e.treffer; track t.kundenId) {
                  <tr class="klickbar" (click)="oeffnen(t)">
                    <td><a class="zeile" [routerLink]="['/vertrieb/kunden', t.kundenId]" (click)="$event.stopPropagation()">{{ t.name }}</a></td>
                    <td class="nowrap">{{ t.geburtsdatum | datum }}</td>
                    <td><span class="art" [class]="'art ' + t.art">{{ artText[t.art] }}</span>
                      @if (t.art === 'INTERESSENT') { <span class="leise klein"> · {{ t.status }}</span> }
                      @else if (t.art === 'FAMILIENVERSICHERT') { <span class="leise klein"> · {{ statusText[t.status] ?? t.status }}</span> }</td>
                    <td class="nowrap">{{ t.versichertennummer ?? '–' }}</td>
                    <td>{{ t.ort || '–' }}</td>
                    <td class="nowrap leise">{{ t.kundenId }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="leise">Keine Treffer. Prüfen Sie die Schreibweise oder suchen Sie nach einem anderen Merkmal.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
      <aside class="vs-box" aria-labelledby="ks-wv-titel">
        <h2 id="ks-wv-titel"><vp-symbol name="calendar-clock" [groesse]="16" /> Meine Wiedervorlagen</h2>
        @if (wiedervorlagen().length) {
          <ul class="liste-ohne wv">
            @for (w of wiedervorlagen(); track w.hinweisId) {
              <li [class.ueberfaellig]="w.ueberfaellig">
                <a [routerLink]="['/vertrieb/kunden', w.kundenId]">{{ w.name }}</a>
                <span class="klein" [class.rot]="w.ueberfaellig">{{ w.datum | datum }}@if (w.ueberfaellig) { · überfällig }</span>
                <div class="leise klein text">{{ w.text }}</div>
              </li>
            }
          </ul>
        } @else { <p class="leise klein">{{ wvLaedt() ? 'Wird geladen …' : 'Keine offenen Wiedervorlagen.' }}</p> }
      </aside>
    </div>
  `,
  styles: [VS_STIL, `
    .ks-raster { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: .75rem; align-items: start; }
    @media (max-width: 1000px) { .ks-raster { grid-template-columns: 1fr; } }
    .vs-filter .feld.breit { flex: 1 1 340px; }
    .art { font-size: .78rem; font-weight: 600; padding: .05rem .4rem; border-radius: var(--vp-radius-klein); border: 1px solid var(--vp-rand); white-space: nowrap; }
    .art.VERSICHERT { background: var(--vp-primaer-hell); color: var(--vp-primaer-dunkel); }
    .art.FAMILIENVERSICHERT { background: var(--vp-info-hell); color: #12395e; }
    .art.INTERESSENT { background: var(--vp-warnung-hell); color: #5c3c00; }
    .wv li { padding: .4rem 0; border-bottom: 1px solid var(--vp-rand); display: flex; flex-wrap: wrap; justify-content: space-between; gap: .25rem; }
    .wv li:last-child { border-bottom: 0; }
    .wv .text { flex-basis: 100%; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .rot { color: var(--vp-fehler); font-weight: 600; }
  `],
})
export class KundenSucheComponent implements OnInit {
  private api = inject(KundenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly ergebnis = signal<Suchergebnis | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly feldfehler = signal<string | null>(null);
  readonly wiedervorlagen = signal<Wiedervorlage[]>([]);
  readonly wvLaedt = signal(true);
  readonly artText = ART_TEXT;
  readonly statusText = VERSICHERUNGSSTATUS_TEXT;
  readonly merkmalText = MERKMAL_TEXT;
  q = '';
  geburtsdatum = '';

  async ngOnInit() {
    const p = this.route.snapshot.queryParams;
    this.q = p['q'] ?? '';
    this.geburtsdatum = p['geburtsdatum'] ?? '';
    if (this.q) this.suchen();
    try {
      this.wiedervorlagen.set(await this.api.wiedervorlagen());
    } catch {
      this.wiedervorlagen.set([]);
    } finally {
      this.wvLaedt.set(false);
    }
  }

  async suchen() {
    this.fehler.set(null);
    this.feldfehler.set(null);
    const q = this.q.trim();
    if (!q) {
      this.fehler.set('Bitte geben Sie einen Suchbegriff ein.');
      this.feldfehler.set('q');
      return;
    }
    this.router.navigate([], { queryParams: { q, geburtsdatum: this.geburtsdatum || null }, replaceUrl: true });
    try {
      this.ergebnis.set(await this.api.suchen(q, this.geburtsdatum || undefined));
    } catch (e) {
      const f = fehlerAus(e);
      this.ergebnis.set(null);
      this.fehler.set(f.text);
      this.feldfehler.set(f.feld ?? null);
    }
  }

  oeffnen(t: Suchtreffer) { this.router.navigate(['/vertrieb/kunden', t.kundenId]); }
}
