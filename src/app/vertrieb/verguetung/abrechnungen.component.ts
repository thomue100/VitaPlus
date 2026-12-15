import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Abrechnung, Bankfreigabe, VerguetungApi } from './verguetung-api.service';
import { speichern, VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

/** Abrechnungen je Partner und Monat, Bankverbindungen zur Freigabe und Export an die Finanzbuchhaltung. */
@Component({
  selector: 'vs-abrechnungen',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Abrechnungen</h1><span class="leise klein" role="status">{{ abrechnungen().length }} Abrechnungen</span></div>
    <vs-verguetung-nav />
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
    <p class="leise klein">Freigegebene Vergütungen, Stornos und Korrekturen eines Monats werden am Monatsende je Partner abgerechnet: Rechnung des Partners oder
      Gutschrift der Kasse, Rechnungsprüfung, Zahlungsfreigabe durch eine zweite Person, Zahlung.</p>
    @if (bank().length) {
      <section class="vs-box bank">
        <h2>Bankverbindungen zur Freigabe</h2>
        <ul class="liste">
          @for (b of bank(); track b.partnerId) {
            <li><strong>{{ b.partnerName }}</strong> – {{ b.kontoinhaber }}, {{ b.ibanMaskiert }} <span class="leise klein">geändert von {{ b.geaendertVon }} am {{ b.geaendertAm | datum: true }}</span>
              @if (rolle() === 'ABRECHNUNG') {
                @if (b.eigeneAenderung) { <span class="leise klein">(eigene Änderung – Freigabe durch eine andere Person)</span> }
                @else { <button type="button" class="btn klein" (click)="bankFreigeben(b)">Bankverbindung freigeben</button> }
              }</li>
          }
        </ul>
      </section>
    }
    @if (rolle() === 'ABRECHNUNG') {
      <form class="vs-filter" (submit)="$event.preventDefault(); exportieren()" aria-label="Export an die Finanzbuchhaltung">
        <div class="feld"><label for="ab-periode">Periode für den Export</label>
          <select id="ab-periode" name="periode" [(ngModel)]="periode">@for (p of perioden(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }
            @empty { <option value="">keine Abrechnung</option> }</select></div>
        <button type="submit" class="btn klein" [disabled]="!periode"><vp-symbol name="download" [groesse]="15" /> Export an die Finanzbuchhaltung (CSV)</button>
        <span class="leise klein">enthält Abrechnungen mit freigegebener oder ausgeführter Zahlung</span>
      </form>
    }
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Abrechnungen</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Periode</th><th scope="col">Partner</th><th scope="col">Weg</th><th scope="col">Status</th>
          <th scope="col" class="rechts">Buchungen</th><th scope="col" class="rechts">Summe</th></tr></thead>
        <tbody>
          @for (a of abrechnungen(); track a.id) {
            <tr class="klickbar" (click)="oeffnen(a)">
              <td class="nowrap"><a class="zeile" [routerLink]="['/vertrieb/verguetung/abrechnungen', a.id]" (click)="$event.stopPropagation()">{{ a.id }}</a></td>
              <td>{{ a.periodeText }}</td>
              <td>{{ a.partnerName }}</td>
              <td>{{ a.abrechnungsweg === 'GUTSCHRIFT' ? 'Gutschrift' : 'Rechnung' }}</td>
              <td><vs-vstatus [status]="a.status" [text]="a.statusText" /></td>
              <td class="rechts">{{ a.anzahl }}</td>
              <td class="rechts nowrap">{{ a.summe }}</td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="leise">{{ laedt() ? 'Wird geladen …' : 'Noch keine Abrechnung – die erste entsteht nach dem Ende des Monats, in dem eine Vergütung freigegeben wurde.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    th.rechts, td.rechts { text-align: right; }
    .bank { margin-bottom: .75rem; border-color: #ecd193; background: var(--vp-warnung-hell); }
    .liste { margin: 0; padding-left: 1.1rem; display: grid; gap: .35rem; font-size: .9rem; }
  `],
})
export class AbrechnungenComponent implements OnInit {
  private api = inject(VerguetungApi);
  private router = inject(Router);
  readonly abrechnungen = signal<Abrechnung[]>([]);
  readonly bank = signal<Bankfreigabe[]>([]);
  readonly rolle = signal('');
  readonly laedt = signal(true);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly perioden = computed(() => [...new Map(this.abrechnungen().map(a => [a.periode, a.periodeText])).entries()]);
  periode = '';

  async ngOnInit() {
    try {
      const k = await this.api.kataloge();
      this.rolle.set(k.rolle);
      await this.laden();
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    } finally {
      this.laedt.set(false);
    }
  }

  private async laden() {
    const [a, b] = await Promise.all([this.api.abrechnungen(), this.api.bankfreigaben()]);
    this.abrechnungen.set(a);
    this.bank.set(b);
    if (!this.periode && a.length) this.periode = a[0].periode;
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async bankFreigeben(b: Bankfreigabe) {
    try {
      await this.api.bankFreigeben(b.partnerId);
      await this.laden();
      this.zeigen(`Bankverbindung von ${b.partnerName} freigegeben.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async exportieren() {
    try {
      speichern(await this.api.export(this.periode), `verguetung-${this.periode}.csv`);
      this.zeigen('Export erstellt.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  oeffnen(a: Abrechnung) { this.router.navigate(['/vertrieb/verguetung/abrechnungen', a.id]); }
}
