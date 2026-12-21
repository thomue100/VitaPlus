import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { KiPosteingang, KiStatus } from '../kunden/kunden-api.service';

export interface KiEntscheidung { entscheidung: Exclude<KiStatus, 'OFFEN'>; anliegen?: string; grund?: string }

/**
 * KI-Vorschlag zu einem eingehenden Kontakt: deutlich gekennzeichnet, mit Sicherheit, Begründung und Modellversion. Mitarbeitende
 * übernehmen, ändern (anderes Anliegen wählen) oder lehnen ab; danach zeigt der Kasten, wer wie entschieden hat.
 */
@Component({
  selector: 'vs-ki-vorschlag',
  imports: [FormsModule, DatumPipe, SymbolComponent, TitleCasePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ki(); as k) {
      <section class="ki" [class.offen]="k.status === 'OFFEN'" aria-labelledby="ki-titel">
        <h2 id="ki-titel"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="14" /> KI-Vorschlag</span>
          <span class="leise klein">· {{ k.statusText }}</span></h2>
        <dl class="ki-werte">
          <dt>Anliegen</dt>
          <dd id="ki-anliegen"><strong>{{ k.anliegenText }}</strong>
            @if (k.schutzregel) { <span class="leise klein"> · Schutzregel</span> }
            @else { <span class="klein" [class.unsicher]="!k.sicher"> · {{ prozent(k.wahrscheinlichkeit) }} sicher@if (!k.sicher) { – bitte besonders prüfen }</span> }
            @if (k.alternativen?.length) { <span class="leise klein"> · sonst: @for (a of k.alternativen; track a.anliegen) { {{ a.anliegenText }} ({{ prozent(a.wahrscheinlichkeit) }})@if (!$last) {, } }</span> }</dd>
          <dt>Weiterleitung</dt><dd id="ki-weiterleitung">{{ k.weiterleitungText }}@if (k.schutzregel) { <span class="leise klein"> · Sachbearbeitung entscheidet</span> }</dd>
          <dt>Sprache</dt><dd id="ki-sprache">{{ k.sprache.name }}@if (!k.sprache.sicher) { <span class="leise klein"> (unsicher)</span> }
            @if (k.sprache.code !== 'de') { <span class="klein"> · Antwort mit freigegebenem Textbaustein oder über den Dolmetscherdienst</span> }</dd>
          <dt>Dringlichkeit</dt><dd id="ki-dringlichkeit">@if (k.dringlichkeit.stufe === 'HOCH') { <span class="dringend">hoch</span>@if (k.dringlichkeit.merkmale.length) { <span class="leise klein"> · „{{ k.dringlichkeit.merkmale.join('“, „') }}“</span> } } @else { normal }</dd>
        </dl>
        <details class="klein">
          <summary>Warum? Begründung und Verfahren</summary>
          <ul>
            @for (b of k.begruendung; track $index) { <li>{{ b }}</li> }
            @if (k.sprache.merkmale.length) { <li>Sprache erkannt an: {{ k.sprache.merkmale.join('; ') }}</li> }
            <li>Verfahren: {{ k.modell }}</li>
          </ul>
        </details>
        @if (k.status === 'OFFEN' && darfEntscheiden()) {
          @if (!aendern()) {
            <div class="knoepfe">
              <button type="button" class="btn klein primaer" (click)="senden({ entscheidung: 'UEBERNOMMEN' })" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Übernehmen</button>
              <button type="button" class="btn klein" (click)="aendern.set(true)" [disabled]="arbeitet()">Ändern …</button>
              <button type="button" class="btn klein" (click)="senden({ entscheidung: 'ABGELEHNT', grund: grund.trim() || undefined })" [disabled]="arbeitet()"><vp-symbol name="x" [groesse]="15" /> Ablehnen</button>
            </div>
          } @else {
            <form class="aendern" (submit)="$event.preventDefault(); aenderungSenden()" aria-label="KI-Vorschlag ändern">
              <div class="feld"><label for="ki-neu">Zutreffendes Anliegen</label>
                <select id="ki-neu" name="anliegen" [(ngModel)]="neuesAnliegen">
                  <option value="">Bitte wählen</option>
                  @for (a of andereAnliegen(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
              @if (meldung()) { <p class="feldfehler" role="alert">{{ meldung() }}</p> }
              <div class="knoepfe">
                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Ändern</button>
                <button type="button" class="btn klein" (click)="aendern.set(false)">Abbrechen</button>
              </div>
            </form>
          }
          <div class="feld grund"><label for="ki-grund">Begründung (freiwillig, für das KI-Protokoll)</label>
            <input id="ki-grund" name="grund" maxlength="500" [(ngModel)]="grund" /></div>
          <p class="leise klein">Ihre Entscheidung wird im KI-Protokoll festgehalten. Korrekturen ohne Leistungsbezug werden pseudonymisiert als Trainingsbeispiel vorgemerkt.</p>
        } @else if (k.entscheidung; as e) {
          <p class="klein" id="ki-entscheidung">{{ k.statusText | titlecase }} von {{ e.von }} am {{ e.am | datum: true }}@if (k.status === 'GEAENDERT') { – stattdessen „{{ anliegenText(e.anliegen) }}“ }@if (e.grund) { · {{ e.grund }} }</p>
        }
      </section>
    }
  `,
  styles: [`
    .ki { border: 1px solid #c9b8ef; border-left: 4px solid #6b4fbb; background: #f8f5ff; border-radius: var(--vp-radius-klein); padding: .6rem .8rem; }
    h2 { font-size: .95rem; margin: 0 0 .4rem; display: flex; align-items: center; gap: .35rem; }
    .ki-marke { display: inline-flex; align-items: center; gap: .25rem; background: #6b4fbb; color: #fff; border-radius: 999px; padding: .05rem .5rem; font-size: .78rem; font-weight: 600; }
    .ki-werte { display: grid; grid-template-columns: max-content 1fr; gap: .15rem .75rem; margin: 0 0 .3rem; font-size: .875rem; }
    .ki-werte dt { color: var(--vp-text-leise); }
    .ki-werte dd { margin: 0; }
    .unsicher { color: #7a4a00; font-weight: 600; }
    .dringend { color: #8a1c1c; font-weight: 600; }
    details ul { margin: .3rem 0 .3rem 1.1rem; padding: 0; }
    .knoepfe { display: flex; flex-wrap: wrap; gap: .5rem; margin: .4rem 0; }
    .aendern .feld, .grund { margin: .3rem 0; }
    .aendern select, .grund input { padding: .25rem .4rem; font-size: .85rem; max-width: 100%; }
    .grund input { width: 100%; }
  `],
})
export class KiVorschlagComponent {
  readonly ki = input.required<KiPosteingang | undefined>();
  readonly anliegen = input<Record<string, string>>({});
  readonly darfEntscheiden = input(false);
  readonly arbeitet = input(false);
  readonly entscheiden = output<KiEntscheidung>();

  readonly aendern = signal(false);
  readonly meldung = signal<string | null>(null);
  neuesAnliegen = '';
  grund = '';

  readonly andereAnliegen = computed(() => Object.entries(this.anliegen()).filter(([c]) => c !== this.ki()?.anliegen));

  prozent(p: number) {
    return `${Math.round(p * 100)} %`;
  }

  anliegenText(c: string) {
    return this.anliegen()[c] ?? c;
  }

  senden(e: KiEntscheidung) {
    this.entscheiden.emit({ ...e, grund: this.grund.trim() || undefined });
  }

  aenderungSenden() {
    this.meldung.set(null);
    if (!this.neuesAnliegen) {
      this.meldung.set('Bitte wählen Sie das zutreffende Anliegen.');
      document.getElementById('ki-neu')?.focus();
      return;
    }
    this.senden({ entscheidung: 'GEAENDERT', anliegen: this.neuesAnliegen });
    this.aendern.set(false);
  }
}
