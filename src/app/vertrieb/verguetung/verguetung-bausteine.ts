import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Unternavigation der Vergütung. */
@Component({
  selector: 'vs-verguetung-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="unternav" aria-label="Bereiche der Vergütung">
      <a routerLink="/vertrieb/verguetung" routerLinkActive="aktiv" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Vermittlungen</a>
      <a routerLink="/vertrieb/verguetung/abrechnungen" routerLinkActive="aktiv" ariaCurrentWhenActive="page">Abrechnungen</a>
      <a routerLink="/vertrieb/verguetung/buchungen" routerLinkActive="aktiv" ariaCurrentWhenActive="page">Buchungen</a>
      <a routerLink="/vertrieb/verguetung/regelwerk" routerLinkActive="aktiv" ariaCurrentWhenActive="page">Regelwerk</a>
      <a routerLink="/vertrieb/verguetung/kontrollen" routerLinkActive="aktiv" ariaCurrentWhenActive="page">Kontrollen</a>
    </nav>`,
  styles: [`
    .unternav { display: flex; flex-wrap: wrap; gap: .25rem; margin: -.25rem 0 .75rem; border-bottom: 1px solid var(--vp-rand); }
    .unternav a { padding: .4rem .75rem; text-decoration: none; color: var(--vp-text-leise); border-bottom: 3px solid transparent; font-weight: 600; font-size: .9rem; }
    .unternav a:hover { color: var(--vp-text); }
    .unternav a.aktiv { color: var(--vp-primaer-dunkel); border-bottom-color: var(--vp-primaer); }
  `],
})
export class VerguetungNavComponent {}

/** Statusplakette für Vermittlungen, Abrechnungen, Buchungen und Modelle. */
@Component({
  selector: 'vs-vstatus',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="plakette" [class]="'plakette ' + status()">{{ text() }}</span>`,
  styles: [`
    .plakette { display: inline-block; padding: .05rem .45rem; border-radius: var(--vp-radius-klein); font-size: .78rem; font-weight: 600; border: 1px solid; white-space: nowrap; }
    .OFFEN, .ERSTELLT, .BEANTRAGT { background: #eef3f6; border-color: #b9c9d3; color: #26465a; }
    .KLAERUNG, .RECHNUNG_EINGEGANGEN, .GUTSCHRIFT_ERSTELLT { background: var(--vp-warnung-hell); border-color: #ecd193; color: #5c3c00; }
    .VERGUETUNGSFAEHIG, .GEPRUEFT { background: var(--vp-info-hell); border-color: #b8d0ea; color: #12395e; }
    .FREIGEGEBEN, .ZAHLUNG_FREIGEGEBEN { background: var(--vp-primaer-hell); border-color: #a9d3ce; color: var(--vp-primaer-dunkel); }
    .ABGERECHNET, .BEZAHLT { background: var(--vp-erfolg-hell); border-color: #b5dcc0; color: #134d25; }
    .NICHT_VERGUETUNGSFAEHIG, .STORNIERT, .ABGELEHNT { background: var(--vp-fehler-hell, #fbe9e9); border-color: #e3a5a5; color: #7a1414; }
    .NICHT_ZUSTANDE_GEKOMMEN, .VERRECHNET, .ENTFALLEN, .ZURUECKGEZOGEN { background: #f3f3f3; border-color: #cfcfcf; color: #555; }
  `],
})
export class VStatusComponent {
  readonly status = input.required<string>();
  readonly text = input.required<string>();
}

/** Betrag in Euro (Cent → „1.234,56 €“), negativ mit Minuszeichen. */
export function euro(cent: number): string {
  const s = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Math.abs(cent) / 100);
  return (cent < 0 ? '−' : '') + s;
}

/** Datei im Browser speichern. */
export function speichern(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
