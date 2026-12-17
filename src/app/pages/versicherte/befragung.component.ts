import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fehlertext } from '../../core/services/auth.interceptor';
import { DatumPipe } from '../../shared/pipes';

interface Befragung { id: string; antwortBis: string; maxText: number; sterne: Record<string, string> }

/**
 * Freiwillige Zufriedenheitsbefragung nach dem Abschluss einer Beschwerde (Einladung im Postfach). Die Antwort wird ohne Bezug
 * zur Person gespeichert und nur zusammengefasst ausgewertet – erst ab mehreren Antworten und nie je Mitarbeiterin oder Mitarbeiter.
 */
@Component({
  selector: 'vp-befragung',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="karte schmal">
      <h1>Wie zufrieden waren Sie mit der Bearbeitung Ihrer Beschwerde?</h1>
      @if (fertig()) {
        <div class="hinweis erfolg" role="status" id="bf-danke">Vielen Dank! Ihre Antwort hilft uns, besser zu werden.</div>
        <a class="btn" routerLink="/postfach">Zum Postfach</a>
      } @else if (b(); as b) {
        <p>Die Teilnahme ist freiwillig. Ihre Antwort speichern wir <strong>ohne Bezug zu Ihrer Person</strong> und werten sie nur zusammen mit
          anderen aus – nie für einzelne Mitarbeiterinnen oder Mitarbeiter. Sie können bis {{ b.antwortBis | datum }} antworten.</p>
        <form (submit)="$event.preventDefault(); senden()">
          <fieldset class="sterne" [attr.aria-invalid]="feld()['sterne'] ? true : null" aria-describedby="bf-sterne-f">
            <legend class="pflicht">Ihre Bewertung</legend>
            @for (s of stufen(); track s[0]) {
              <label class="stern"><input type="radio" name="sterne" [value]="+s[0]" [(ngModel)]="sterne" />
                <span class="zeichen" aria-hidden="true">{{ '★'.repeat(+s[0]) }}{{ '☆'.repeat(5 - +s[0]) }}</span> {{ s[1] }}</label>
            }
            <span id="bf-sterne-f" class="feldfehler">{{ feld()['sterne'] }}</span>
          </fieldset>
          <div class="feld mb">
            <label for="bf-text">Möchten Sie uns noch etwas mitteilen? (optional)</label>
            <textarea id="bf-text" name="text" rows="3" [(ngModel)]="text" [maxlength]="b.maxText" aria-describedby="bf-text-h"></textarea>
            <span id="bf-text-h" class="klein leise">Bitte keine Namen oder Gesundheitsangaben. Höchstens {{ b.maxText }} Zeichen.</span>
            @if (feld()['text']) { <span class="feldfehler">{{ feld()['text'] }}</span> }
          </div>
          @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
          <div class="aktionen">
            <button type="submit" class="btn primaer" [disabled]="laedt()">Antwort senden</button>
            <a class="btn link" routerLink="/postfach">Nicht teilnehmen</a>
          </div>
        </form>
      } @else if (fehler()) {
        <div class="hinweis info" role="alert" id="bf-fehler">{{ fehler() }}</div>
        <a class="btn" routerLink="/postfach">Zum Postfach</a>
      } @else { <p class="leise" role="status">Wird geladen …</p> }
    </section>
  `,
  styles: [`
    .sterne { border: 0; padding: 0; margin: 0 0 1rem; display: flex; flex-direction: column; gap: .35rem; }
    .sterne legend { font-weight: 600; margin-bottom: .35rem; }
    .stern { display: flex; align-items: center; gap: .5rem; padding: .3rem .5rem; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); cursor: pointer; }
    .stern:has(input:checked) { border-color: var(--vp-primaer); background: var(--vp-primaer-hell); }
    .zeichen { color: #8a5a00; letter-spacing: .1em; min-width: 6.5em; }
  `],
})
export class BefragungComponent implements OnInit {
  private http = inject(HttpClient);

  readonly id = input.required<string>();
  readonly b = signal<Befragung | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly feld = signal<Record<string, string>>({});
  readonly laedt = signal(false);
  readonly fertig = signal(false);
  readonly stufen = computed(() => Object.entries(this.b()?.sterne ?? {}).sort((a, b) => +b[0] - +a[0]));
  sterne: number | null = null;
  text = '';

  async ngOnInit() {
    try {
      this.b.set(await firstValueFrom(this.http.get<Befragung>(`/api/befragungen/${encodeURIComponent(this.id())}`)));
    } catch (e) {
      this.fehler.set(fehlertext(e));
    }
  }

  async senden() {
    this.feld.set({});
    this.fehler.set(null);
    if (!this.sterne) {
      this.feld.set({ sterne: 'Bitte wählen Sie eine Bewertung.' });
      return;
    }
    this.laedt.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/befragungen/${encodeURIComponent(this.id())}/antwort`, { sterne: this.sterne, text: this.text.trim() }));
      this.fertig.set(true);
    } catch (e) {
      this.fehler.set(fehlertext(e));
    } finally {
      this.laedt.set(false);
    }
  }
}
