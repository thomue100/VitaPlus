import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { UiService } from '../../core/services/ui.service';
import { dokumentAnzeigen } from '../../shared/dokumente/vorschau';
import { fehlerAus } from '../vertrieb-bausteine';
import { PartnerApi, PartnerStatus } from './partner-api.service';

/** Statusplakette im Lebenszyklus von Partnern und Vermittlern. */
@Component({
  selector: 'vs-partnerstatus',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="plakette" [class]="'plakette ' + status()">{{ text() }}</span>`,
  styles: [`
    .plakette { display: inline-block; padding: .05rem .45rem; border-radius: var(--vp-radius-klein); font-size: .78rem; font-weight: 600; border: 1px solid; white-space: nowrap; }
    .INTERESSENT, .REGISTRIERUNG_BEGONNEN { background: #eef3f6; border-color: #b9c9d3; color: #26465a; }
    .REGISTRIERUNG_VOLLSTAENDIG { background: var(--vp-info-hell); border-color: #b8d0ea; color: #12395e; }
    .PRUEFUNG_AUSSTEHEND { background: var(--vp-warnung-hell); border-color: #ecd193; color: #5c3c00; }
    .FREIGEGEBEN { background: var(--vp-primaer-hell); border-color: #a9d3ce; color: var(--vp-primaer-dunkel); }
    .AKTIV { background: var(--vp-erfolg-hell); border-color: #b5dcc0; color: #134d25; }
    .GESPERRT { background: var(--vp-fehler-hell, #fbe9e9); border-color: #e3a5a5; color: #7a1414; }
    .VERTRAGSBEENDIGUNG { background: #f6efe6; border-color: #d9c2a3; color: #5a3d17; }
    .INAKTIV { background: #f3f3f3; border-color: #cfcfcf; color: #555; }
  `],
})
export class PartnerStatusComponent {
  readonly status = input.required<PartnerStatus>();
  readonly text = input.required<string>();
}

/** Liefert eine Funktion, die ein Dokument (Nachweis, Vertrag) im Dokumentbetrachter öffnet. */
export function dokumentOeffner() {
  const api = inject(PartnerApi);
  const ui = inject(UiService);
  return async (dateiId: string, name: string) => {
    try {
      dokumentAnzeigen(name, await api.datei(dateiId), name);
    } catch (e) {
      ui.fehler(fehlerAus(e).text);
    }
  };
}

/** Zusätzliche Darstellung der Partnerseiten (ergänzt VS_STIL). */
export const PARTNER_STIL = `
  .spalten { display: grid; grid-template-columns: minmax(300px, 1fr) minmax(360px, 1.3fr); gap: .75rem; align-items: start; }
  @media (max-width: 900px) { .spalten { grid-template-columns: 1fr; } }
  .stapel { display: grid; gap: .75rem; }
  .daten { display: grid; grid-template-columns: 11rem 1fr; gap: .2rem .6rem; margin: 0; font-size: .875rem; }
  .daten dt { color: var(--vp-text-leise); }
  .daten dd { margin: 0; }
  .inline { display: flex; flex-wrap: wrap; gap: .5rem; align-items: flex-end; }
  .inline .feld { gap: .15rem; }
  .inline .feld label { font-size: .8rem; }
  .wachsen { flex: 1 1 14rem; }
  .feld input, .feld select, .feld textarea { padding: .3rem .45rem; font-size: .875rem; width: 100%; }
  .historie { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; font-size: .85rem; }
  .historie li { border-left: 2px solid var(--vp-rand); padding-left: .5rem; }
  .historie li.STATUS, .historie li.PRUEFUNG { border-left-color: var(--vp-primaer); }
  .historie li.VERMITTLUNG_ABGELEHNT { border-left-color: var(--vp-fehler); }
  .historie .kopfzeile { color: var(--vp-text-leise); font-size: .78rem; }
  .reiter { display: flex; flex-wrap: wrap; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
  .reiter button { background: none; border: 1px solid transparent; border-bottom: none; padding: .4rem .75rem; border-radius: var(--vp-radius-klein) var(--vp-radius-klein) 0 0; cursor: pointer; font: inherit; color: var(--vp-text-leise); }
  .reiter button[aria-selected=true] { background: var(--vp-flaeche); border-color: var(--vp-rand); color: var(--vp-text); font-weight: 600; margin-bottom: -1px; }
  .mangel { color: var(--vp-fehler); font-weight: 600; }
  .gut { color: var(--vp-erfolg); font-weight: 600; }
  .knopfreihe { display: flex; flex-wrap: wrap; gap: .4rem; }
  .kennzahlen { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .6rem; margin-bottom: .75rem; }
  .kennzahl { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .6rem .75rem; }
  .kennzahl .wert { font-size: 1.6rem; font-weight: 700; line-height: 1.1; }
  .kennzahl .bez { font-size: .8rem; color: var(--vp-text-leise); }
  .kennzahl.warn .wert { color: var(--vp-fehler); }
`;
