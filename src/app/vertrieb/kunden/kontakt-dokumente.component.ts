import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiService } from '../../core/services/ui.service';
import { DatumPipe } from '../../shared/pipes';
import { dokumentAnzeigen } from '../../shared/dokumente/vorschau';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Dokumentangabe, Kontaktdetail, Kontaktdokument, KundenApi } from './kunden-api.service';

export interface Dokumentaktion { aktion: () => Promise<Kontaktdetail>; erfolg: string }

/**
 * Dokumente am Kontakt: Anhänge und Scans mit KI-Vorschlag zum Dokumenttyp (übernehmen, ändern, ablehnen) und ausgelesenen Angaben
 * mit Fundstelle, jede einzeln zu übernehmen, zu korrigieren oder abzulehnen. Aus den übernommenen Angaben lässt sich ein Vorgang
 * vorbelegen. Dokumente mit Leistungsbezug öffnet nur die Kundenberatung.
 */
@Component({
  selector: 'vs-kontakt-dokumente',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vs-box" aria-labelledby="k-dokumente">
      <h2 id="k-dokumente"><vp-symbol name="paperclip" [groesse]="16" /> Dokumente ({{ c().dokumente.length }})</h2>
      @for (d of c().dokumente; track d.id) {
        <article class="dokument" [attr.aria-labelledby]="'dok-' + d.id">
          <div class="kopf">
            <h3 [id]="'dok-' + d.id">{{ d.name }}</h3>
            <span class="leise klein">{{ d.quelleText }} · {{ groesse(d.groesse) }} · {{ d.erstellt | datum: true }}</span>
            @if (d.darfOeffnen) { <button type="button" class="btn klein" (click)="oeffnen(d)"><vp-symbol name="eye" [groesse]="15" /> Öffnen</button> }
            @else { <span class="klein leise">Öffnen nur durch die Kundenberatung</span> }
          </div>
          @if (!d.lesbar) {
            <p class="hinweis klein" role="note">{{ d.hinweis }}</p>
          } @else if (d.ki; as k) {
            <div class="ki">
              <p class="ki-kopf"><span class="ki-marke"><vp-symbol name="sparkles" [groesse]="13" /> KI-Vorschlag</span>
                <span class="leise klein">· {{ k.statusText }}</span></p>
              <dl class="werte">
                <dt>Dokumenttyp</dt>
                <dd [id]="'dok-typ-' + d.id"><strong>{{ k.typName }}</strong>
                  @if (k.schutzregel) { <span class="leise klein"> · Schutzregel Leistungsbezug</span> }
                  @else { <span class="klein" [class.unsicher]="!k.sicher"> · {{ prozent(k.wahrscheinlichkeit) }} sicher@if (!k.sicher) { – bitte besonders prüfen }</span> }
                  @if (k.alternativen.length) { <span class="leise klein"> · sonst: @for (a of k.alternativen; track a.typ) { {{ a.typName }} ({{ prozent(a.wahrscheinlichkeit) }})@if (!$last) {, } }</span> }</dd>
                <dt>Weiterleitung</dt><dd>{{ k.weiterleitungText }} <span class="leise klein">({{ k.anliegenText }})</span></dd>
              </dl>
              <details class="klein">
                <summary>Warum? Begründung und Verfahren</summary>
                <ul>@for (b of k.begruendung; track $index) { <li>{{ b }}</li> }<li>Verfahren: {{ k.modell }}</li></ul>
              </details>
              @if (k.status === 'OFFEN' && darf(d)) {
                @if (aendernId() !== d.id) {
                  <div class="knoepfe">
                    <button type="button" class="btn klein primaer" (click)="typ(d, 'UEBERNOMMEN')" [disabled]="arbeitet()">Typ übernehmen</button>
                    <button type="button" class="btn klein" (click)="aendernId.set(d.id); neuerTyp = ''" [disabled]="arbeitet()">Ändern …</button>
                    <button type="button" class="btn klein" (click)="typ(d, 'ABGELEHNT')" [disabled]="arbeitet()">Ablehnen</button>
                  </div>
                } @else {
                  <form class="inline" (submit)="$event.preventDefault(); typAendern(d)" [attr.aria-label]="'Dokumenttyp ändern: ' + d.name">
                    <label [for]="'dok-neu-' + d.id">Zutreffender Typ</label>
                    <select [id]="'dok-neu-' + d.id" name="typ" [(ngModel)]="neuerTyp">
                      <option value="">Bitte wählen</option>
                      @for (t of typen(); track t[0]) { @if (t[0] !== k.typ) { <option [value]="t[0]">{{ t[1] }}</option> } }</select>
                    <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Ändern</button>
                    <button type="button" class="btn klein" (click)="aendernId.set(null)">Abbrechen</button>
                    @if (meldung()) { <span class="feldfehler" role="alert">{{ meldung() }}</span> }
                  </form>
                }
              } @else if (k.entscheidung; as e) {
                <p class="klein" [id]="'dok-entscheidung-' + d.id">{{ gross(k.statusText) }} von {{ e.von }} am {{ e.am | datum: true }}@if (k.status === 'GEAENDERT') { – stattdessen „{{ e.typName }}“ }</p>
              }
            </div>
            @if (d.angaben?.length) {
              <div class="tabelle-wrapper">
                <table class="tabelle vs-tabelle klein angaben">
                  <caption>Ausgelesene Angaben <span class="ki-marke klein-marke">KI</span>@if (d.leistungsbezug) { <span class="leise"> · nur Angaben zur Zuordnung</span> }</caption>
                  <thead><tr><th scope="col">Angabe</th><th scope="col">Wert</th><th scope="col">Fundstelle</th><th scope="col">Entscheidung</th></tr></thead>
                  <tbody>
                    @for (a of d.angaben; track a.feld) {
                      <tr [attr.data-feld]="a.feld">
                        <th scope="row">{{ a.name }}</th>
                        <td><strong>{{ a.entscheidung?.wert ?? a.wert }}</strong></td>
                        <td class="leise fundstelle" [title]="a.begruendung">{{ a.fundstelle }}</td>
                        <td>
                          @if (a.status === 'OFFEN' && c().rechte.dokumente) {
                            @if (korrekturFeld() === d.id + a.feld) {
                              <form class="inline" (submit)="$event.preventDefault(); angabeKorrigieren(d, a)" [attr.aria-label]="'Angabe korrigieren: ' + a.name">
                                <label class="sr-only" [for]="'ang-' + d.id + a.feld">Richtiger Wert für {{ a.name }}</label>
                                <input [id]="'ang-' + d.id + a.feld" name="wert" maxlength="200" [(ngModel)]="korrektur" />
                                <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                                <button type="button" class="btn klein" (click)="korrekturFeld.set(null)">Abbrechen</button>
                              </form>
                            } @else {
                              <div class="knoepfe eng">
                                <button type="button" class="btn klein primaer" (click)="angabe(d, a, 'UEBERNOMMEN')" [disabled]="arbeitet()" [attr.aria-label]="a.name + ' übernehmen'">Übernehmen</button>
                                <button type="button" class="btn klein" (click)="korrekturFeld.set(d.id + a.feld); korrektur = a.wert" [disabled]="arbeitet()" [attr.aria-label]="a.name + ' korrigieren'">Korrigieren</button>
                                <button type="button" class="btn klein" (click)="angabe(d, a, 'ABGELEHNT')" [disabled]="arbeitet()" [attr.aria-label]="a.name + ' ablehnen'">Ablehnen</button>
                              </div>
                            }
                          } @else {
                            <span>{{ gross(a.statusText) }}</span>@if (a.entscheidung; as e) { <span class="leise"> · {{ e.von }}@if (e.folge) { · {{ e.folge }} }</span> }
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else { <p class="leise klein">Keine Angaben gefunden.</p> }
            @if (d.vorgang && c().kundenId) {
              <p><a class="btn klein" [routerLink]="['/vertrieb/vorgaenge/neu']" [queryParams]="{ art: d.vorgang.art, kunde: c().kundenId, kontakt: c().id, titel: d.vorgang.titel, text: d.vorgang.text }">
                <vp-symbol name="plus" [groesse]="15" /> Vorgang mit diesen Angaben anlegen</a>
                <span class="leise klein"> Vorbelegt mit Vorgangsart und übernommenen Angaben – bitte prüfen.</span></p>
            }
          }
        </article>
      } @empty { <p class="leise klein">Keine Dokumente.</p> }
      @if (c().rechte.dokumente) {
        <div class="hochladen">
          <label for="dok-datei">Dokument hinzufügen (PDF, JPG oder PNG, bis 5 MB)</label>
          <input id="dok-datei" type="file" accept="application/pdf,image/jpeg,image/png" (change)="hochladen($event)" [disabled]="arbeitet()" />
          <p class="leise klein">Die KI liest die Textebene von PDF-Dateien und schlägt Dokumenttyp und Angaben vor. Bilder ohne Text prüfen Sie selbst.</p>
        </div>
      }
    </section>
  `,
  styles: [VS_STIL, `
    :host { display: block; }
    .fundstelle { font-style: italic; }
    h2 { display: flex; align-items: center; gap: .35rem; }
    .dokument { border-top: 1px solid var(--vp-rand); padding: .6rem 0; }
    .kopf { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .kopf h3 { font-size: .95rem; margin: 0; word-break: break-all; }
    .kopf .btn { margin-left: auto; }
    .ki { border-left: 4px solid #6b4fbb; background: #f8f5ff; border-radius: var(--vp-radius-klein); padding: .4rem .7rem; margin: .4rem 0; }
    .ki-kopf { margin: 0 0 .25rem; }
    .ki-marke { display: inline-flex; align-items: center; gap: .25rem; background: #6b4fbb; color: #fff; border-radius: 999px; padding: .05rem .5rem; font-size: .78rem; font-weight: 600; }
    .klein-marke { font-size: .7rem; padding: 0 .4rem; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: .15rem .75rem; margin: 0 0 .25rem; font-size: .875rem; }
    .werte dt { color: var(--vp-text-leise); }
    .werte dd { margin: 0; }
    .unsicher { color: #7a4a00; font-weight: 600; }
    details ul { margin: .3rem 0 .3rem 1.1rem; padding: 0; }
    .knoepfe { display: flex; flex-wrap: wrap; gap: .4rem; margin: .35rem 0; }
    .knoepfe.eng { margin: 0; gap: .25rem; }
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin: .35rem 0; }
    .inline select, .inline input { padding: .2rem .4rem; font-size: .85rem; }
    .angaben caption { text-align: left; font-weight: 600; padding: .3rem 0; }
    .angaben th[scope=row] { text-align: left; font-weight: 600; white-space: nowrap; }
    .hochladen { border-top: 1px solid var(--vp-rand); padding-top: .6rem; }
    .hochladen label { display: block; font-weight: 600; font-size: .875rem; margin-bottom: .25rem; }
    .hochladen p { margin: .25rem 0 0; }
  `],
})
export class KontaktDokumenteComponent {
  private api = inject(KundenApi);
  private ui = inject(UiService);
  readonly c = input.required<Kontaktdetail>();
  readonly arbeitet = input(false);
  readonly aktion = output<Dokumentaktion>();

  readonly aendernId = signal<string | null>(null);
  readonly korrekturFeld = signal<string | null>(null);
  readonly meldung = signal<string | null>(null);
  neuerTyp = '';
  korrektur = '';

  readonly typen = computed(() => Object.entries(this.c().dokumenttypen ?? {}));

  darf(d: Kontaktdokument) {
    return this.c().rechte.dokumente && !d.geschuetzt;
  }

  prozent(p: number) {
    return `${Math.round(p * 100)} %`;
  }

  gross(s: string) {
    return s ? s[0].toUpperCase() + s.slice(1) : s;
  }

  groesse(b: number) {
    return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  }

  async oeffnen(d: Kontaktdokument) {
    try {
      dokumentAnzeigen(d.name, await this.api.dokumentInhalt(this.c().id, d.id), d.name);
    } catch (e) {
      this.ui.fehler(fehlerAus(e).text);
    }
  }

  typ(d: Kontaktdokument, entscheidung: 'UEBERNOMMEN' | 'ABGELEHNT') {
    this.aktion.emit({ aktion: () => this.api.dokumentTyp(this.c().id, d.id, { entscheidung }),
      erfolg: entscheidung === 'UEBERNOMMEN' ? 'Der Dokumenttyp ist übernommen.' : 'Der Vorschlag zum Dokumenttyp ist abgelehnt.' });
  }

  typAendern(d: Kontaktdokument) {
    this.meldung.set(null);
    if (!this.neuerTyp) {
      this.meldung.set('Bitte wählen Sie den zutreffenden Typ.');
      document.getElementById('dok-neu-' + d.id)?.focus();
      return;
    }
    const typ = this.neuerTyp;
    this.aktion.emit({ aktion: () => this.api.dokumentTyp(this.c().id, d.id, { entscheidung: 'GEAENDERT', typ }), erfolg: 'Der Dokumenttyp ist geändert.' });
    this.aendernId.set(null);
  }

  angabe(d: Kontaktdokument, a: Dokumentangabe, entscheidung: 'UEBERNOMMEN' | 'ABGELEHNT') {
    this.aktion.emit({ aktion: () => this.api.dokumentAngabe(this.c().id, d.id, a.feld, { entscheidung }),
      erfolg: entscheidung === 'UEBERNOMMEN' ? `„${a.name}“ ist übernommen.` : `„${a.name}“ ist abgelehnt.` });
  }

  angabeKorrigieren(d: Kontaktdokument, a: Dokumentangabe) {
    const wert = this.korrektur.trim();
    this.aktion.emit({ aktion: () => this.api.dokumentAngabe(this.c().id, d.id, a.feld, { entscheidung: 'GEAENDERT', wert }), erfolg: `„${a.name}“ ist korrigiert übernommen.` });
    this.korrekturFeld.set(null);
  }

  hochladen(ev: Event) {
    const feld = ev.target as HTMLInputElement;
    const datei = feld.files?.[0];
    if (!datei) return;
    if (datei.size > 5 * 1024 * 1024) {
      this.ui.fehler(`„${datei.name}“ ist größer als 5 MB.`);
      feld.value = '';
      return;
    }
    this.aktion.emit({ aktion: () => this.api.dokumentHochladen(this.c().id, datei), erfolg: `„${datei.name}“ ist hinzugefügt.` });
    feld.value = '';
  }
}
