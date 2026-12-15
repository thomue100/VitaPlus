import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Buchung, VerguetungApi } from './verguetung-api.service';
import { VerguetungNavComponent, VStatusComponent } from './verguetung-bausteine';

/** Abrechnungshistorie aller Buchungen und Korrekturbuchungen (Antrag durch die Abrechnung, Freigabe durch eine zweite Person). */
@Component({
  selector: 'vs-buchungen',
  imports: [FormsModule, RouterLink, DatumPipe, VerguetungNavComponent, VStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Buchungen</h1><span class="leise klein" role="status">{{ gefiltert().length }} Buchungen</span></div>
    <vs-verguetung-nav />
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
    @if (offen().length) {
      <section class="vs-box offen">
        <h2>Korrekturbuchungen zur Freigabe</h2>
        <ul class="liste">
          @for (b of offen(); track b.nr) {
            <li><strong>{{ b.betrag }}</strong> zu <a [routerLink]="['/vertrieb/verguetung/vermittlungen', b.vermittlungId]">{{ b.vermittlungId }}</a>: {{ b.grund }}
              <span class="leise klein">beantragt von {{ b.beantragtVon }}</span>
              @if (darfEntscheiden()) {
                @if (b.beantragtVonId === ich()) { <span class="leise klein">(eigener Antrag – Entscheidung durch eine andere Person)</span> }
                @else {
                  <span class="knopfreihe">
                    <button type="button" class="btn primaer klein" (click)="entscheiden(b, 'FREIGEBEN')">Freigeben</button>
                    <button type="button" class="btn klein" (click)="ablehnen.set(b.nr)">Ablehnen</button>
                  </span>
                  @if (ablehnen() === b.nr) {
                    <form class="inline" (submit)="$event.preventDefault(); entscheiden(b, 'ABLEHNEN')" aria-label="Korrektur ablehnen">
                      <div class="feld wachsen"><label [for]="'abl-' + b.nr">Grund der Ablehnung</label><input [id]="'abl-' + b.nr" name="grund" [(ngModel)]="grund" /></div>
                      <button type="submit" class="btn klein">Ablehnen</button>
                    </form>
                  }
                }
              }</li>
          }
        </ul>
      </section>
    }
    @if (rolle() === 'ABRECHNUNG') {
      <form class="vs-box korrektur" (submit)="$event.preventDefault(); beantragen()" aria-label="Korrekturbuchung beantragen">
        <h2>Korrekturbuchung beantragen</h2>
        <p class="leise klein">Zu einer abgerechneten oder stornierten Vermittlung. Die Summe je Vermittlung bleibt zwischen 0 € und dem Betrag der
          Berechnungsgrundlage – Zusatzzahlungen sind nicht zulässig.</p>
        <div class="inline">
          <div class="feld"><label for="k-vn">Vermittlung</label><input id="k-vn" name="vermittlungId" [(ngModel)]="k.vermittlungId" placeholder="VN-…" [attr.aria-invalid]="!!felder()['vermittlungId']" /></div>
          <div class="feld"><label for="k-betrag">Betrag (€, negativ = Rückforderung)</label><input id="k-betrag" name="betrag" inputmode="decimal" [(ngModel)]="k.betrag" [attr.aria-invalid]="!!felder()['betrag']" /></div>
          <div class="feld wachsen"><label for="k-grund">Begründung</label><input id="k-grund" name="grund" [(ngModel)]="k.grund" [attr.aria-invalid]="!!felder()['grund']" /></div>
          <button type="submit" class="btn primaer klein">Beantragen</button>
        </div>
        @for (f of fehlerListe(); track f) { <p class="feldfehler">{{ f }}</p> }
      </form>
    }
    <form class="vs-filter" (submit)="$event.preventDefault()" aria-label="Buchungen filtern">
      <div class="feld"><label for="b-suche">Suche</label><input id="b-suche" name="suche" type="search" [ngModel]="suche()" (ngModelChange)="suche.set($event)" placeholder="Partner, Vermittlung, Abrechnung, Text" /></div>
      <div class="feld"><label for="b-art">Art</label><select id="b-art" name="art" [ngModel]="art()" (ngModelChange)="art.set($event)"><option value="">Alle</option>
        <option value="VERGUETUNG">Vergütung</option><option value="STORNO">Storno</option><option value="KORREKTUR">Korrektur</option><option value="VORTRAG">Vortrag</option></select></div>
    </form>
    <div class="tabelle-wrapper vs-box" style="padding:0">
      <table class="tabelle vs-tabelle">
        <caption class="sr-only">Buchungen</caption>
        <thead><tr><th scope="col">Nr.</th><th scope="col">Erfasst</th><th scope="col">Partner</th><th scope="col">Art</th><th scope="col">Vermittlung / Abrechnung</th>
          <th scope="col">Status</th><th scope="col" class="rechts">Betrag</th></tr></thead>
        <tbody>
          @for (b of gefiltert(); track b.nr) {
            <tr><td>{{ b.nr }}</td><td class="nowrap">{{ b.erstellt | datum }}</td><td>{{ b.partnerId }}</td>
              <td>{{ b.artText }}<div class="leise klein">{{ b.text }}</div></td>
              <td>@if (b.vermittlungId) { <a [routerLink]="['/vertrieb/verguetung/vermittlungen', b.vermittlungId]">{{ b.vermittlungId }}</a> }
                @if (b.abrechnungId) { <div><a [routerLink]="['/vertrieb/verguetung/abrechnungen', b.abrechnungId]">{{ b.abrechnungId }}</a></div> }</td>
              <td><vs-vstatus [status]="b.status" [text]="b.statusText" /></td>
              <td class="rechts nowrap">{{ b.betrag }}</td></tr>
          } @empty {
            <tr><td colspan="7" class="leise">{{ laedt() ? 'Wird geladen …' : 'Keine Buchungen.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    th.rechts, td.rechts { text-align: right; }
    .offen { margin-bottom: .75rem; border-color: #ecd193; background: var(--vp-warnung-hell); }
    .korrektur { margin-bottom: .75rem; display: grid; gap: .4rem; }
    .liste { margin: 0; padding-left: 1.1rem; display: grid; gap: .5rem; font-size: .9rem; }
    .feldfehler { color: var(--vp-fehler); font-size: .8rem; margin: 0; }
  `],
})
export class BuchungenComponent implements OnInit {
  private api = inject(VerguetungApi);
  readonly alle = signal<Buchung[]>([]);
  readonly rolle = signal('');
  readonly ich = signal('');
  readonly laedt = signal(true);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly felder = signal<Record<string, string>>({});
  readonly ablehnen = signal<number | null>(null);
  readonly suche = signal('');
  readonly art = signal('');
  readonly offen = computed(() => this.alle().filter(b => b.status === 'BEANTRAGT'));
  readonly darfEntscheiden = computed(() => this.rolle() === 'ABRECHNUNG' || this.rolle() === 'COMPLIANCE');
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.felder()))]);
  readonly gefiltert = computed(() => {
    const s = this.suche().trim().toLowerCase();
    return this.alle().filter(b => (!this.art() || b.art === this.art())
      && (!s || [b.partnerId, b.vermittlungId, b.abrechnungId, b.text].some(x => (x ?? '').toLowerCase().includes(s))));
  });
  k = { vermittlungId: '', betrag: '', grund: '' };
  grund = '';

  async ngOnInit() {
    try {
      const k = await this.api.kataloge();
      this.rolle.set(k.rolle);
      this.ich.set(k.ich);
      this.alle.set(await this.api.buchungen());
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    } finally {
      this.laedt.set(false);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
  }

  async beantragen() {
    this.felder.set({});
    try {
      const b = await this.api.korrektur(this.k);
      this.k = { vermittlungId: '', betrag: '', grund: '' };
      this.alle.set(await this.api.buchungen());
      this.zeigen(`Korrekturbuchung ${b.nr} über ${b.betrag} beantragt. Die Freigabe erteilt eine zweite Person.`);
    } catch (e) {
      const f = fehlerAus(e);
      this.felder.set(f.felder);
      this.zeigen(f.text, true);
    }
  }

  async entscheiden(b: Buchung, aktion: 'FREIGEBEN' | 'ABLEHNEN') {
    try {
      await this.api.korrekturEntscheiden(b.nr, { aktion, grund: aktion === 'ABLEHNEN' ? this.grund : undefined });
      this.ablehnen.set(null);
      this.grund = '';
      this.alle.set(await this.api.buchungen());
      this.zeigen(aktion === 'FREIGEBEN' ? `Korrekturbuchung ${b.nr} freigegeben – sie geht in die nächste Abrechnung ein.` : `Korrekturbuchung ${b.nr} abgelehnt.`);
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}
