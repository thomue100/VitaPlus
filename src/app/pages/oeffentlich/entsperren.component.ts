import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/services/api.service';
import { fehlertext } from '../../core/services/auth.interceptor';
import { anEchtesBackend } from '../../core/laufzeit';

/** Gesperrten Zugang mit dem Code aus dem Brief entsperren. */
@Component({
  selector: 'vp-entsperren',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="karte" style="max-width:560px">
      <h1>Zugang mit Brief-Code entsperren</h1>
      @if (!verfuegbar) {
        <p>In der Simulation nicht verfügbar. Entsperren Sie den Zugang über „Passwort vergessen“.</p>
        <a class="btn" routerLink="/passwort-vergessen">Passwort vergessen</a>
      } @else if (erledigt()) {
        <div class="hinweis erfolg" role="status">Ihr Zugang ist wieder freigeschaltet. Sie können sich jetzt anmelden.</div>
        <a class="btn primaer" routerLink="/anmelden">Zur Anmeldung</a>
      } @else {
        <p>Nach mehreren falschen Passworteingaben haben wir Ihren Zugang gesperrt und Ihnen einen Entsperrcode per Brief an Ihre Anschrift geschickt.</p>
        @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
        <form (ngSubmit)="senden()">
          <div class="feld mb"><label for="es-kennung" class="pflicht">E-Mail-Adresse oder Versichertennummer</label><input id="es-kennung" name="kennung" [(ngModel)]="kennung" autocomplete="username" /></div>
          <div class="feld mb"><label for="es-code" class="pflicht">Entsperrcode aus dem Brief</label><input id="es-code" name="code" [(ngModel)]="code" placeholder="XXXX-XXXX" autocomplete="off" maxlength="9" /></div>
          <div class="aktionen"><button class="btn primaer" type="submit" [disabled]="!kennung || !code">Zugang entsperren</button><a class="btn link" routerLink="/anmelden">Zurück</a></div>
        </form>
        <p class="klein leise">Der Code gilt 30 Tage. Kein Brief erhalten? Nutzen Sie „Passwort vergessen“ oder den Online-Ausweis.</p>
      }
    </section>`,
})
export class EntsperrenComponent {
  private api = inject(Api);
  readonly verfuegbar = anEchtesBackend('POST', '/api/auth/entsperren');
  readonly fehler = signal<string | null>(null);
  readonly erledigt = signal(false);
  kennung = '';
  code = '';

  async senden() {
    this.fehler.set(null);
    try {
      await this.api.post('/api/auth/entsperren', { kennung: this.kennung.trim(), code: this.code });
      this.erledigt.set(true);
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }
}
