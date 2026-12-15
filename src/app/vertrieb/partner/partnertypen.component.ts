import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SitzungService } from '../../core/services/sitzung.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { PartnerApi, Partnerkataloge, Partnertyp } from './partner-api.service';
import { PARTNER_STIL } from './partner-bausteine';

/** Partnertypen: Nachweise je Typ, Vergütung, Vertragspflicht. Pflegen dürfen Compliance und Vertriebsleitung. */
@Component({
  selector: 'vs-partnertypen',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf"><h1>Partnertypen</h1></div>
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert">{{ m.text }}</div> }
    <p class="hilfe">Der Partnertyp bestimmt, welche Nachweise vor der Freigabe vorliegen müssen. Ein neuer Pflichtnachweis gilt sofort: Vermittler ohne ihn können keine Vermittlungen mehr übermitteln.</p>
    <div class="typen">
      @for (t of typen(); track t.schluessel) {
        <section class="vs-box">
          @if (bearbeitet() === t.schluessel) {
            <form (submit)="$event.preventDefault(); speichern()">
              <div class="feld"><label [for]="'tn-' + t.schluessel">Bezeichnung</label><input [id]="'tn-' + t.schluessel" name="name" [(ngModel)]="e.name" /></div>
              <div class="feld"><label [for]="'tb-' + t.schluessel">Beschreibung</label><input [id]="'tb-' + t.schluessel" name="beschreibung" [(ngModel)]="e.beschreibung" /></div>
              @for (liste of listen; track liste[0]) {
                <fieldset><legend>{{ liste[1] }}</legend>
                  @for (n of nachweise(); track n[0]) {
                    <label class="auswahl"><input type="checkbox" [name]="liste[0] + n[0]" [checked]="hat(liste[0], n[0])" (change)="umschalten(liste[0], n[0])" /> {{ n[1] }}</label>
                  }
                </fieldset>
              }
              <fieldset><legend>Regeln</legend>
                <label class="auswahl"><input type="checkbox" name="verguetung" [(ngModel)]="e.verguetung" /> Vergütung möglich (Bankdaten werden erfasst)</label>
                <label class="auswahl"><input type="checkbox" name="vertragPflicht" [(ngModel)]="e.vertragPflicht" /> Freigegebener Vertrag ist Pflicht</label>
                <label class="auswahl"><input type="checkbox" name="rechtsformPflicht" [(ngModel)]="e.rechtsformPflicht" /> Rechtsform ist Pflicht</label>
                <label class="auswahl"><input type="checkbox" name="aktiv" [(ngModel)]="e.aktiv" /> Für neue Partner wählbar</label>
                <div class="feld klein-feld"><label [for]="'tm-' + t.schluessel">Höchstens Vermittler (leer = unbegrenzt)</label><input [id]="'tm-' + t.schluessel" name="max" type="number" min="1" [(ngModel)]="e.maxVermittler" /></div>
              </fieldset>
              <button type="submit" class="btn klein primaer">Speichern</button>
              <button type="button" class="btn link klein" (click)="bearbeitet.set(null)">Abbrechen</button>
            </form>
          } @else {
            <h2>{{ t.name }} @if (!t.aktiv) { <span class="leise klein">(nicht mehr wählbar)</span> }</h2>
            <p class="klein leise">{{ t.beschreibung }}</p>
            <dl class="daten">
              <dt>Nachweise Partner</dt><dd>{{ namen(t.nachweisePartner) }}</dd>
              <dt>Nachweise Vermittler</dt><dd>{{ namen(t.nachweiseVermittler) }}</dd>
              <dt>Regeln</dt><dd>{{ t.verguetung ? 'Vergütung möglich' : 'ohne Vergütung' }} · {{ t.vertragPflicht ? 'Vertrag Pflicht' : 'ohne Vertrag' }}{{ t.maxVermittler ? ' · höchstens ' + t.maxVermittler + ' Vermittler' : '' }}</dd>
            </dl>
            @if (darfPflegen()) { <button type="button" class="btn link klein" (click)="bearbeiten(t)">Bearbeiten</button> }
          }
        </section>
      }
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `
    .typen { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: .75rem; }
    fieldset { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .4rem .6rem; margin: .5rem 0; display: grid; gap: .2rem; }
    legend { font-weight: 600; font-size: .85rem; }
    .auswahl { display: flex; gap: .35rem; align-items: center; font-size: .85rem; }
    .daten { grid-template-columns: 9rem 1fr; }
  `],
})
export class PartnertypenComponent implements OnInit {
  private api = inject(PartnerApi);
  private sitzung = inject(SitzungService);
  readonly kat = signal<Partnerkataloge | null>(null);
  readonly typen = signal<Partnertyp[]>([]);
  readonly bearbeitet = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly darfPflegen = computed(() => ['COMPLIANCE', 'VERTRIEBSLEITUNG'].includes(this.sitzung.benutzer()?.rolle ?? ''));
  readonly listen: ['nachweisePartner' | 'nachweiseVermittler', string][] = [['nachweisePartner', 'Pflichtnachweise des Partners'], ['nachweiseVermittler', 'Pflichtnachweise je Vermittler']];
  e: Partial<Partnertyp> = {};

  async ngOnInit() {
    try {
      this.kat.set(await this.api.kataloge());
      this.typen.set(await this.api.typen());
    } catch (err) {
      this.meldung.set({ text: fehlerAus(err).text, fehler: true });
    }
  }

  nachweise() { return Object.entries(this.kat()?.nachweise ?? {}); }
  namen(l: string[]) { return l.length ? l.map(n => this.kat()?.nachweise?.[n] ?? n).join(', ') : 'keine'; }
  hat(liste: 'nachweisePartner' | 'nachweiseVermittler', n: string) { return (this.e[liste] ?? []).includes(n); }
  umschalten(liste: 'nachweisePartner' | 'nachweiseVermittler', n: string) {
    const l = this.e[liste] ?? [];
    this.e[liste] = l.includes(n) ? l.filter(x => x !== n) : [...l, n];
  }

  bearbeiten(t: Partnertyp) {
    this.e = { ...t, nachweisePartner: [...t.nachweisePartner], nachweiseVermittler: [...t.nachweiseVermittler] };
    this.bearbeitet.set(t.schluessel);
  }

  async speichern() {
    const s = this.bearbeitet();
    if (!s) return;
    try {
      const t = await this.api.typAendern(s, { ...this.e, maxVermittler: this.e.maxVermittler || (null as unknown as undefined) });
      this.typen.update(l => l.map(x => (x.schluessel === s ? t : x)));
      this.bearbeitet.set(null);
      this.api.kataloge(true);
      this.meldung.set({ text: `Partnertyp „${t.name}“ gespeichert.`, fehler: false });
    } catch (err) {
      this.meldung.set({ text: fehlerAus(err).text, fehler: true });
    }
  }
}
