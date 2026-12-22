import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { SymbolComponent } from '../../shared/symbol.component';
import { KI_STIL } from '../assistenz/ki-stil';
import { fehlerAus } from '../vertrieb-bausteine';
import { KiStatus, KundenApi, Verlaufszusammenfassung, Zusammenfassungsaussage } from './kunden-api.service';

/**
 * KI-Zusammenfassung der Kontakthistorie (Modul 8) auf Knopfdruck: jede Aussage mit Quelle, als KI-Zusammenfassung gekennzeichnet,
 * mit Begründung. Mitarbeitende bewerten sie als zutreffend oder nicht zutreffend; im Kontaktcenter lässt sie sich (änderbar) in eine
 * Notiz übernehmen.
 */
@Component({
  selector: 'vs-ki-zusammenfassung',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!z()) {
      <div class="start">
        <button type="button" class="btn klein" [id]="'zf-erstellen' + (kurz() ? '-kurz' : '')" (click)="erstellen()" [disabled]="arbeitet()">
          <vp-symbol name="sparkles" [groesse]="15" /> {{ kurz() ? 'Bisherige Kontakte zusammenfassen' : 'Verlauf zusammenfassen' }}</button>
        <span class="leise klein">Die KI fasst Kontakte der letzten 90 Tage, offene Vorgänge, wiederkehrende Anliegen und Kernsätze zusammen – jede Aussage mit Quelle.</span>
      </div>
    } @else {
      @let s = z()!;
      <div class="ki" role="region" [attr.aria-label]="'KI-Zusammenfassung' + (kurz() ? ' der bisherigen Kontakte' : '')" [id]="'zf' + (kurz() ? '-kurz' : '')">
        <p class="ki-kopf"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="13" /> KI-Zusammenfassung</span>
          <span class="leise klein">· {{ statusText() }} · erstellt {{ s.erstellt | datum: true }}</span></p>
        <ul class="aussagen">
          @for (a of s.aussagen; track $index) {
            <li [attr.data-art]="a.art">{{ a.text }}
              @if (link(a); as l) { <a class="quelle klein" [routerLink]="l" [attr.aria-label]="'Quelle: ' + a.quelle!.text">Quelle</a> }
              @else if (a.quelle?.art === 'FACHVORGANG') { <span class="leise klein">(Fachsystem)</span> }</li>
          }
        </ul>
        @if (s.leistungsbezugAusgeblendet) { <p class="leise klein">Inhalte mit Leistungsbezug sind für Ihre Rolle ausgeblendet.</p> }
        <details class="klein">
          <summary>Warum? Begründung und Verfahren</summary>
          <ul>@for (b of s.begruendung; track $index) { <li>{{ b }}</li> }<li>Verfahren: {{ s.modell }}</li></ul>
        </details>
        @if (status() === 'OFFEN') {
          @if (!ablehnen()) {
            <div class="knoepfe">
              <button type="button" class="btn klein primaer" (click)="bewerten('UEBERNOMMEN')" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="14" /> Zutreffend</button>
              @if (kurz()) { <button type="button" class="btn klein" (click)="inNotiz()" [disabled]="arbeitet()">In Notiz übernehmen</button> }
              <button type="button" class="btn klein" (click)="ablehnen.set(true)" [disabled]="arbeitet()"><vp-symbol name="x" [groesse]="14" /> Nicht zutreffend</button>
            </div>
          } @else {
            <form class="grund" (submit)="$event.preventDefault(); bewerten('ABGELEHNT')" aria-label="Zusammenfassung als nicht zutreffend bewerten">
              <label [for]="'zf-grund' + (kurz() ? '-kurz' : '')">Was stimmt nicht? (freiwillig, ohne Personendaten)</label>
              <input [id]="'zf-grund' + (kurz() ? '-kurz' : '')" name="grund" maxlength="500" [(ngModel)]="grund" />
              <div class="knoepfe">
                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Nicht zutreffend</button>
                <button type="button" class="btn klein" (click)="ablehnen.set(false)">Abbrechen</button>
              </div>
            </form>
          }
        } @else {
          <p class="klein" [id]="'zf-entscheidung' + (kurz() ? '-kurz' : '')" role="status">{{ entscheidungText() }}</p>
        }
        <button type="button" class="btn link klein" (click)="erstellen()" [disabled]="arbeitet()">Neu zusammenfassen</button>
      </div>
    }
  `,
  styles: [KI_STIL, `
    :host { display: block; }
    .start { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
    .aussagen { margin: .2rem 0 .4rem 1.1rem; padding: 0; display: grid; gap: .25rem; font-size: .9rem; }
    .quelle { margin-left: .3rem; }
    .grund { display: grid; gap: .2rem; margin: .3rem 0; }
    .grund input { padding: .3rem .45rem; }
  `],
})
export class KiZusammenfassungComponent {
  private api = inject(KundenApi);
  private ui = inject(UiService);
  readonly kundenId = input.required<string>();
  readonly kontaktId = input<string | null>(null);
  readonly kurz = input(false);
  readonly notiz = output<string>();

  readonly z = signal<Verlaufszusammenfassung | null>(null);
  readonly status = signal<KiStatus>('OFFEN');
  readonly arbeitet = signal(false);
  readonly ablehnen = signal(false);
  private readonly inNotizUebernommen = signal(false);
  grund = '';

  constructor() {
    // Andere Person oder anderer Kontakt: alte Zusammenfassung verwerfen
    effect(() => {
      this.kundenId();
      this.kontaktId();
      untracked(() => this.z.set(null));
    });
  }

  readonly statusText = computed(() => ({ OFFEN: 'bitte prüfen', UEBERNOMMEN: 'als zutreffend bewertet', GEAENDERT: 'geändert übernommen', ABGELEHNT: 'als nicht zutreffend bewertet' })[this.status()]);
  readonly entscheidungText = computed(() => this.inNotizUebernommen() ? 'In die Notiz übernommen – bitte vor dem Speichern prüfen und anpassen.'
    : this.status() === 'ABGELEHNT' ? 'Bewertet: nicht zutreffend.' : 'Bewertet: zutreffend.');

  link(a: Zusammenfassungsaussage): unknown[] | null {
    if (!a.quelle?.id) return null;
    if (a.quelle.art === 'KONTAKT') return ['/vertrieb/kontakte', a.quelle.id];
    if (a.quelle.art === 'VORGANG') return ['/vertrieb/vorgaenge', a.quelle.id];
    return null;
  }

  async erstellen() {
    this.arbeitet.set(true);
    try {
      this.z.set(await this.api.zusammenfassung(this.kundenId(), this.kontaktId() ?? undefined));
      this.status.set('OFFEN');
      this.ablehnen.set(false);
      this.inNotizUebernommen.set(false);
      this.grund = '';
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  async bewerten(entscheidung: 'UEBERNOMMEN' | 'GEAENDERT' | 'ABGELEHNT', grund?: string) {
    const s = this.z();
    if (!s) return;
    this.arbeitet.set(true);
    try {
      await this.api.zusammenfassungBewerten(this.kundenId(), s.kiId, { entscheidung, grund: grund ?? (this.grund.trim() || undefined) });
      this.status.set(entscheidung);
      this.ablehnen.set(false);
      return true;
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
      return false;
    } finally {
      this.arbeitet.set(false);
    }
  }

  async inNotiz() {
    const s = this.z();
    if (!s) return;
    if (await this.bewerten('GEAENDERT', 'In Notiz übernommen')) {
      this.inNotizUebernommen.set(true);
      this.notiz.emit('Zusammenfassung der bisherigen Kontakte (KI, geprüft):\n' + s.aussagen.map(a => '- ' + a.text).join('\n'));
    }
  }
}
