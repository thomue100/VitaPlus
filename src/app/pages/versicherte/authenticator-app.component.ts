import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import qrcode from 'qrcode-generator';
import { Api } from '../../core/services/api.service';
import { fehlertext } from '../../core/services/auth.interceptor';
import { AngemeldeterBenutzer, SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';

type Schritt = 'start' | 'scannen' | 'codes';

/**
 * Anmeldung mit Authenticator-App (TOTP) einrichten, Wiederherstellungscodes erneuern, ausschalten. Der Schlüssel kommt
 * vom Backend und wird nur während der Einrichtung angezeigt.
 */
@Component({
  selector: 'vp-authenticator-app',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let b = sitzung.benutzer()!;
    <section class="karte">
      <h2>Anmeldung mit Authenticator-App</h2>
      <p>Status: <span class="badge" [class.gruen]="b.zweiFaktorAktiv">{{ b.zweiFaktorAktiv ? 'aktiv' : 'nicht aktiv' }}</span></p>
      @if (pflicht() && !b.zweiFaktorAktiv) {
        <div class="hinweis warnung" role="alert">Für Mitarbeitende ist die Anmeldung mit Authenticator-App Pflicht. Bitte richten Sie sie jetzt ein –
          vorher stehen die übrigen Funktionen nicht zur Verfügung.</div>
      }
      @switch (schritt()) {
        @case ('scannen') {
          <ol class="aa-schritte">
            <li>Installieren Sie eine Authenticator-App auf Ihrem Smartphone, z. B. Google Authenticator, Microsoft Authenticator oder FreeOTP.</li>
            <li>Scannen Sie in der App diesen QR-Code:
              <img class="qr" [src]="qrBild()" width="200" height="200" alt="QR-Code zum Einrichten der Authenticator-App" />
              <details><summary>QR-Code lässt sich nicht scannen?</summary>
                <p class="klein">Geben Sie in der App diesen Schlüssel ein (zeitbasiert, 6 Ziffern):</p>
                <p><code class="schluessel">{{ schluesselLesbar() }}</code></p></details>
            </li>
            <li>Geben Sie den Code ein, den die App für „VitaPlus“ anzeigt:
              <div class="feld mb mt"><label for="aa-code" class="pflicht">Code aus der App</label>
                <input id="aa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [(ngModel)]="code" [ngModelOptions]="{ standalone: true }" /></div>
            </li>
          </ol>
          <div class="aktionen">
            <button class="btn primaer" type="button" (click)="bestaetigen()" [disabled]="laedt() || code.length !== 6">Bestätigen</button>
            <button class="btn link" type="button" (click)="abbrechen()">Abbrechen</button>
          </div>
        }
        @case ('codes') {
          <div class="hinweis erfolg" role="status">Ihre Wiederherstellungscodes – nur jetzt sichtbar.</div>
          <p>Mit jedem dieser Codes können Sie sich einmal anmelden, falls Sie Ihr Smartphone nicht zur Hand haben. Bewahren Sie sie
            sicher auf, getrennt vom Smartphone – zum Beispiel ausgedruckt oder im Passwort-Manager.</p>
          <ul class="codes">@for (c of codes(); track c) { <li><code>{{ c }}</code></li> }</ul>
          <div class="aktionen">
            <button class="btn" type="button" (click)="herunterladen()">Als Textdatei speichern</button>
            <button class="btn primaer" type="button" (click)="schritt.set('start')">Ich habe die Codes gesichert</button>
          </div>
        }
        @default {
          <p class="klein">Bei jeder Anmeldung geben Sie nach dem Passwort einen 6-stelligen Code aus einer Authenticator-App auf Ihrem
            Smartphone ein. So bleibt Ihr Zugang geschützt, auch wenn jemand Ihr Passwort kennt.</p>
          @if (b.zweiFaktorAktiv) {
            <p class="klein">Noch {{ b.wiederherstellungscodesUebrig ?? '–' }} von 10 Wiederherstellungscodes übrig.</p>
          }
          <div class="feld mb"><label for="aa-pw">Passwort zur Bestätigung</label>
            <input id="aa-pw" type="password" autocomplete="current-password" [(ngModel)]="passwort" [ngModelOptions]="{ standalone: true }" /></div>
          <div class="aktionen">
            @if (b.zweiFaktorAktiv) {
              <button class="btn" type="button" (click)="neueCodes()" [disabled]="laedt() || !passwort">Neue Wiederherstellungscodes</button>
              <button class="btn" type="button" (click)="einrichten()" [disabled]="laedt() || !passwort">Neues Smartphone einrichten</button>
              @if (!pflicht()) { <button class="btn gefahr" type="button" (click)="ausschalten()" [disabled]="laedt() || !passwort">Ausschalten</button> }
            } @else {
              <button class="btn primaer" type="button" (click)="einrichten()" [disabled]="laedt() || !passwort">Einrichten</button>
            }
          </div>
          @if (pflicht() && b.zweiFaktorAktiv) { <p class="klein leise mt">Für Mitarbeitende ist die Anmeldung mit Authenticator-App Pflicht.</p> }
          @if (b.zweiFaktorAktiv) {
            <h3 class="mt">Code zusätzlich per SMS</h3>
            <p class="klein">Smartphone nicht zur Hand? Auf Wunsch schicken wir Ihnen bei der Anmeldung zusätzlich einen Code per SMS
              @if (b.mobil) { an {{ b.mobil }} } @else { an Ihre Mobilnummer (bitte zuerst in den persönlichen Daten hinterlegen) }.
              Der Code aus der App gilt weiterhin. Ein Code per SMS ist etwas weniger sicher als die App.</p>
            <p>Status: <span class="badge" [class.gruen]="b.smsZweitfaktor">{{ b.smsZweitfaktor ? 'aktiv' : 'nicht aktiv' }}</span></p>
            <div class="aktionen">
              <button class="btn" type="button" (click)="sms(!b.smsZweitfaktor)" [disabled]="laedt() || !passwort || (!b.smsZweitfaktor && !b.mobil)">
                {{ b.smsZweitfaktor ? 'SMS-Code ausschalten' : 'SMS-Code einschalten' }}</button>
            </div>
          }
        }
      }
    </section>`,
  styles: [`
    .aa-schritte { padding-left: 1.25rem; margin: 0 0 1rem; display: grid; gap: .75rem; }
    .qr { display: block; margin: .5rem 0; image-rendering: pixelated; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); }
    .schluessel { font-size: 1rem; letter-spacing: .08em; word-break: break-all; }
    .codes { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem 1rem; }
    .codes code { font-size: 1rem; letter-spacing: .06em; }
  `],
})
export class AuthenticatorAppComponent {
  readonly sitzung = inject(SitzungService);
  private api = inject(Api);
  private ui = inject(UiService);
  /** Hinweis, dass die App für Mitarbeitende Pflicht ist */
  readonly pflicht = computed(() => this.sitzung.benutzer()?.rolle !== 'VERSICHERTER');
  readonly schritt = signal<Schritt>('start');
  readonly laedt = signal(false);
  readonly schluessel = signal('');
  readonly qrBild = signal('');
  readonly codes = signal<string[]>([]);
  readonly schluesselLesbar = computed(() => this.schluessel().replace(/(.{4})/g, '$1 ').trim());
  passwort = '';
  code = '';

  private async aufruf<T>(arbeit: () => Promise<T>): Promise<T | undefined> {
    this.laedt.set(true);
    try {
      return await arbeit();
    } catch (e) {
      this.ui.fehler(fehlertext(e));
      return undefined;
    } finally {
      this.laedt.set(false);
    }
  }

  async einrichten() {
    const r = await this.aufruf(() => this.api.post<{ schluessel: string; uri: string }>('/api/profil/zwei-faktor/einrichten', { passwort: this.passwort }));
    if (!r) return;
    const qr = qrcode(0, 'M');
    qr.addData(r.uri);
    qr.make();
    this.qrBild.set(qr.createDataURL(5, 4));
    this.schluessel.set(r.schluessel);
    this.passwort = this.code = '';
    this.schritt.set('scannen');
  }

  async bestaetigen() {
    const r = await this.aufruf(() => this.api.post<{ benutzer: AngemeldeterBenutzer; wiederherstellungscodes: string[] }>('/api/profil/zwei-faktor/bestaetigen', { code: this.code }));
    this.code = '';
    if (!r) return;
    this.sitzung.setzen(r.benutzer);
    this.schluessel.set('');
    this.qrBild.set('');
    this.codes.set(r.wiederherstellungscodes);
    this.schritt.set('codes');
    this.ui.erfolg('Die Anmeldung mit Authenticator-App ist eingerichtet.');
  }

  abbrechen() {
    this.schluessel.set('');
    this.qrBild.set('');
    this.schritt.set('start');
  }

  async neueCodes() {
    const r = await this.aufruf(() => this.api.post<{ benutzer: AngemeldeterBenutzer; wiederherstellungscodes: string[] }>('/api/profil/zwei-faktor/wiederherstellungscodes', { passwort: this.passwort }));
    if (!r) return;
    this.passwort = '';
    this.sitzung.setzen(r.benutzer);
    this.codes.set(r.wiederherstellungscodes);
    this.schritt.set('codes');
  }

  async ausschalten() {
    if (!(await this.ui.bestaetigen('Authenticator-App ausschalten', 'Ihr Zugang ist danach nur noch durch Ihr Passwort geschützt.', { bestaetigen: 'Ausschalten', gefaehrlich: true }))) return;
    const r = await this.aufruf(() => this.api.put<AngemeldeterBenutzer>('/api/profil/zwei-faktor', { aktiv: false, passwort: this.passwort }));
    if (!r) return;
    this.passwort = '';
    this.sitzung.setzen(r);
    this.ui.erfolg('Die Anmeldung mit Authenticator-App ist ausgeschaltet.');
  }

  async sms(aktiv: boolean) {
    const r = await this.aufruf(() => this.api.put<AngemeldeterBenutzer>('/api/profil/zwei-faktor/sms', { aktiv, passwort: this.passwort }));
    if (!r) return;
    this.passwort = '';
    this.sitzung.setzen(r);
    this.ui.erfolg(aktiv ? 'Bei der Anmeldung schicken wir Ihnen zusätzlich einen Code per SMS.' : 'Der Code per SMS ist ausgeschaltet.');
  }

  herunterladen() {
    const text = `VitaPlus – Wiederherstellungscodes für ${this.sitzung.benutzer()?.email}\nJeder Code gilt einmal.\n\n${this.codes().join('\n')}\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = 'vitaplus-wiederherstellungscodes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
