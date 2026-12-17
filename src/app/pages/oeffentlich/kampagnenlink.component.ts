import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { fehlertext } from '../../core/services/auth.interceptor';
import { Kampagnenlink, KampagnenlinkApi } from '../../vertrieb/marketing/marketing-api.service';

type Modus = 'KLICK' | 'ABMELDEN' | 'BEFRAGUNG';

/**
 * Kampagnenlink aus E-Mail, Brief oder App-Mitteilung (ohne Anmeldung, über ein zufälliges Token): Klick zählen und zum Ziel
 * weiterleiten, Abmeldung (Widerruf bzw. Widerspruch) oder Feedbackbefragung. Es werden keine Angaben zur Person angezeigt.
 */
@Component({
  selector: 'vp-kampagnenlink',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="karte schmal">
      @switch (modus()) {
        @case ('KLICK') {
          <h1>Einen Moment …</h1>
          @if (fehler()) { <div class="hinweis info" role="alert" id="kl-fehler">{{ fehler() }}</div><a class="btn" routerLink="/">Zur Startseite</a> }
          @else { <p class="leise" role="status">Sie werden weitergeleitet.</p> }
        }
        @case ('ABMELDEN') {
          <h1>Abmelden</h1>
          @if (l(); as l) {
            @if (l.abgemeldet) {
              <div class="hinweis erfolg" role="status" id="kl-abgemeldet">Sie sind abgemeldet. {{ l.abmeldeText }}</div>
              <p class="klein leise">Sie können das jederzeit in der Online-Geschäftsstelle unter „Datenschutz-Center“ wieder ändern.</p>
            } @else {
              <p>Sie haben die Nachricht „{{ l.name }}“ ({{ l.kanalText }}) erhalten.</p>
              <p id="kl-wirkung">{{ l.abmeldeText }}</p>
              <div class="aktionen"><button type="button" class="btn primaer" (click)="abmelden()" [disabled]="laedt()">Jetzt abmelden</button>
                <a class="btn link" routerLink="/">Nicht abmelden</a></div>
            }
          } @else if (fehler()) { <div class="hinweis info" role="alert" id="kl-fehler">{{ fehler() }}</div> }
          @else { <p class="leise" role="status">Wird geladen …</p> }
        }
        @case ('BEFRAGUNG') {
          <h1>Ihre Meinung ist gefragt</h1>
          @if (l(); as l) {
            @if (l.beantwortet) {
              <div class="hinweis erfolg" role="status" id="kl-danke">Vielen Dank für Ihre Antwort!</div>
            } @else {
              <p class="frage" id="kl-frage">{{ l.frage }}</p>
              <p class="klein">Die Teilnahme ist freiwillig. Wir speichern Ihre Antwort <strong>ohne Bezug zu Ihrer Person</strong> und werten sie nur
                zusammen mit anderen aus.</p>
              <form (submit)="$event.preventDefault(); antworten()">
                <fieldset class="sterne"><legend>Ihre Bewertung</legend>
                  @for (s of stufen; track s[0]) {
                    <label class="stern"><input type="radio" name="sterne" [value]="s[0]" [(ngModel)]="sterne" />
                      <span class="zeichen" aria-hidden="true">{{ '★'.repeat(s[0]) }}{{ '☆'.repeat(5 - s[0]) }}</span> {{ s[1] }}</label>
                  }
                </fieldset>
                <div class="feld mb"><label for="kl-text">Möchten Sie uns noch etwas mitteilen? (optional)</label>
                  <textarea id="kl-text" name="text" rows="3" [(ngModel)]="text" maxlength="500" aria-describedby="kl-text-h"></textarea>
                  <span id="kl-text-h" class="klein leise">Bitte keine Namen oder Gesundheitsangaben. Höchstens 500 Zeichen.</span></div>
                @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
                <div class="aktionen"><button type="submit" class="btn primaer" [disabled]="laedt()">Antwort senden</button></div>
              </form>
              <p class="klein"><a [routerLink]="['/k', token(), 'abmelden']">Keine Befragungen mehr erhalten</a></p>
            }
          } @else if (fehler()) { <div class="hinweis info" role="alert" id="kl-fehler">{{ fehler() }}</div> }
          @else { <p class="leise" role="status">Wird geladen …</p> }
        }
      }
    </section>
  `,
  styles: [`
    .schmal { max-width: 40rem; margin: 1.5rem auto; }
    .frage { font-size: 1.1rem; font-weight: 600; }
    .sterne { border: 0; padding: 0; margin: 0 0 1rem; display: flex; flex-direction: column; gap: .35rem; }
    .sterne legend { font-weight: 600; margin-bottom: .35rem; }
    .stern { display: flex; align-items: center; gap: .5rem; padding: .3rem .5rem; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); cursor: pointer; }
    .stern:has(input:checked) { border-color: var(--vp-primaer); background: var(--vp-primaer-hell); }
    .zeichen { color: #8a5a00; letter-spacing: .1em; min-width: 6.5em; }
  `],
})
export class KampagnenlinkComponent implements OnInit {
  private api = inject(KampagnenlinkApi);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly token = input.required<string>();
  readonly modus = signal<Modus>('KLICK');
  readonly l = signal<Kampagnenlink | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly laedt = signal(false);
  readonly stufen: [number, string][] = [[5, 'Sehr zufrieden'], [4, 'Zufrieden'], [3, 'Teils, teils'], [2, 'Unzufrieden'], [1, 'Sehr unzufrieden']];
  sterne = 0;
  text = '';

  async ngOnInit() {
    const m = (this.route.snapshot.data['modus'] as Modus) ?? 'KLICK';
    this.modus.set(m);
    try {
      if (m === 'KLICK') {
        const z = await this.api.klick(this.token());
        await this.router.navigateByUrl(z.ziel, { replaceUrl: true });
      } else {
        this.l.set(await this.api.link(this.token()));
      }
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }

  async abmelden() {
    this.laedt.set(true);
    try {
      this.l.set(await this.api.abmelden(this.token()));
    } catch (e) {
      this.fehler.set(fehlertext(e));
    } finally {
      this.laedt.set(false);
    }
  }

  async antworten() {
    if (!this.sterne) { this.fehler.set('Bitte wählen Sie eine Bewertung.'); return; }
    this.laedt.set(true);
    this.fehler.set(null);
    try {
      this.l.set(await this.api.antworten(this.token(), Number(this.sterne), this.text));
    } catch (e) {
      this.fehler.set(fehlertext(e));
    } finally {
      this.laedt.set(false);
    }
  }
}
