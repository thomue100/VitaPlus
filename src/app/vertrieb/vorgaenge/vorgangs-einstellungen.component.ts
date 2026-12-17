import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiService } from '../../core/services/ui.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { Eskalationsregel, Konfiguration, VorgaengeApi, Vorgangsart, Workflowschritt } from './vorgaenge-api.service';
import { VORGANG_STIL } from './vorgang-stil';

type Bereich = 'arten' | 'workflows' | 'regeln';

/**
 * Konfiguration des Vorgangsmanagements durch die CRM-Administration: Vorgangsarten (erweiterbar, deaktivierbar), Workflows
 * (Schritte mit Art und „überspringbar“) und Eskalationsregeln. Jede Änderung steht im Revisionsprotokoll.
 */
@Component({
  selector: 'vs-vorgangs-einstellungen',
  imports: [FormsModule, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Vorgangsmanagement einrichten</h1>
      <span class="leise klein">Vorgangsarten, Workflows und Eskalationsregeln</span>
    </div>
    <div class="ansichten" role="group" aria-label="Bereiche">
      @for (b of bereiche; track b[0]) {
        <button type="button" [attr.aria-pressed]="bereich() === b[0]"
          (click)="bereich.set(b[0]); abbrechen()">{{ b[1] }}</button>
      }
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }

    @if (k(); as k) {
      @switch (bereich()) {
        @case ('arten') {
          <section aria-label="Vorgangsarten">
            <div class="tabelle-wrapper vs-box" style="padding:0">
              <table class="tabelle vs-tabelle">
                <caption class="sr-only">Vorgangsarten</caption>
                <thead><tr><th scope="col">Bezeichnung</th><th scope="col">Abteilung</th><th scope="col">Workflow</th><th scope="col">Frist</th>
                  <th scope="col">Leistungsbezug</th><th scope="col">Vorgänge</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
                <tbody>
                  @for (a of k.arten; track a.code) {
                    <tr [class.leise]="!a.aktiv">
                      <td><strong>{{ a.name }}</strong><br /><span class="leise klein">{{ a.code }}@if (a.rechtsgrundlage) { · {{ a.rechtsgrundlage }} }</span></td>
                      <td>{{ k.abteilungen[a.abteilung] ?? a.abteilung }}</td>
                      <td>{{ workflowName(a.workflow) }}</td>
                      <td class="nowrap">{{ a.fristArbeitstage }} Arbeitstage</td>
                      <td>{{ a.leistungsbezug ? 'ja' : 'nein' }}</td>
                      <td>{{ a.vorgaenge ?? 0 }}</td>
                      <td>{{ a.aktiv ? 'aktiv' : 'inaktiv' }}</td>
                      <td><button type="button" class="btn klein link" (click)="artBearbeiten(a)">Bearbeiten: {{ a.name }}</button></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (!art) { <button type="button" class="btn klein primaer abstand" (click)="artBearbeiten(null)"><vp-symbol name="plus" [groesse]="15" /> Vorgangsart hinzufügen</button> }
            @else {
              <form class="vs-box formular-dicht abstand" (submit)="$event.preventDefault(); artSpeichern()" aria-labelledby="ea-titel">
                <h2 id="ea-titel">{{ artNeu ? 'Neue Vorgangsart' : 'Vorgangsart „' + art.name + '“ bearbeiten' }}</h2>
                <div class="drei">
                  <div class="feld"><label for="ea-code">Code</label>
                    <input id="ea-code" name="code" [(ngModel)]="art.code" [readonly]="!artNeu" aria-describedby="ea-code-h" [attr.aria-invalid]="f()['code'] ? true : null" />
                    <span id="ea-code-h" class="leise klein">Großbuchstaben, Ziffern, Unterstrich; später nicht änderbar</span>
                    @if (f()['code']) { <span class="feldfehler">{{ f()['code'] }}</span> }</div>
                  <div class="feld"><label for="ea-name">Bezeichnung</label>
                    <input id="ea-name" name="name" [(ngModel)]="art.name" maxlength="60" [attr.aria-invalid]="f()['name'] ? true : null" />
                    @if (f()['name']) { <span class="feldfehler">{{ f()['name'] }}</span> }</div>
                  <div class="feld"><label for="ea-frist">Frist in Arbeitstagen</label>
                    <input id="ea-frist" name="frist" type="number" min="1" [max]="k.grenzen.fristArbeitstage" [(ngModel)]="art.fristArbeitstage" [attr.aria-invalid]="f()['fristArbeitstage'] ? true : null" />
                    @if (f()['fristArbeitstage']) { <span class="feldfehler">{{ f()['fristArbeitstage'] }}</span> }</div>
                </div>
                <div class="drei">
                  <div class="feld"><label for="ea-abt">Abteilung</label>
                    <select id="ea-abt" name="abteilung" [(ngModel)]="art.abteilung">@for (x of abtListe(); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select></div>
                  <div class="feld"><label for="ea-wf">Workflow</label>
                    <select id="ea-wf" name="workflow" [(ngModel)]="art.workflow">@for (w of k.workflows; track w.code) { <option [value]="w.code">{{ w.name }}</option> }</select></div>
                  <div class="feld"><label for="ea-recht">Rechtsgrundlage (Hinweis)</label>
                    <input id="ea-recht" name="rechtsgrundlage" [(ngModel)]="art.rechtsgrundlage" maxlength="300" /></div>
                </div>
                <label class="auswahl"><input type="checkbox" name="leistung" [(ngModel)]="art.leistungsbezug" /> Mit Leistungsbezug (nicht für das Servicecenter)</label>
                <label class="auswahl"><input type="checkbox" name="aktiv" [(ngModel)]="art.aktiv" /> Aktiv (für neue Vorgänge wählbar)</label>
                <div class="knoepfe"><button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                  <button type="button" class="btn klein" (click)="abbrechen()">Abbrechen</button></div>
              </form>
            }
          </section>
        }

        @case ('workflows') {
          <section aria-label="Workflows">
            <div class="wf-liste">
              @for (w of k.workflows; track w.code) {
                <article class="vs-box">
                  <h2>{{ w.name }} <span class="leise klein">· {{ w.code }} · {{ w.arten ?? 0 }} Vorgangsart(en)</span></h2>
                  <ol class="wf">
                    @for (s of w.schritte; track s.code) {
                      <li><strong>{{ s.name }}</strong> <span class="leise klein">{{ k.schritttypen[s.typ] }}@if (s.optional) { · überspringbar }@if (s.offeneVorgaenge) { · {{ s.offeneVorgaenge }} offen }</span></li>
                    }
                  </ol>
                  <button type="button" class="btn klein link" (click)="wfBearbeiten(w.code)">Workflow bearbeiten: {{ w.name }}</button>
                </article>
              }
            </div>
            @if (!wf) { <button type="button" class="btn klein primaer abstand" (click)="wfBearbeiten(null)"><vp-symbol name="plus" [groesse]="15" /> Workflow hinzufügen</button> }
            @else {
              <form class="vs-box formular-dicht abstand" (submit)="$event.preventDefault(); wfSpeichern()" aria-labelledby="ew-titel">
                <h2 id="ew-titel">{{ wfNeu ? 'Neuer Workflow' : 'Workflow „' + wf.name + '“ bearbeiten' }}</h2>
                <div class="zwei">
                  <div class="feld"><label for="ew-code">Code</label>
                    <input id="ew-code" name="code" [(ngModel)]="wf.code" [readonly]="!wfNeu" [attr.aria-invalid]="f()['code'] ? true : null" />
                    @if (f()['code']) { <span class="feldfehler">{{ f()['code'] }}</span> }</div>
                  <div class="feld"><label for="ew-name">Bezeichnung</label>
                    <input id="ew-name" name="name" [(ngModel)]="wf.name" maxlength="60" [attr.aria-invalid]="f()['name'] ? true : null" />
                    @if (f()['name']) { <span class="feldfehler">{{ f()['name'] }}</span> }</div>
                </div>
                <table class="tabelle vs-tabelle">
                  <caption>Schritte in Reihenfolge – der erste ist der Eingang, der letzte der Abschluss</caption>
                  <thead><tr><th scope="col">Nr.</th><th scope="col">Code</th><th scope="col">Bezeichnung</th><th scope="col">Art</th><th scope="col">Überspringbar</th><th scope="col"><span class="sr-only">Reihenfolge</span></th></tr></thead>
                  <tbody>
                    @for (s of wf.schritte; track $index; let i = $index) {
                      <tr>
                        <td>{{ i + 1 }}</td>
                        <td><label class="sr-only" [for]="'ew-sc-' + i">Code Schritt {{ i + 1 }}</label>
                          <input [id]="'ew-sc-' + i" [name]="'sc' + i" [(ngModel)]="s.code" [attr.aria-invalid]="f()['schritte.' + i + '.code'] ? true : null" /></td>
                        <td><label class="sr-only" [for]="'ew-sn-' + i">Bezeichnung Schritt {{ i + 1 }}</label>
                          <input [id]="'ew-sn-' + i" [name]="'sn' + i" [(ngModel)]="s.name" maxlength="60" [attr.aria-invalid]="f()['schritte.' + i + '.name'] ? true : null" /></td>
                        <td><label class="sr-only" [for]="'ew-st-' + i">Art Schritt {{ i + 1 }}</label>
                          <select [id]="'ew-st-' + i" [name]="'st' + i" [(ngModel)]="s.typ" [attr.aria-invalid]="f()['schritte.' + i + '.typ'] ? true : null">
                            @for (t of typListe(); track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select></td>
                        <td><input type="checkbox" [name]="'so' + i" [(ngModel)]="s.optional" [attr.aria-label]="'Schritt ' + (i + 1) + ' überspringbar'" /></td>
                        <td class="nowrap">
                          <button type="button" class="btn klein" (click)="verschieben(i, -1)" [disabled]="i === 0" [attr.aria-label]="'Schritt ' + (i + 1) + ' nach oben'">↑</button>
                          <button type="button" class="btn klein" (click)="verschieben(i, 1)" [disabled]="i === wf.schritte.length - 1" [attr.aria-label]="'Schritt ' + (i + 1) + ' nach unten'">↓</button>
                          <button type="button" class="btn klein" (click)="wf.schritte.splice(i, 1)" [disabled]="wf.schritte.length <= k.grenzen.schritteMin" [attr.aria-label]="'Schritt ' + (i + 1) + ' entfernen'">×</button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                @if (wfFehler()) { <div class="feldfehler" role="alert">{{ wfFehler() }}</div> }
                <div class="knoepfe">
                  <button type="button" class="btn klein" (click)="schrittNeu()" [disabled]="wf.schritte.length >= k.grenzen.schritteMax">Schritt einfügen (vor dem Abschluss)</button>
                  <button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                  <button type="button" class="btn klein" (click)="abbrechen()">Abbrechen</button>
                </div>
              </form>
            }
          </section>
        }

        @case ('regeln') {
          <section aria-label="Eskalationsregeln">
            <p class="leise klein">Die Regeln werden bei jedem Aufruf der Vorgänge geprüft; jede Regel greift je Vorgang einmal (nach einer Wiedereröffnung erneut).
              Stufe 0 ist ein Hinweis an die zuständige Person, Stufe 1 und 2 erscheinen bei der Teamleitung.</p>
            <div class="tabelle-wrapper vs-box" style="padding:0">
              <table class="tabelle vs-tabelle">
                <caption class="sr-only">Eskalationsregeln</caption>
                <thead><tr><th scope="col">Regel</th><th scope="col">Bedingung</th><th scope="col">Stufe</th><th scope="col">Gilt für</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
                <tbody>
                  @for (r of k.regeln; track r.id) {
                    <tr [class.leise]="!r.aktiv">
                      <td><strong>{{ r.name }}</strong></td>
                      <td>{{ bedingung(r) }}</td>
                      <td>{{ k.stufen[r.stufe] }}@if (r.prioritaetErhoehen) { <br /><span class="leise klein">erhöht die Priorität</span> }</td>
                      <td>{{ r.arten.length ? artNamen(r.arten) : 'alle Arten' }}@if (r.prioritaetAb) { <br /><span class="leise klein">ab Priorität {{ k.prioritaeten[r.prioritaetAb] }}</span> }</td>
                      <td>{{ r.aktiv ? 'aktiv' : 'inaktiv' }}</td>
                      <td class="nowrap"><button type="button" class="btn klein link" (click)="regelBearbeiten(r)">Bearbeiten: {{ r.name }}</button>
                        <button type="button" class="btn klein link" (click)="regelLoeschen(r)">Löschen: {{ r.name }}</button></td>
                    </tr>
                  } @empty { <tr><td colspan="6" class="leise">Keine Regeln – es wird nichts eskaliert.</td></tr> }
                </tbody>
              </table>
            </div>
            @if (!regel) { <button type="button" class="btn klein primaer abstand" (click)="regelBearbeiten(null)"><vp-symbol name="plus" [groesse]="15" /> Regel hinzufügen</button> }
            @else {
              <form class="vs-box formular-dicht abstand" (submit)="$event.preventDefault(); regelSpeichern()" aria-labelledby="er-titel">
                <h2 id="er-titel">{{ regel.id ? 'Regel „' + regel.name + '“ bearbeiten' : 'Neue Eskalationsregel' }}</h2>
                <div class="zwei">
                  <div class="feld"><label for="er-name">Bezeichnung</label>
                    <input id="er-name" name="name" [(ngModel)]="regel.name" maxlength="60" [attr.aria-invalid]="f()['name'] ? true : null" />
                    @if (f()['name']) { <span class="feldfehler">{{ f()['name'] }}</span> }</div>
                  <div class="feld"><label for="er-bed">Bedingung</label>
                    <select id="er-bed" name="bedingung" [(ngModel)]="regel.bedingung">@for (b of bedListe(); track b[0]) { <option [value]="b[0]">{{ b[1] }}</option> }</select></div>
                </div>
                <div class="drei">
                  <div class="feld"><label for="er-wert">Wert ({{ k.einheiten[regel.bedingung!] }})</label>
                    <input id="er-wert" name="wert" type="number" min="0" [(ngModel)]="regel.wert" [attr.aria-invalid]="f()['wert'] ? true : null" />
                    @if (f()['wert']) { <span class="feldfehler">{{ f()['wert'] }}</span> }</div>
                  <div class="feld"><label for="er-stufe">Stufe</label>
                    <select id="er-stufe" name="stufe" [(ngModel)]="regel.stufe" [attr.aria-invalid]="f()['stufe'] ? true : null">
                      @for (s of stufenListe(); track s[0]) { <option [ngValue]="+s[0]">{{ s[0] }} – {{ s[1] }}</option> }</select>
                    @if (f()['stufe']) { <span class="feldfehler">{{ f()['stufe'] }}</span> }</div>
                  <div class="feld"><label for="er-ab">Nur ab Priorität</label>
                    <select id="er-ab" name="ab" [(ngModel)]="regel.prioritaetAb"><option value="">jede</option>
                      @for (p of prioListe(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }</select></div>
                </div>
                <fieldset class="arten-wahl"><legend>Gilt für Vorgangsarten (keine Auswahl = alle)</legend>
                  @for (a of k.arten; track a.code) {
                    <label class="auswahl"><input type="checkbox" [checked]="regel.arten!.includes(a.code)" (change)="artUmschalten(a.code)" /> {{ a.name }}</label>
                  }
                </fieldset>
                <label class="auswahl"><input type="checkbox" name="erhoehen" [(ngModel)]="regel.prioritaetErhoehen" /> Priorität um eine Stufe erhöhen (nur Stufe 1 und 2)</label>
                @if (f()['prioritaetErhoehen']) { <span class="feldfehler">{{ f()['prioritaetErhoehen'] }}</span> }
                <label class="auswahl"><input type="checkbox" name="aktiv" [(ngModel)]="regel.aktiv" /> Aktiv</label>
                <div class="knoepfe"><button type="submit" class="btn klein primaer" [disabled]="arbeitet()">Speichern</button>
                  <button type="button" class="btn klein" (click)="abbrechen()">Abbrechen</button></div>
              </form>
            }
          </section>
        }
      }
    } @else if (!fehler()) { <p class="leise" role="status">Wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .ansichten { display: flex; gap: .25rem; border-bottom: 1px solid var(--vp-rand); margin-bottom: .75rem; }
    .ansichten button { background: none; border: 1px solid transparent; border-bottom: none; padding: .4rem .75rem; border-radius: var(--vp-radius-klein) var(--vp-radius-klein) 0 0;
      color: var(--vp-text-leise); cursor: pointer; font: inherit; }
    .ansichten button[aria-pressed=true] { background: var(--vp-flaeche); border-color: var(--vp-rand); color: var(--vp-text); font-weight: 600; margin-bottom: -1px; }
    .abstand { margin-top: .75rem; }
    .wf-liste { display: grid; grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr)); gap: .75rem; }
    .wf { margin: 0 0 .4rem 1.1rem; padding: 0; font-size: .875rem; }
    .wf li { padding: .1rem 0; }
    .vs-tabelle input, .vs-tabelle select { padding: .2rem .35rem; font-size: .85rem; width: 100%; }
    .arten-wahl { display: flex; flex-wrap: wrap; gap: .2rem 1rem; border: 0; padding: 0; margin: 0 0 .5rem; }
    .arten-wahl legend { font-size: .8rem; font-weight: 600; color: var(--vp-text-leise); margin-bottom: .2rem; }
    .auswahl { display: flex; gap: .35rem; align-items: center; margin-bottom: .35rem; }
    tr.leise td { color: var(--vp-text-leise); }
  `],
})
export class VorgangsEinstellungenComponent implements OnInit {
  private api = inject(VorgaengeApi);
  private ui = inject(UiService);

  readonly bereiche: [Bereich, string][] = [['arten', 'Vorgangsarten'], ['workflows', 'Workflows'], ['regeln', 'Eskalationsregeln']];
  readonly bereich = signal<Bereich>('arten');
  readonly k = signal<Konfiguration | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly wfFehler = signal<string | null>(null);
  readonly arbeitet = signal(false);

  art: Vorgangsart | null = null;
  artNeu = false;
  wf: { code: string; name: string; schritte: Workflowschritt[] } | null = null;
  wfNeu = false;
  regel: Partial<Eskalationsregel> | null = null;

  readonly abtListe = computed(() => Object.entries(this.k()?.abteilungen ?? {}));
  readonly typListe = computed(() => Object.entries(this.k()?.schritttypen ?? {}));
  readonly bedListe = computed(() => Object.entries(this.k()?.bedingungen ?? {}));
  readonly stufenListe = computed(() => Object.entries(this.k()?.stufen ?? {}).sort((a, b) => +a[0] - +b[0]));
  readonly prioListe = computed(() => Object.entries(this.k()?.prioritaeten ?? {}));

  ngOnInit() {
    this.api.konfiguration().then(k => this.k.set(k)).catch(e => this.fehler.set(fehlerAus(e).text));
  }

  workflowName(code: string) {
    return this.k()?.workflows.find(w => w.code === code)?.name ?? code;
  }

  artNamen(codes: string[]) {
    return codes.map(c => this.k()?.arten.find(a => a.code === c)?.name ?? c).join(', ');
  }

  bedingung(r: Eskalationsregel) {
    return (this.k()?.bedingungen[r.bedingung] ?? r.bedingung).replace('…', String(r.wert));
  }

  abbrechen() {
    this.art = null;
    this.wf = null;
    this.regel = null;
    this.f.set({});
    this.wfFehler.set(null);
  }

  private async speichern(aufruf: () => Promise<Konfiguration>, erfolg: string) {
    this.f.set({});
    this.wfFehler.set(null);
    this.arbeitet.set(true);
    try {
      this.k.set(await aufruf());
      this.abbrechen();
      this.ui.erfolg(erfolg);
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      if (x.feld?.startsWith('schritte') || x.feld === undefined) this.wfFehler.set(x.text);
      this.ui.fehler(x.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  artBearbeiten(a: Vorgangsart | null) {
    this.abbrechen();
    this.artNeu = !a;
    this.art = a ? { ...a } : { code: '', name: '', abteilung: 'KUNDENBERATUNG', workflow: 'STANDARD', fristArbeitstage: 10, leistungsbezug: false, aktiv: true, rechtsgrundlage: '' };
  }

  artSpeichern() {
    const a = this.art!;
    this.speichern(() => this.api.artSpeichern(a.code.trim().toUpperCase(), a), `Vorgangsart „${a.name}“ gespeichert.`);
  }

  wfBearbeiten(code: string | null) {
    this.abbrechen();
    this.wfNeu = !code;
    const w = this.k()?.workflows.find(x => x.code === code);
    this.wf = w ? { code: w.code, name: w.name, schritte: w.schritte.map(s => ({ code: s.code, name: s.name, typ: s.typ, optional: s.optional })) }
      : { code: '', name: '', schritte: [{ code: 'EINGANG', name: 'Eingang', typ: 'START', optional: false }, { code: 'BEARBEITUNG', name: 'Bearbeitung', typ: 'BEARBEITUNG', optional: false },
        { code: 'ABGESCHLOSSEN', name: 'Abschluss', typ: 'ABSCHLUSS', optional: false }] };
  }

  schrittNeu() {
    const s = this.wf!.schritte;
    s.splice(s.length - 1, 0, { code: '', name: '', typ: 'BEARBEITUNG', optional: false });
  }

  verschieben(i: number, um: number) {
    const s = this.wf!.schritte;
    [s[i], s[i + um]] = [s[i + um], s[i]];
  }

  wfSpeichern() {
    const w = this.wf!;
    const schritte = w.schritte.map(s => ({ ...s, code: s.code.trim().toUpperCase() }));
    this.speichern(() => this.api.workflowSpeichern(w.code.trim().toUpperCase(), { name: w.name, schritte }), `Workflow „${w.name}“ gespeichert.`);
  }

  regelBearbeiten(r: Eskalationsregel | null) {
    this.abbrechen();
    this.regel = r ? { ...r, arten: [...r.arten], prioritaetAb: r.prioritaetAb ?? '' }
      : { name: '', bedingung: 'FRIST_UEBERSCHRITTEN', wert: 1, stufe: 1, prioritaetErhoehen: false, prioritaetAb: '', arten: [], aktiv: true };
  }

  artUmschalten(code: string) {
    const l = this.regel!.arten!;
    const i = l.indexOf(code);
    if (i >= 0) l.splice(i, 1); else l.push(code);
  }

  regelSpeichern() {
    const r = this.regel!;
    this.speichern(() => this.api.regelSpeichern(r.id ?? null, r), `Regel „${r.name}“ gespeichert.`);
  }

  async regelLoeschen(r: Eskalationsregel) {
    if (!await this.ui.bestaetigen('Regel löschen', `Die Eskalationsregel „${r.name}“ wird gelöscht. Bereits ausgelöste Eskalationen bleiben erhalten.`, { bestaetigen: 'Löschen', gefaehrlich: true })) return;
    this.speichern(() => this.api.regelLoeschen(r.id), `Regel „${r.name}“ gelöscht.`);
  }
}
