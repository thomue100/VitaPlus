import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus } from '../vertrieb-bausteine';
import { Nachweis, PartnerApi, Protokolleintrag } from './partner-api.service';
import { dokumentOeffner, PARTNER_STIL } from './partner-bausteine';

export interface Aktionswunsch { aktion: string; grund?: string; ergebnis?: string; bemerkung?: string }

const MIT_GRUND = ['SPERREN', 'ENTSPERREN', 'BEENDEN', 'INAKTIV_SETZEN'];

/** Aktionen im Lebenszyklus (Registrierung, Prüfung, Freigabe, Sperre, Beendigung) mit Grund bzw. Prüfergebnis. */
@Component({
  selector: 'vs-lebenszyklus',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (aktionen().length) {
      <div class="knopfreihe">
        @for (a of aktionen(); track a) {
          <button type="button" class="btn klein" [class.primaer]="a === 'FREIGEBEN' || a === 'ZUR_PRUEFUNG' || a === 'REGISTRIERUNG_ABSCHLIESSEN'" [class.gefahr]="a === 'SPERREN'"
            [attr.aria-expanded]="offen() === a" (click)="waehlen(a)">{{ texte()[a] ?? a }}</button>
        }
      </div>
      @if (offen(); as a) {
        <form class="inline mt" (submit)="$event.preventDefault(); senden(a)">
          @if (a === 'PRUEFEN') {
            <fieldset class="optionen"><legend class="sr-only">Ergebnis der Prüfung</legend>
              <label class="auswahl"><input type="radio" name="ergebnis" value="OK" [(ngModel)]="ergebnis" /> Ohne Mängel</label>
              <label class="auswahl"><input type="radio" name="ergebnis" value="MAENGEL" [(ngModel)]="ergebnis" /> Mit Mängeln (zurück in die Registrierung)</label></fieldset>
            <div class="feld wachsen"><label [for]="'bem-' + kennung()">Bemerkung{{ ergebnis === 'MAENGEL' ? ' (Pflicht)' : '' }}</label><input [id]="'bem-' + kennung()" name="bemerkung" [(ngModel)]="text" /></div>
          } @else {
            <div class="feld wachsen"><label [for]="'grund-' + kennung()">Grund</label><input [id]="'grund-' + kennung()" name="grund" [(ngModel)]="text" /></div>
          }
          <button type="submit" class="btn klein primaer">{{ texte()[a] }} bestätigen</button>
          <button type="button" class="btn link klein" (click)="offen.set(null)">Abbrechen</button>
        </form>
      }
    } @else { <p class="leise klein">Im aktuellen Status gibt es für Ihre Rolle keine Aktion.</p> }
  `,
  styles: [PARTNER_STIL, `.optionen { border: 0; padding: 0; margin: 0; display: flex; gap: .3rem 1rem; flex-wrap: wrap; } .auswahl { display: inline-flex; gap: .3rem; align-items: center; } .mt { margin-top: .5rem; }`],
})
export class LebenszyklusComponent {
  readonly aktionen = input.required<string[]>();
  readonly texte = input.required<Record<string, string>>();
  readonly kennung = input('lz');
  readonly ausfuehren = output<Aktionswunsch>();
  readonly offen = signal<string | null>(null);
  ergebnis = 'OK';
  text = '';

  waehlen(a: string) {
    if (a === 'PRUEFEN' || MIT_GRUND.includes(a)) {
      this.text = '';
      this.ergebnis = 'OK';
      this.offen.set(this.offen() === a ? null : a);
      return;
    }
    this.ausfuehren.emit({ aktion: a });
  }

  senden(a: string) {
    this.ausfuehren.emit(a === 'PRUEFEN' ? { aktion: a, ergebnis: this.ergebnis, bemerkung: this.text } : { aktion: a, grund: this.text });
    this.offen.set(null);
  }
}

/** Nachweise je Partnertyp: vorhanden, fehlend oder abgelaufen; Erfassen mit Datei-Upload. */
@Component({
  selector: 'vs-nachweise',
  imports: [FormsModule, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="liste">
      @for (art of pflicht(); track art) {
        <li>
          @if (nachweise()[art]; as n) {
            <vp-symbol name="circle-check" [groesse]="15" class="gut" /> {{ namen()[art] }}
            <button type="button" class="btn link klein" (click)="oeffnen(n.dateiId, n.dateiname)">{{ n.dateiname }}</button>
            @if (n.gueltigBis) { <span class="leise klein" [class.mangel]="n.gueltigBis < heute()">gültig bis {{ n.gueltigBis | datum }}</span> }
          } @else {
            <vp-symbol name="circle-alert" [groesse]="15" class="mangel" /> <span class="mangel">{{ namen()[art] }} fehlt</span>
          }
        </li>
      } @empty { <li class="leise">Für diesen Partnertyp sind keine Nachweise vorgeschrieben.</li> }
    </ul>
    @if (darfPflegen()) {
      <form class="inline" (submit)="$event.preventDefault(); erfassen()">
        <div class="feld"><label [for]="kennung() + '-art'">Nachweis</label>
          <select [id]="kennung() + '-art'" name="art" [(ngModel)]="art"><option value="">Bitte wählen</option>
            @for (a of alle(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
        <div class="feld wachsen"><label [for]="kennung() + '-datei'">Datei (PDF, JPG, PNG)</label><input [id]="kennung() + '-datei'" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = $any($event.target).files?.[0]" /></div>
        <div class="feld"><label [for]="kennung() + '-bis'">gültig bis (optional)</label><input [id]="kennung() + '-bis'" name="bis" type="date" [(ngModel)]="bis" /></div>
        <button type="submit" class="btn klein" [disabled]="sendet()">Nachweis erfassen</button>
      </form>
      @if (fehler()) { <p class="feldfehler" role="alert">{{ fehler() }}</p> }
    }
  `,
  styles: [PARTNER_STIL, `.liste { list-style: none; padding: 0; margin: 0 0 .5rem; display: grid; gap: .25rem; font-size: .875rem; } .feldfehler { color: var(--vp-fehler); font-size: .82rem; }`],
})
export class NachweiseComponent {
  private api = inject(PartnerApi);
  readonly oeffnen = dokumentOeffner();
  readonly objekt = input.required<'partner' | 'vermittler'>();
  readonly id = input.required<string>();
  readonly pflicht = input.required<string[]>();
  readonly nachweise = input.required<Record<string, Nachweis>>();
  readonly namen = input.required<Record<string, string>>();
  readonly darfPflegen = input(false);
  readonly heute = input('');
  readonly kennung = input('nw');
  readonly geaendert = output<string>();
  readonly sendet = signal(false);
  readonly fehler = signal<string | null>(null);
  art = '';
  bis = '';
  datei?: File;

  alle() { return Object.entries(this.namen()); }

  async erfassen() {
    this.fehler.set(null);
    if (!this.art) { this.fehler.set('Bitte wählen Sie die Art des Nachweises.'); return; }
    if (!this.datei) { this.fehler.set('Bitte wählen Sie eine Datei.'); return; }
    this.sendet.set(true);
    try {
      const anhang = await this.api.hochladen(this.datei);
      await this.api.nachweis(this.objekt(), this.id(), { art: this.art, dateiId: anhang.id, gueltigBis: this.bis || undefined });
      this.geaendert.emit(`Nachweis „${this.namen()[this.art]}“ erfasst.`);
      this.art = '';
      this.bis = '';
      this.datei = undefined;
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    } finally {
      this.sendet.set(false);
    }
  }
}

/** Historie aus dem Revisionsprotokoll (neueste zuerst). */
@Component({
  selector: 'vs-historie',
  imports: [DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="historie">
      @for (e of eintraege(); track e.nr) {
        <li [class]="e.aktion">
          <div class="kopfzeile">{{ e.zeitpunkt | datum: true }} · {{ e.wer }}{{ e.rolle ? ' (' + (rollen()[e.rolle] ?? e.rolle) + ')' : '' }}</div>
          <div>{{ e.text ?? e.aktion }}
            @if (e.vonStatus && e.nachStatus && e.vonStatus !== e.nachStatus) { <span class="leise"> – {{ status()[e.vonStatus] }} → {{ status()[e.nachStatus] }}</span> }</div>
          @if (e.grund) { <div class="leise klein">Grund: {{ e.grund }}</div> }
          @if (e.aenderungen?.length) { <div class="leise klein">@for (a of e.aenderungen; track a.feld) { <span>{{ a.feld }}: {{ kurz(a.vorher) }} → {{ kurz(a.nachher) }}; </span> }</div> }
        </li>
      } @empty { <li class="leise">Noch keine Einträge.</li> }
    </ol>
  `,
  styles: [PARTNER_STIL],
})
export class HistorieComponent {
  readonly eintraege = input.required<Protokolleintrag[]>();
  readonly status = input.required<Record<string, string>>();
  readonly rollen = input<Record<string, string>>({});

  kurz(w: unknown): string {
    if (w === null || w === undefined || w === '') return '–';
    if (typeof w === 'object') return Array.isArray(w) ? `${w.length} Einträge` : Object.values(w as object).filter(x => x).join(', ');
    return String(w);
  }
}
