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
 * Zweiter Schritt der Anmeldung: Code aus der Authenticator-App oder – falls eingeschaltet – aus der SMS. Statt dessen geht auch ein Wiederherstellungscode.
 */
@Component({
  selector: 'vp-zwei-faktor',
  imports: [ReactiveFormsModule, FeldfehlerComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="karte" style="max-width:520px">
      <h1>{{ wiederherstellung() ? 'Wiederherstellungscode eingeben' : sms ? 'Sicherheitscode eingeben' : 'Code aus der Authenticator-App' }}</h1>
      @if (wiederherstellung()) {
        <p>Geben Sie einen Ihrer Wiederherstellungscodes ein, zum Beispiel <code>ABCDE-FGH23</code>. Jeder Code gilt nur einmal.</p>
      } @else if (sms) {
        <p>Wir haben Ihnen einen 6-stelligen Code per SMS an Ihre hinterlegte Mobilnummer geschickt (gültig 10 Minuten).
          Sie können auch den Code aus Ihrer Authenticator-App eingeben.</p>
        @if (demo) { <p class="hinweis info klein">Demo: Die SMS finden Sie im Postausgang der Demo-Umgebung.</p> }
      } @else {
        <p>Öffnen Sie Ihre Authenticator-App und geben Sie den 6-stelligen Code für <strong>VitaPlus</strong> ein.</p>
      }
      @if (demoCode()) {
        <p class="hinweis info klein">Demo: Der aktuelle Code dieses Testzugangs lautet <strong>{{ demoCode() }}</strong> (wechselt alle 30 Sekunden).</p>
      }
      @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
      <form [formGroup]="form" (ngSubmit)="bestaetigen()" novalidate>
        <div class="feld">
          <label for="code" class="pflicht">{{ wiederherstellung() ? 'Wiederherstellungscode' : sms ? 'Code aus der SMS oder der App' : 'Code aus der App' }}</label>
          <input id="code" type="text" [attr.inputmode]="wiederherstellung() ? 'text' : 'numeric'" autocomplete="one-time-code"
                 maxlength="11" formControlName="code" />
          <vp-feldfehler [control]="form.controls.code" />
        </div>
        <div class="aktionen">
          <button type="submit" class="btn primaer" [disabled]="laedt()">Bestätigen</button>
          <button type="button" class="btn link" (click)="umschalten()">{{ wiederherstellung() ? (sms ? 'SMS- oder App-Code verwenden' : 'Code aus der App verwenden') : 'Wiederherstellungscode verwenden' }}</button>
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
  readonly wiederherstellung = signal(false);
  form = this.fb.nonNullable.group({ code: ['', [Validators.required, Validators.pattern(CODE)]] });

  /** Code wurde zusätzlich per SMS verschickt (Antwort der Anmeldung) */
  readonly sms = history.state?.verfahren === 'SMS';
  readonly demo = laufzeit.demo;
  /** Demo: aktueller Code des Testzugangs (Schlüssel sind öffentlich dokumentiert) */
  readonly demoCode = signal<string | null>(null);
  private readonly demoGeheimnis = laufzeit.demo ? DEMO_TOTP[history.state?.kennung ?? ''] : undefined;

  constructor() {
    if (this.demoGeheimnis) {
      const aktualisieren = async () => this.demoCode.set(await totp(this.demoGeheimnis!));
      aktualisieren();
      const d = setInterval(aktualisieren, 1000);
      inject(DestroyRef).onDestroy(() => clearInterval(d));
    }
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

  abbrechen() {
    this.sitzung.zweiFaktorAbbrechen();
    this.router.navigate(['/anmelden']);
  }
}
