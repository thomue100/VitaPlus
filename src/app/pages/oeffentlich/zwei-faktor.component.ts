import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { FeldfehlerComponent } from '../../shared/bausteine';
import { laufzeit } from '../../core/laufzeit';
import { DEMO_TOTP, totp } from '../../core/util/totp';
import { apiFehler } from '../../core/api-typen';

const CODE = /^\d{6}$/;
const WIEDERHERSTELLUNGSCODE = /^[A-Za-z0-9]{5}[- ]?[A-Za-z0-9]{5}$/;

/**
 * Zweiter Schritt der Anmeldung: Code aus der Authenticator-App (echtes Backend) bzw. per SMS (Simulation). Statt des
 * App-Codes geht auch ein Wiederherstellungscode.
 */
@Component({
  selector: 'vp-zwei-faktor',
  imports: [ReactiveFormsModule, FeldfehlerComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="karte" style="max-width:520px">
      @if (app) {
        <h1>{{ wiederherstellung() ? 'Wiederherstellungscode eingeben' : 'Code aus der Authenticator-App' }}</h1>
        @if (wiederherstellung()) {
          <p>Geben Sie einen Ihrer Wiederherstellungscodes ein, zum Beispiel <code>ABCDE-FGH23</code>. Jeder Code gilt nur einmal.</p>
        } @else {
          <p>Öffnen Sie Ihre Authenticator-App und geben Sie den 6-stelligen Code für <strong>VitaPlus</strong> ein.</p>
        }
      } @else {
        <h1>Sicherheitscode eingeben</h1>
        <p>Wir haben Ihnen einen 6-stelligen Code per SMS an <strong>{{ ziel }}</strong> gesendet.</p>
      }
      @if (demoCode()) {
        <p class="hinweis info klein">Demo: Der aktuelle Code dieses Testzugangs lautet <strong>{{ demoCode() }}</strong> (wechselt alle 30 Sekunden).</p>
      }
      @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
      <form [formGroup]="form" (ngSubmit)="bestaetigen()" novalidate>
        <div class="feld">
          <label for="code" class="pflicht">{{ wiederherstellung() ? 'Wiederherstellungscode' : app ? 'Code aus der App' : 'Sicherheitscode' }}</label>
          <input id="code" type="text" [attr.inputmode]="wiederherstellung() ? 'text' : 'numeric'" autocomplete="one-time-code"
                 maxlength="11" formControlName="code" />
          <vp-feldfehler [control]="form.controls.code" />
        </div>
        <div class="aktionen">
          <button type="submit" class="btn primaer" [disabled]="laedt()">Bestätigen</button>
          @if (app) {
            <button type="button" class="btn link" (click)="umschalten()">{{ wiederherstellung() ? 'Code aus der App verwenden' : 'Wiederherstellungscode verwenden' }}</button>
          } @else {
            <button type="button" class="btn link" (click)="erneut()" [disabled]="wartezeit() > 0">Code erneut senden{{ wartezeit() > 0 ? ' (' + wartezeit() + ' s)' : '' }}</button>
          }
          <button type="button" class="btn link" (click)="abbrechen()">Abbrechen</button>
        </div>
      </form>
    </section>`,
})
export class ZweiFaktorComponent {
  private fb = inject(FormBuilder);
  private sitzung = inject(SitzungService);
  private router = inject(Router);
  private ui = inject(UiService);
  readonly zielUrl = input<string>(undefined, { alias: 'ziel' });
  readonly fehler = signal<string | null>(null);
  readonly laedt = signal(false);
  readonly wartezeit = signal(30);
  readonly wiederherstellung = signal(false);
  readonly ziel: string = history.state?.ziel || 'Ihre Mobilnummer';
  /** Zweiter Faktor über die Authenticator-App (echtes Backend) statt SMS (Simulation) */
  readonly app = history.state?.verfahren === 'AUTHENTICATOR_APP';
  form = this.fb.nonNullable.group({ code: ['', [Validators.required, Validators.pattern(CODE)]] });

  /** Demo: aktueller Code des Testzugangs (Schlüssel sind öffentlich dokumentiert) */
  readonly demoCode = signal<string | null>(null);
  private readonly demoGeheimnis = laufzeit.demo && this.app ? DEMO_TOTP[history.state?.kennung ?? ''] : undefined;

  constructor() {
    if (this.demoGeheimnis) {
      const aktualisieren = async () => this.demoCode.set(await totp(this.demoGeheimnis!));
      aktualisieren();
      const d = setInterval(aktualisieren, 1000);
      inject(DestroyRef).onDestroy(() => clearInterval(d));
    }
    const t = setInterval(() => {
      this.wartezeit.update(w => Math.max(0, w - 1));
      if (this.wartezeit() === 0) clearInterval(t);
    }, 1000);
  }

  umschalten() {
    this.wiederherstellung.update(w => !w);
    this.form.controls.code.setValidators([Validators.required, Validators.pattern(this.wiederherstellung() ? WIEDERHERSTELLUNGSCODE : CODE)]);
    this.form.reset();
    this.fehler.set(null);
    document.getElementById('code')?.focus();
  }

  async bestaetigen() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.laedt.set(true);
    try {
      await this.sitzung.codeBestaetigen(this.form.getRawValue().code.trim());
      this.router.navigateByUrl(this.zielUrl() || this.sitzung.startseite());
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      if (e?.error?.code === 'SITZUNG_ABGELAUFEN') {
        this.ui.fehler(fehlertext(e));
        this.router.navigate(['/anmelden']);
        return;
      }
      this.fehler.set(fehlertext(e));
      this.form.reset();
    } finally {
      this.laedt.set(false);
    }
  }

  async erneut() {
    try {
      await this.sitzung.codeErneutSenden();
      this.ui.info('Wir haben Ihnen einen neuen Code gesendet.');
      this.wartezeit.set(30);
    } catch (e) {
      this.ui.fehler(fehlertext(e));
      this.router.navigate(['/anmelden']);
    }
  }

  abbrechen() {
    this.sitzung.zweiFaktorAbbrechen();
    this.router.navigate(['/anmelden']);
  }
}
