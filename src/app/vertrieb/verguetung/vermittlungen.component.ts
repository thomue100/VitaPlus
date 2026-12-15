import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VerguetungApi, Verguetungskataloge, Vermittlung } from './verguetung-api.service';
import { VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

/** Vermittlungen mit Vergütungsfähigkeit: Arbeitsvorrat für Abrechnung (prüfen, freigeben) und Compliance (Klärung). */
@Component({
  selector: 'vs-vermittlungen',
  imports: [FormsModule, RouterLink, DatumPipe, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Vergütung</h1><span class="leise klein" role="status">{{ gefiltert().length }} Vermittlungen</span></div>
    <vs-verguetung-nav />
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="kennzahlen">
      <button type="button" class="kennzahl" (click)="setze('KLAERUNG')"><div class="wert">{{ anzahl('KLAERUNG') }}</div><div class="bez">Zuordnung in Klärung</div></button>
      <button type="button" class="kennzahl" (click)="setze('VERGUETUNGSFAEHIG')"><div class="wert">{{ anzahl('VERGUETUNGSFAEHIG') }}</div><div class="bez">Prüfung offen</div></button>
      <button type="button" class="kennzahl" (click)="setze('GEPRUEFT')"><div class="wert">{{ anzahl('GEPRUEFT') }}</div><div class="bez">Freigabe offen (zweite Person)</div></button>
      <button type="button" class="kennzahl" (click)="setze('FREIGEGEBEN')"><div class="wert">{{ anzahl('FREIGEGEBEN') }}</div><div class="bez">Freigegeben, nächste Abrechnung</div></button>
      <button type="button" class="kennzahl" (click)="setze('OFFEN')"><div class="wert">{{ anzahl('OFFEN') }}</div><div class="bez">Lead in Bearbeitung</div></button>
    </div>
    <form class="vs-filter" (submit)="$event.preventDefault()" aria-label="Vermittlungen filtern">
      <div class="feld"><label for="v-suche">Suche</label>
        <input id="v-suche" name="suche" type="search" [ngModel]="suche()" (ngModelChange)="suche.set($event); merken()" placeholder="Nummer, Lead, Name, Partner, Vermittler" /></div>
      <div class="feld"><label for="v-status">Status</label>
        <select id="v-status" name="status" [ngModel]="status()" (ngModelChange)="setze($event)"><option value="">Alle</option>
          @for (s of eintraege(kat()?.vermittlungsstatus); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
      <div class="feld"><label for="v-partner">Partner</label>
        <select id="v-partner" name="partner" [ngModel]="partner()" (ngModelChange)="partner.set($event); merken()"><option value="">Alle</option>
          @for (p of partnerListe(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }</select></div>
      <button type="button" class="btn link klein" (click)="zuruecksetzen()">Filter zurücksetzen</button>
    </form>
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Vermittlungen</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Interessent</th><th scope="col">Partner / Vermittler</th><th scope="col">Übermittelt</th>
          <th scope="col">Leadstatus</th><th scope="col">Vergütung</th><th scope="col" class="rechts">Betrag</th></tr></thead>
        <tbody>
          @for (v of gefiltert(); track v.id) {
            <tr class="klickbar" (click)="oeffnen(v)">
              <td class="nowrap"><a class="zeile" [routerLink]="['/vertrieb/verguetung/vermittlungen', v.id]" (click)="$event.stopPropagation()">{{ v.id }}</a></td>
              <td>{{ v.interessent }}<div class="leise klein">Lead {{ v.leadNummer ?? v.leadId }}</div></td>
              <td>{{ v.partnerName }}<div class="leise klein">{{ v.vermittlerName }} ({{ v.vermittlerId }})</div></td>
              <td class="nowrap">{{ v.uebermitteltAm | datum }}</td>
              <td>{{ v.leadStatus }}</td>
              <td><vs-vstatus [status]="v.status" [text]="v.statusText" />
                @if (v.zuordnung === 'KLAERUNG') { <div class="mangel klein">Zuordnung klären</div> }</td>
              <td class="rechts nowrap">{{ v.betrag ?? '–' }}</td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="leise">{{ laedt() ? 'Wird geladen …' : 'Keine Vermittlungen zu diesen Filtern.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    button.kennzahl { text-align: left; cursor: pointer; font: inherit; color: inherit; }
    button.kennzahl:hover { border-color: var(--vp-primaer); }
    th.rechts, td.rechts { text-align: right; }
  `],
})
export class VermittlungenComponent implements OnInit {
  private api = inject(VerguetungApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kat = signal<Verguetungskataloge | null>(null);
  readonly alle = signal<Vermittlung[]>([]);
  readonly laedt = signal(true);
  readonly fehler = signal<string | null>(null);
  readonly suche = signal('');
  readonly status = signal('');
  readonly partner = signal('');

  readonly partnerListe = computed(() => [...new Map(this.alle().map(v => [v.partnerId, v.partnerName])).entries()].sort((a, b) => a[1].localeCompare(b[1])));
  readonly gefiltert = computed(() => {
    const s = this.suche().trim().toLowerCase();
    return this.alle().filter(v => (!this.status() || v.status === this.status()) && (!this.partner() || v.partnerId === this.partner())
      && (!s || [v.id, v.leadNummer, v.interessent, v.partnerName, v.vermittlerName, v.vermittlerId].some(x => (x ?? '').toLowerCase().includes(s))));
  });

  async ngOnInit() {
    const q = this.route.snapshot.queryParams;
    this.suche.set(q['suche'] ?? '');
    this.status.set(q['status'] ?? '');
    this.partner.set(q['partner'] ?? '');
    try {
      const [k, l] = await Promise.all([this.api.kataloge(), this.api.vermittlungen()]);
      this.kat.set(k);
      this.alle.set(l);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.laedt.set(false);
    }
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }
  anzahl(s: string) { return this.alle().filter(v => v.status === s).length; }

  setze(s: string) {
    this.status.set(s);
    this.merken();
  }

  merken() {
    const q = Object.fromEntries(Object.entries({ suche: this.suche(), status: this.status(), partner: this.partner() }).filter(([, v]) => !!v));
    this.router.navigate([], { queryParams: q, replaceUrl: true });
  }

  zuruecksetzen() {
    this.suche.set('');
    this.status.set('');
    this.partner.set('');
    this.merken();
  }

  oeffnen(v: Vermittlung) { this.router.navigate(['/vertrieb/verguetung/vermittlungen', v.id]); }
}
