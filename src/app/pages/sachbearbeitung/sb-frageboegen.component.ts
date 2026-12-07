import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/services/api.service';
import { fehlertext } from '../../core/services/auth.interceptor';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { ScrollbereichDirective } from '../../shared/scrollbereich.directive';

interface Eintrag {
  id: string;
  kennung: string;
  typ: string;
  titel: string;
  name: string;
  versichertennummer: string;
  onlineKonto: boolean;
  anlass: string;
  status: string;
  versendet: string;
  frist: string;
  erinnert: string | null;
  fehlversuche: number;
  weg: string | null;
  vorgangId: string | null;
  von: string | null;
  ampel: 'ROT' | 'GELB' | 'GRUEN' | null;
}

const STATUS_TEXT: Record<string, string> = {
  VERSENDET: 'versendet', GEOEFFNET: 'geöffnet', ZWISCHENGESPEICHERT: 'zwischengespeichert', ABGESENDET: 'beantwortet',
  ABGELAUFEN: 'abgelaufen', GESPERRT: 'gesperrt', WIDERRUFEN: 'widerrufen',
};

/** Sachbearbeitung: Fragebögen mit Brief-PIN anstoßen und überwachen. */
@Component({
  selector: 'vp-sb-frageboegen',
  imports: [ScrollbereichDirective, FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h1>Fragebögen mit Brief-PIN</h1>
    <p class="leise">Die Person erhält einen Brief mit Einmal-PIN und beantwortet den Fragebogen ohne Konto – oder im Online-Konto. Nach 14 Tagen ohne Antwort geht eine Erinnerung mit neuer PIN raus, nach Fristablauf die fachliche Folge.</p>

    <details class="karte" [open]="anstossenOffen">
      <summary><strong>Fragebogen anstoßen</strong></summary>
      @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
      <form (ngSubmit)="anstossen()" class="raster-2">
        <div class="feld"><label for="fb-sb-vnr" class="pflicht">Versichertennummer</label><input id="fb-sb-vnr" name="vnr" [(ngModel)]="neu.versichertennummer" maxlength="10" /></div>
        <div class="feld"><label for="fb-sb-typ" class="pflicht">Fragebogen</label>
          <select id="fb-sb-typ" name="typ" [(ngModel)]="neu.typ"><option value="">Bitte wählen</option>@for (t of typen(); track t.code) { <option [value]="t.code">{{ t.titel }}</option> }</select></div>
        <div class="feld breit"><label for="fb-sb-anlass" class="pflicht">Anlass (steht im Brief)</label><textarea id="fb-sb-anlass" name="anlass" rows="2" [(ngModel)]="neu.anlass" maxlength="300"></textarea></div>
        <div class="aktionen breit"><button class="btn primaer" type="submit">Brief mit PIN verschicken</button></div>
      </form>
    </details>

    <form class="filterleiste mt" (ngSubmit)="laden()">
      <div class="feld"><label for="fb-f-status">Status</label>
        <select id="fb-f-status" name="status" [(ngModel)]="filter.status" (ngModelChange)="laden()">
          <option value="OFFEN">offen</option><option value="">alle</option>
          @for (s of statusListe; track s) { <option [value]="s">{{ statusText(s) }}</option> }
        </select></div>
      <div class="feld"><label for="fb-f-typ">Fragebogen</label>
        <select id="fb-f-typ" name="typ" [(ngModel)]="filter.typ" (ngModelChange)="laden()"><option value="">alle</option>@for (t of typen(); track t.code) { <option [value]="t.code">{{ t.titel }}</option> }</select></div>
      <div class="feld" style="flex:1"><label for="fb-f-q">Name, Versichertennummer oder Kennung</label><input id="fb-f-q" name="q" [(ngModel)]="filter.q" /></div>
      <button class="btn" type="submit">Filtern</button>
    </form>

    <div class="tabelle-wrapper karte" style="padding:0"><table class="tabelle">
      <thead><tr><th>Frist</th><th>Kennung</th><th>Fragebogen</th><th>Person</th><th>Status</th><th>Versendet</th><th></th></tr></thead>
      <tbody>
        @for (e of eintraege(); track e.id) {
          <tr>
            <td>@if (e.ampel) { <span class="ampel" [class]="'ampel ' + e.ampel" [attr.aria-label]="ampelText(e.ampel)" role="img"></span> } {{ e.frist | datum }}</td>
            <td class="klein">{{ e.kennung }}</td>
            <td>{{ e.titel }}<br /><span class="klein leise">{{ e.anlass }}</span></td>
            <td>{{ e.name }}<br /><span class="klein leise">{{ e.versichertennummer }} · {{ e.onlineKonto ? 'mit Online-Konto' : 'ohne Online-Konto' }}</span></td>
            <td><span class="badge" [class.rot]="e.status === 'GESPERRT' || e.status === 'ABGELAUFEN'" [class.gruen]="e.status === 'ABGESENDET'">{{ statusText(e.status) }}</span>
              @if (e.erinnert) { <br /><span class="klein leise">erinnert {{ e.erinnert | datum }}</span> }
              @if (e.fehlversuche) { <br /><span class="klein leise">{{ e.fehlversuche }} Fehlversuch{{ e.fehlversuche === 1 ? '' : 'e' }}</span> }
              @if (e.weg) { <br /><span class="klein leise">über {{ e.weg === 'BRIEF' ? 'Brief-PIN' : 'Online-Konto' }}</span> }</td>
            <td>{{ e.versendet | datum }}@if (e.von) { <br /><span class="klein leise">{{ e.von }}</span> }</td>
            <td class="aktionen-zelle">
              @if (e.vorgangId) { <a class="btn klein" [routerLink]="['/sachbearbeitung/vorgang', e.vorgangId]">Vorgang</a> }
              @if (offen(e) || e.status === 'GESPERRT') { <button class="btn klein" type="button" (click)="neuerBrief(e)">Neuer Brief</button> }
              @if (offen(e)) {
                <button class="btn klein" type="button" (click)="sperren(e, 'GESPERRT')">PIN sperren</button>
                <button class="btn klein gefahr" type="button" (click)="sperren(e, 'WIDERRUFEN')">Widerrufen</button>
              }
            </td>
          </tr>
        } @empty { <tr><td colspan="7" class="leer">Keine Fragebögen gefunden.</td></tr> }
      </tbody>
    </table></div>`,
  styles: [`
    .aktionen-zelle { display: flex; gap: .4rem; flex-wrap: wrap; }
    .raster-2 .breit { grid-column: 1 / -1; }
  `],
})
export class SbFrageboegenComponent implements OnInit {
  private api = inject(Api);
  private ui = inject(UiService);
  readonly eintraege = signal<Eintrag[]>([]);
  readonly typen = signal<{ code: string; titel: string }[]>([]);
  readonly fehler = signal<string | null>(null);
  readonly statusListe = Object.keys(STATUS_TEXT);
  filter = { status: 'OFFEN', typ: '', q: '' };
  neu = { versichertennummer: '', typ: '', anlass: '' };
  anstossenOffen = false;

  statusText(s: string) {
    return STATUS_TEXT[s] ?? s;
  }

  ampelText(a: string) {
    return a === 'ROT' ? 'Frist überschritten' : a === 'GELB' ? 'Frist läuft bald ab' : 'Frist in Ordnung';
  }

  offen(e: Eintrag) {
    return ['VERSENDET', 'GEOEFFNET', 'ZWISCHENGESPEICHERT'].includes(e.status);
  }

  async ngOnInit() {
    await this.laden();
  }

  async laden() {
    const r = await this.api.get<{ eintraege: Eintrag[]; typen: { code: string; titel: string }[] }>('/api/sb/einmalformulare', this.filter);
    this.eintraege.set(r.eintraege);
    this.typen.set(r.typen);
  }

  async anstossen() {
    this.fehler.set(null);
    try {
      const r = await this.api.post<{ kennung: string; gueltigBis: string }>('/api/sb/einmalformulare', this.neu);
      this.ui.erfolg(`Der Brief mit PIN ist unterwegs (Kennung ${r.kennung}).`);
      this.neu = { versichertennummer: '', typ: '', anlass: '' };
      await this.laden();
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }

  async neuerBrief(e: Eintrag) {
    if (!(await this.ui.bestaetigen('Neuen Brief erzeugen', `Für ${e.name} wird ein neuer Brief mit neuer PIN verschickt. Die bisherige PIN gilt dann nicht mehr.`, { bestaetigen: 'Neuen Brief verschicken' }))) return;
    try {
      await this.api.post(`/api/sb/einmalformulare/${e.id}/neuer-brief`);
      this.ui.erfolg('Der neue Brief ist unterwegs.');
      await this.laden();
    } catch (err) {
      this.ui.fehler(fehlertext(err));
    }
  }

  async sperren(e: Eintrag, art: 'GESPERRT' | 'WIDERRUFEN') {
    const text = art === 'GESPERRT' ? 'Die PIN wird gesperrt (z. B. bei Missbrauchsverdacht). Mit „Neuer Brief“ lässt sich der Fragebogen später wieder öffnen.'
      : 'Der Fragebogen wird widerrufen und kann nicht mehr beantwortet werden.';
    if (!(await this.ui.bestaetigen(art === 'GESPERRT' ? 'PIN sperren' : 'Fragebogen widerrufen', text, { bestaetigen: art === 'GESPERRT' ? 'PIN sperren' : 'Widerrufen' }))) return;
    try {
      await this.api.post(`/api/sb/einmalformulare/${e.id}/sperren`, { art });
      this.ui.erfolg(art === 'GESPERRT' ? 'Die PIN ist gesperrt.' : 'Der Fragebogen ist widerrufen.');
      await this.laden();
    } catch (err) {
      this.ui.fehler(fehlertext(err));
    }
  }
}
