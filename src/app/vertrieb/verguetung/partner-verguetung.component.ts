import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatumPipe } from '../../shared/pipes';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { PartnerVerguetung, VerguetungApi } from './verguetung-api.service';
import { VStatusComponent } from './verguetung-bausteine';

/** Vergütung und Abrechnungshistorie eines Partners (optional nur eines Vermittlers) für Partner- und Vermittler-Detail. */
@Component({
  selector: 'vs-partner-verguetung',
  imports: [DatumPipe, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (d(); as d) {
      <section class="vs-box">
        <h2>Vermittlungen und Vergütung</h2>
        <table class="tabelle vs-tabelle"><caption class="sr-only">Vermittlungen mit Vergütungsstatus</caption>
          <thead><tr><th scope="col">Nr.</th><th scope="col">Lead</th>@if (!vermittlerId()) { <th scope="col">Vermittler</th> }<th scope="col">Übermittelt</th>
            <th scope="col">Leadstatus</th><th scope="col">Vergütung</th><th scope="col" class="rechts">Betrag</th></tr></thead>
          <tbody>
            @for (v of vermittlungen(); track v.id) {
              <tr><td>{{ v.id }}</td><td>{{ v.leadNummer ?? v.leadId }}</td>@if (!vermittlerId()) { <td>{{ v.vermittlerName }}</td> }
                <td class="nowrap">{{ v.uebermitteltAm | datum }}</td><td>{{ v.leadStatus }}</td><td><vs-vstatus [status]="v.status" [text]="v.statusText" /></td>
                <td class="rechts nowrap">{{ v.betrag ?? '–' }}</td></tr>
            } @empty { <tr><td [attr.colspan]="vermittlerId() ? 6 : 7" class="leise">Noch keine Vermittlungen.</td></tr> }
          </tbody>
        </table>
        <p class="hilfe">Ohne Namen und Kontaktdaten der Interessenten.</p>
      </section>
      @if (!vermittlerId()) {
        <section class="vs-box mt">
          <h2>Abrechnungshistorie</h2>
          <p class="klein">Offen für die nächste Abrechnung: <strong>{{ d.offen }}</strong></p>
          <table class="tabelle vs-tabelle"><caption class="sr-only">Abrechnungen des Partners</caption>
            <thead><tr><th scope="col">Abrechnung</th><th scope="col">Periode</th><th scope="col">Status</th><th scope="col" class="rechts">Summe</th></tr></thead>
            <tbody>
              @for (a of d.abrechnungen; track a.id) {
                <tr><td>{{ a.id }}</td><td>{{ a.periodeText }}</td><td><vs-vstatus [status]="a.status" [text]="a.statusText" /></td><td class="rechts nowrap">{{ a.summe }}</td></tr>
              } @empty { <tr><td colspan="4" class="leise">Noch keine Abrechnung.</td></tr> }
            </tbody>
          </table>
          @if (d.buchungen.length) {
            <h3 class="klein">Buchungen</h3>
            <table class="tabelle vs-tabelle"><caption class="sr-only">Buchungen des Partners</caption>
              <thead><tr><th scope="col">Nr.</th><th scope="col">Art</th><th scope="col">Status</th><th scope="col" class="rechts">Betrag</th></tr></thead>
              <tbody>@for (b of d.buchungen; track b.nr) {
                <tr><td>{{ b.nr }}</td><td>{{ b.artText }}<div class="leise klein">{{ b.text }}</div></td><td><vs-vstatus [status]="b.status" [text]="b.statusText" /></td>
                  <td class="rechts nowrap">{{ b.betrag }}</td></tr>
              }</tbody></table>
          }
        </section>
      }
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, `
    th.rechts, td.rechts { text-align: right; }
    .mt { margin-top: .75rem; }
    h3 { margin: .75rem 0 .35rem; }
  `],
})
export class PartnerVerguetungComponent implements OnInit {
  private api = inject(VerguetungApi);
  readonly partnerId = input.required<string>();
  readonly vermittlerId = input<string | undefined>();
  readonly d = signal<PartnerVerguetung | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly vermittlungen = computed(() => (this.d()?.vermittlungen ?? []).filter(v => !this.vermittlerId() || v.vermittlerId === this.vermittlerId()));

  async ngOnInit() {
    try {
      this.d.set(await this.api.fuerPartner(this.partnerId()));
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}
