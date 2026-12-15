import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { apiFehler, FeldFehler } from '../core/api-typen';
import { DatumPipe } from '../shared/pipes';
import { Ampel, AMPEL_TEXT, LeadStatus } from './vertrieb-api.service';

/** Meldung und Feldfehler aus einer Fehlerantwort (Problem Details). */
export function fehlerAus(e: unknown): { text: string; code?: string; feld?: string; felder: Record<string, string> } {
  const f = apiFehler(e);
  const p = f.error;
  const felder: Record<string, string> = {};
  if (Array.isArray(p?.details)) for (const d of p.details as FeldFehler[]) if (d?.feld && !felder[d.feld]) felder[d.feld] = d.meldung;
  if (p?.feld && p.detail && !felder[p.feld]) felder[p.feld] = p.detail;
  const text = p?.detail ?? (f.status === 0 ? 'Der Server ist nicht erreichbar. Bitte versuchen Sie es erneut.' : 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.');
  return { text, code: p?.code, feld: p?.feld, felder };
}

/** Punkt der Fristenampel einer Wiedervorlage mit Datum. */
@Component({
  selector: 'vs-ampel',
  imports: [DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (ampel(); as a) { <span class="ampel" [class]="'ampel ' + a" role="img" [attr.aria-label]="text[a]" [title]="text[a]"></span> }
    @if (datum()) { <span [class.rot]="ampel() === 'ROT'">{{ datum() | datum }}</span> }`,
  styles: [`
    :host { display: inline-flex; align-items: center; gap: .3rem; white-space: nowrap; }
    .ampel { width: .7rem; height: .7rem; border-radius: 50%; display: inline-block; flex: none; }
    .ampel.GRUEN { background: var(--vp-erfolg); }
    .ampel.GELB { background: #d99a00; }
    .ampel.ROT { background: var(--vp-fehler); }
    .rot { color: var(--vp-fehler); font-weight: 600; }
  `],
})
export class AmpelComponent {
  readonly ampel = input<Ampel | undefined>();
  readonly datum = input<string | undefined>();
  readonly text = AMPEL_TEXT;
}

/** Statusplakette im Vertriebstrichter. */
@Component({
  selector: 'vs-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="plakette" [class]="'plakette ' + status()">{{ text() }}</span>`,
  styles: [`
    .plakette { display: inline-block; padding: .05rem .45rem; border-radius: var(--vp-radius-klein); font-size: .78rem; font-weight: 600; border: 1px solid; white-space: nowrap; }
    .NEU { background: #eef3f6; border-color: #b9c9d3; color: #26465a; }
    .KONTAKTIERT { background: var(--vp-info-hell); border-color: #b8d0ea; color: #12395e; }
    .QUALIFIZIERT { background: var(--vp-primaer-hell); border-color: #a9d3ce; color: var(--vp-primaer-dunkel); }
    .ANTRAG_LAEUFT { background: var(--vp-warnung-hell); border-color: #ecd193; color: #5c3c00; }
    .GEWONNEN { background: var(--vp-erfolg-hell); border-color: #b5dcc0; color: #134d25; }
    .VERLOREN { background: #f3f3f3; border-color: #cfcfcf; color: #555; }
  `],
})
export class StatusComponent {
  readonly status = input.required<LeadStatus>();
  readonly text = input.required<string>();
}

/** Gemeinsame, dichte Darstellung der VitaSale-Seiten. */
export const VS_STIL = `
  .vs-seitenkopf { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; margin-bottom: .75rem; }
  .vs-seitenkopf h1 { font-size: 1.35rem; margin: 0; }
  .vs-seitenkopf .rechts { margin-left: auto; display: flex; gap: .5rem; }
  .vs-filter { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: flex-end; background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .6rem .75rem; margin-bottom: .75rem; }
  .vs-filter .feld { min-width: 140px; gap: .15rem; }
  .vs-filter .feld > label { font-size: .78rem; color: var(--vp-text-leise); font-weight: 600; }
  .vs-filter input, .vs-filter select { padding: .3rem .45rem; font-size: .875rem; }
  .vs-tabelle th, .vs-tabelle td { padding: .35rem .55rem; font-size: .875rem; }
  .vs-tabelle tr.klickbar:focus-within td { background: var(--vp-primaer-hell); }
  .vs-tabelle a.zeile { color: inherit; text-decoration: none; font-weight: 600; }
  .vs-tabelle a.zeile:hover { text-decoration: underline; }
  .vs-box { background: var(--vp-flaeche); border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); padding: .75rem .9rem; }
  .vs-box > h2 { font-size: 1rem; margin: 0 0 .5rem; }
  .warn-einwilligung { color: var(--vp-fehler); display: inline-flex; align-items: center; gap: .2rem; font-size: .78rem; font-weight: 600; }
`;
