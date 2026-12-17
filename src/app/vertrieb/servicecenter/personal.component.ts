import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiService } from '../../core/services/ui.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { VORGANG_STIL } from '../vorgaenge/vorgang-stil';
import { Personal, Profil, SERVICECENTER_STIL, ServicecenterApi, Servicecenteruebersicht, Team } from './servicecenter-api.service';

interface Teamformular { id: string; name: string; standort: string; abteilung: string; leitungId: string; aktiv: boolean }
interface Profilformular { teamId: string; skills: Record<string, boolean>; sprachen: Record<string, boolean>; durchwahl: string }

/**
 * Teams (Standort = Servicecenter, Abteilung, Teamleitung) und Mitarbeiterprofile. Teams und Teamzuordnung pflegt die
 * CRM-Administration; Skills, Sprachen und Durchwahl auch die eigene Teamleitung. Rollen werden nur angezeigt.
 */
@Component({
  selector: 'vs-sc-personal',
  imports: [FormsModule, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    @if (p(); as p) {
      <section class="vs-box" aria-labelledby="teams-titel">
        <div class="kopf"><h2 id="teams-titel">Teams</h2>
          @if (u().rechte.teamsPflegen && !team()) { <button type="button" class="btn klein" (click)="teamNeu()"><vp-symbol name="plus" [groesse]="15" /> Team anlegen</button> }</div>
        <table class="vs-tabelle" id="teams">
          <thead><tr><th scope="col">Team</th><th scope="col">Servicecenter</th><th scope="col">Abteilung</th><th scope="col">Teamleitung</th><th scope="col" class="zahl">Mitglieder</th>
            @if (u().rechte.teamsPflegen) { <th scope="col"><span class="sr-only">Aktionen</span></th> }</tr></thead>
          <tbody>
            @for (t of p.teams; track t.id) {
              <tr [class.inaktiv]="!t.aktiv"><th scope="row">{{ t.name }}@if (!t.aktiv) { <span class="leise klein"> (aufgelöst)</span> }</th><td>{{ t.standortText }}</td><td>{{ t.abteilungText }}</td>
                <td>{{ t.leitung }}</td><td class="zahl">{{ t.mitglieder }}</td>
                @if (u().rechte.teamsPflegen) { <td><button type="button" class="btn klein" (click)="teamBearbeiten(t)" [attr.aria-label]="'Team ' + t.name + ' bearbeiten'">Bearbeiten</button></td> }</tr>
            } @empty { <tr><td colspan="6" class="leise">Es gibt noch keine Teams.</td></tr> }
          </tbody>
        </table>
        @if (team(); as tf) {
          <form class="formular-dicht teamform" (submit)="$event.preventDefault(); teamSpeichern()" [attr.aria-label]="tf.id ? 'Team bearbeiten' : 'Neues Team'">
            <h3>{{ tf.id ? 'Team bearbeiten' : 'Neues Team' }}</h3>
            <div class="vier">
              <div class="feld"><label for="tm-name">Name <span aria-hidden="true">*</span></label><input id="tm-name" name="name" maxlength="60" [(ngModel)]="tf.name" [attr.aria-invalid]="tFehler()['name'] ? true : null" /></div>
              <div class="feld"><label for="tm-standort">Servicecenter <span aria-hidden="true">*</span></label>
                <select id="tm-standort" name="standort" [(ngModel)]="tf.standort" [attr.aria-invalid]="tFehler()['standort'] ? true : null"><option value="">– bitte wählen –</option>
                  @for (s of standorte(); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
              <div class="feld"><label for="tm-abt">Abteilung <span aria-hidden="true">*</span></label>
                <select id="tm-abt" name="abteilung" [(ngModel)]="tf.abteilung" [attr.aria-invalid]="tFehler()['abteilung'] ? true : null"><option value="">– bitte wählen –</option>
                  @for (s of abteilungen(); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select></div>
              <div class="feld"><label for="tm-leitung">Teamleitung <span aria-hidden="true">*</span></label>
                <select id="tm-leitung" name="leitungId" [(ngModel)]="tf.leitungId" [attr.aria-invalid]="tFehler()['leitungId'] ? true : null"><option value="">– bitte wählen –</option>
                  @for (l of p.leitungen; track l.id) { <option [value]="l.id">{{ l.name }}</option> }</select></div>
            </div>
            @if (tf.id) { <label class="auswahl"><input type="checkbox" name="aufgeloest" [ngModel]="!tf.aktiv" (ngModelChange)="tf.aktiv = !$event" /> Team auflösen (nur ohne Mitglieder)</label> }
            @if (tMeldung()) { <div class="hinweis fehler" role="alert">{{ tMeldung() }}</div> }
            <div class="knoepfe">
              <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Speichern</button>
              <button type="button" class="btn klein" (click)="team.set(null)">Abbrechen</button>
            </div>
          </form>
        }
      </section>

      <section class="vs-box" aria-labelledby="ma-titel">
        <h2 id="ma-titel">Mitarbeitende</h2>
        <p class="leise klein">Rollen und Berechtigungen vergibt die Benutzerverwaltung; hier werden sie nur angezeigt.</p>
        <table class="vs-tabelle" id="mitarbeitende">
          <thead><tr><th scope="col">Name</th><th scope="col">Rolle</th><th scope="col">Team</th><th scope="col">Skills (Warteschlangen)</th><th scope="col">Sprachen</th><th scope="col">Durchwahl</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aktionen</span></th></tr></thead>
          <tbody>
            @for (m of p.mitarbeitende; track m.id) {
              <tr [attr.data-id]="m.id"><th scope="row">{{ m.name }}@if (m.ich) { <span class="leise klein"> (Sie)</span> }</th><td>{{ m.rolleText }}</td>
                <td>{{ m.teamName || '–' }}@if (m.standortText) { <span class="leise klein"><br />{{ m.standortText }}</span> }</td>
                <td>{{ liste(m.skills, u().kataloge.warteschlangen) }}</td><td>{{ liste(m.sprachen, u().kataloge.sprachen) }}</td><td>{{ m.durchwahl || '–' }}</td>
                <td><span class="status-punkt" [class]="'status-punkt ' + m.anwesenheit" aria-hidden="true"></span>{{ m.anwesenheitText }}</td>
                <td>@if (m.bearbeitbar) { <button type="button" class="btn klein" (click)="profilBearbeiten(m)" [attr.aria-label]="'Profil von ' + m.name + ' bearbeiten'">Bearbeiten</button> }</td></tr>
              @if (profilId() === m.id && profil(); as pf) {
                <tr class="formzeile"><td colspan="8">
                  <form class="formular-dicht" (submit)="$event.preventDefault(); profilSpeichern(m)" [attr.aria-label]="'Profil von ' + m.name">
                    <div class="vier">
                      <div class="feld"><label for="pf-team">Team</label>
                        <select id="pf-team" name="teamId" [(ngModel)]="pf.teamId" [disabled]="!u().rechte.teamsPflegen"><option value="">– ohne Team –</option>
                          @for (t of aktiveTeams(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }</select>
                        @if (!u().rechte.teamsPflegen) { <span class="leise klein">Teamwechsel über die CRM-Administration</span> }</div>
                      <fieldset class="feld"><legend>Skills</legend>
                        @for (w of warteschlangen(); track w[0]) {
                          <label class="auswahl"><input type="checkbox" [name]="'skill-' + w[0]" [(ngModel)]="pf.skills[w[0]]" [disabled]="!m.leistungsbezug && w[0] === 'LEISTUNGEN'" /> {{ w[1] }}</label>
                        }</fieldset>
                      <fieldset class="feld"><legend>Sprachen</legend>
                        @for (s of sprachen(); track s[0]) { <label class="auswahl"><input type="checkbox" [name]="'sprache-' + s[0]" [(ngModel)]="pf.sprachen[s[0]]" /> {{ s[1] }}</label> }</fieldset>
                      <div class="feld"><label for="pf-dw">Durchwahl</label><input id="pf-dw" name="durchwahl" inputmode="numeric" maxlength="20" [(ngModel)]="pf.durchwahl" [attr.aria-invalid]="pFehler()['durchwahl'] ? true : null" /></div>
                    </div>
                    @if (pMeldung()) { <div class="hinweis fehler" role="alert">{{ pMeldung() }}</div> }
                    <div class="knoepfe">
                      <button type="submit" class="btn klein primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="15" /> Profil speichern</button>
                      <button type="button" class="btn klein" (click)="profilId.set('')">Abbrechen</button>
                    </div>
                  </form>
                </td></tr>
              }
            }
          </tbody>
        </table>
      </section>
    } @else if (!fehler()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [VS_STIL, VORGANG_STIL, SERVICECENTER_STIL, `
    .kopf { display: flex; align-items: center; gap: .75rem; justify-content: space-between; }
    .kopf h2 { margin: 0 0 .5rem; font-size: 1rem; }
    .vs-box + .vs-box { margin-top: .75rem; }
    .inaktiv { color: var(--vp-text-leise); }
    .teamform { margin-top: .75rem; border-top: 1px solid var(--vp-rand); padding-top: .5rem; }
    .vier { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem .75rem; align-items: start; }
    @media (max-width: 900px) { .vier { grid-template-columns: 1fr 1fr; } }
    fieldset.feld { border: 0; padding: 0; margin: 0; }
    fieldset.feld legend { font-weight: 600; font-size: .875rem; margin-bottom: .2rem; }
    .auswahl { display: flex; gap: .35rem; align-items: center; font-weight: normal; font-size: .875rem; }
    .formzeile td { background: var(--vp-primaer-hell); }
  `],
})
export class PersonalComponent implements OnInit {
  private api = inject(ServicecenterApi);
  private ui = inject(UiService);
  readonly u = input.required<Servicecenteruebersicht>();

  readonly p = signal<Personal | null>(null);
  readonly fehler = signal('');
  readonly arbeitet = signal(false);
  readonly team = signal<Teamformular | null>(null);
  readonly tFehler = signal<Record<string, string>>({});
  readonly tMeldung = signal('');
  readonly profilId = signal('');
  readonly profil = signal<Profilformular | null>(null);
  readonly pFehler = signal<Record<string, string>>({});
  readonly pMeldung = signal('');

  readonly standorte = computed(() => Object.entries(this.u().kataloge.standorte));
  readonly abteilungen = computed(() => Object.entries(this.u().kataloge.abteilungen));
  readonly warteschlangen = computed(() => Object.entries(this.u().kataloge.warteschlangen));
  readonly sprachen = computed(() => Object.entries(this.u().kataloge.sprachen));
  readonly aktiveTeams = computed(() => (this.p()?.teams ?? []).filter(t => t.aktiv));

  ngOnInit() { this.laden(); }

  async laden() {
    try {
      this.p.set(await this.api.personal());
      this.fehler.set('');
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }

  liste(codes: string[], katalog: Record<string, string>): string {
    return codes.length ? codes.map(c => katalog[c] ?? c).join(', ') : '–';
  }

  teamNeu() {
    this.tFehler.set({}); this.tMeldung.set('');
    this.team.set({ id: '', name: '', standort: '', abteilung: '', leitungId: '', aktiv: true });
  }

  teamBearbeiten(t: Team) {
    this.tFehler.set({}); this.tMeldung.set('');
    this.team.set({ id: t.id, name: t.name, standort: t.standort, abteilung: t.abteilung, leitungId: t.leitungId, aktiv: t.aktiv });
  }

  async teamSpeichern() {
    const t = this.team();
    if (!t) return;
    this.arbeitet.set(true);
    try {
      const d = { name: t.name, standort: t.standort, abteilung: t.abteilung, leitungId: t.leitungId, aktiv: t.aktiv };
      this.p.set(t.id ? await this.api.teamAendern(t.id, d) : await this.api.teamAnlegen(d));
      this.ui.erfolg(t.id ? 'Das Team ist gespeichert.' : `Das Team „${t.name}“ ist angelegt.`);
      this.team.set(null);
    } catch (e) {
      const f = fehlerAus(e);
      this.tFehler.set(f.felder);
      this.tMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }

  profilBearbeiten(m: Profil) {
    this.pFehler.set({}); this.pMeldung.set('');
    const skills: Record<string, boolean> = {}, sprachen: Record<string, boolean> = {};
    for (const s of m.skills) skills[s] = true;
    for (const s of m.sprachen) sprachen[s] = true;
    this.profil.set({ teamId: m.teamId, skills, sprachen, durchwahl: m.durchwahl });
    this.profilId.set(m.id);
  }

  async profilSpeichern(m: Profil) {
    const pf = this.profil();
    if (!pf) return;
    this.arbeitet.set(true);
    try {
      const d: { teamId?: string; skills: string[]; sprachen: string[]; durchwahl: string } = {
        skills: Object.keys(pf.skills).filter(k => pf.skills[k]), sprachen: Object.keys(pf.sprachen).filter(k => pf.sprachen[k]), durchwahl: pf.durchwahl };
      if (this.u().rechte.teamsPflegen) d.teamId = pf.teamId;
      this.p.set(await this.api.profilAendern(m.id, d));
      this.ui.erfolg(`Das Profil von ${m.name} ist gespeichert.`);
      this.profilId.set('');
    } catch (e) {
      const f = fehlerAus(e);
      this.pFehler.set(f.felder);
      this.pMeldung.set(f.text);
    } finally {
      this.arbeitet.set(false);
    }
  }
}
