import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ModalDirective } from '../shared/modal.directive';
import { SymbolComponent } from '../shared/symbol.component';
import { AmpelComponent, fehlerAus, VS_STIL } from './vertrieb-bausteine';
import { Lead, LeadStatus, STATUS_REIHE, VertriebApi, Vertriebskataloge } from './vertrieb-api.service';

/** Nächster Schritt, den der Vertrieb von Hand gehen kann (die übrigen entstehen über Antrag bzw. automatisch). */
const NAECHSTER: Partial<Record<LeadStatus, LeadStatus>> = { NEU: 'KONTAKTIERT', KONTAKTIERT: 'QUALIFIZIERT' };

/** Pipeline-Board: Spalten je Status, Karten per Ziehen oder Knopf verschieben. */
@Component({
  selector: 'vs-pipeline',
  imports: [FormsModule, RouterLink, SymbolComponent, AmpelComponent, ModalDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Pipeline</h1>
      <span class="leise klein">{{ gefiltert().length }} Leads · Karten ziehen oder über „Weiter“ verschieben</span>
    </div>
    <form class="vs-filter" (submit)="$event.preventDefault()" aria-label="Pipeline filtern">
      <div class="feld"><label for="p-suche">Suche</label><input id="p-suche" name="suche" type="search" [(ngModel)]="suche" placeholder="Name, Nummer, Ort" /></div>
      <div class="feld"><label for="p-quelle">Quelle</label>
        <select id="p-quelle" name="quelle" [(ngModel)]="quelle"><option value="">Alle</option>
          @for (q of quellen(); track q[0]) { <option [value]="q[0]">{{ q[1] }}</option> }</select></div>
      @if (personen().length > 1) {
        <div class="feld"><label for="p-zust">Zuständig</label>
          <select id="p-zust" name="zust" [(ngModel)]="zustaendig"><option value="">Alle</option><option value="ohne">Niemand zugeordnet</option>
            @for (p of personen(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></div>
      }
    </form>
    @if (meldung(); as m) { <div class="hinweis" [class.fehler]="m.fehler" [class.erfolg]="!m.fehler" role="alert">{{ m.text }}</div> }
    @if (laedt()) { <p class="leise">Pipeline wird geladen …</p> }
    <div class="board" role="list" aria-label="Spalten der Pipeline">
      @for (s of spalten; track s) {
        <section class="spalte" [class.ziel]="ueber() === s" role="listitem" [attr.aria-labelledby]="'sp-' + s"
                 (dragover)="ueberSpalte($event, s)" (dragleave)="ueber.set(null)" (drop)="fallen($event, s)">
          <h2 [id]="'sp-' + s" [class]="'kopf ' + s">{{ kat()?.status?.[s] }} <span class="anzahl">{{ jeStatus()[s].length }}</span></h2>
          <ul class="karten">
            @for (l of jeStatus()[s]; track l.id) {
              <li class="karte-lead" draggable="true" (dragstart)="ziehen($event, l)" (dragend)="gezogen.set(null)" [class.zieht]="gezogen()?.id === l.id">
                <div class="zeile1"><a [routerLink]="['/vertrieb/leads', l.id]" class="name">{{ l.vorname }} {{ l.nachname }}</a><span class="nr">{{ l.nummer }}</span></div>
                <div class="zeile2 leise">{{ kat()?.quellen?.[l.quelle] }}@if (l.ort) { · {{ l.ort }} }</div>
                <div class="zeile3">
                  <span class="leise">{{ l.zustaendigName ?? 'nicht zugeordnet' }}</span>
                  @if (l.wiedervorlage) { <vs-ampel [ampel]="l.ampel" [datum]="l.wiedervorlage.datum" /> }
                </div>
                @if (!l.kontaktErlaubt && offen(l)) { <div class="warn-einwilligung"><vp-symbol name="shield-alert" [groesse]="13" /> Keine Einwilligung – Kontakt gesperrt</div> }
                @if (l.status === 'VERLOREN' && l.verlustgrund) { <div class="leise klein">{{ kat()?.verlustgruende?.[l.verlustgrund] }}</div> }
                @if (l.status === 'ANTRAG_LAEUFT' && l.vorgangsnummer) { <div class="leise klein">Antrag {{ l.vorgangsnummer }}</div> }
                @if (offen(l)) {
                  <div class="aktionen-karte">
                    @if (naechster(l); as n) {
                      <button type="button" class="btn klein" (click)="verschieben(l, n)" [attr.aria-label]="'Lead ' + l.nummer + ' auf ' + kat()?.status?.[n] + ' setzen'">Weiter: {{ kat()?.status?.[n] }}</button>
                    }
                    <button type="button" class="btn link klein" (click)="verlorenFragen(l)" [attr.aria-label]="'Lead ' + l.nummer + ' als verloren markieren'">Verloren</button>
                  </div>
                }
              </li>
            } @empty { <li class="leer leise klein">Keine Leads</li> }
          </ul>
        </section>
      }
    </div>

    @if (verlust(); as l) {
      <dialog vpModal class="dialog" (vpAbbrechen)="verlust.set(null)" aria-labelledby="verl-titel">
        <h2 id="verl-titel">Lead {{ l.nummer }} als verloren markieren</h2>
        <p class="leise">{{ l.vorname }} {{ l.nachname }}</p>
        <div class="feld"><label for="v-grund" class="pflicht">Verlustgrund</label>
          <select id="v-grund" [(ngModel)]="grund" name="grund" autofocus>
            <option value="">Bitte wählen</option>
            @for (g of verlustgruende(); track g[0]) { <option [value]="g[0]">{{ g[1] }}</option> }
          </select></div>
        <div class="feld mt"><label for="v-text" [class.pflicht]="grund === 'SONSTIGES'">Erläuterung</label><input id="v-text" [(ngModel)]="grundText" name="grundText" /></div>
        @if (dialogFehler()) { <p class="hinweis fehler" role="alert">{{ dialogFehler() }}</p> }
        <div class="aktionen mt"><button type="button" class="btn primaer" (click)="verlorenSetzen(l)">Als verloren markieren</button><button type="button" class="btn" (click)="verlust.set(null)">Abbrechen</button></div>
      </dialog>
    }
  `,
  styles: [VS_STIL, `
    .board { display: grid; grid-template-columns: repeat(6, minmax(190px, 1fr)); gap: .6rem; overflow-x: auto; align-items: start; }
    .spalte { background: #f7f9f9; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius); min-height: 12rem; }
    .spalte.ziel { border-color: var(--vp-primaer); background: var(--vp-primaer-hell); }
    .kopf { font-size: .85rem; margin: 0; padding: .45rem .6rem; border-bottom: 3px solid; display: flex; justify-content: space-between; text-transform: uppercase; letter-spacing: .04em; }
    .kopf.NEU { border-color: #8aa4b4; } .kopf.KONTAKTIERT { border-color: var(--vp-info); } .kopf.QUALIFIZIERT { border-color: var(--vp-primaer); }
    .kopf.ANTRAG_LAEUFT { border-color: var(--vp-akzent); } .kopf.GEWONNEN { border-color: var(--vp-erfolg); } .kopf.VERLOREN { border-color: #9a9a9a; }
    .anzahl { background: #fff; border: 1px solid var(--vp-rand); border-radius: 999px; padding: 0 .45rem; font-size: .78rem; letter-spacing: 0; }
    .karten { list-style: none; margin: 0; padding: .4rem; display: grid; gap: .4rem; }
    .karte-lead { background: #fff; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .4rem .5rem; font-size: .8125rem; cursor: grab; display: grid; gap: .15rem; }
    .karte-lead:hover { border-color: var(--vp-primaer); }
    .karte-lead.zieht { opacity: .45; }
    .zeile1 { display: flex; justify-content: space-between; gap: .3rem; align-items: baseline; }
    .name { font-weight: 600; color: var(--vp-text); text-decoration: none; }
    .name:hover { text-decoration: underline; color: var(--vp-primaer); }
    .nr { font-size: .72rem; color: var(--vp-text-leise); }
    .zeile3 { display: flex; justify-content: space-between; gap: .3rem; align-items: center; }
    .aktionen-karte { display: flex; gap: .25rem; align-items: center; margin-top: .15rem; }
    .aktionen-karte .btn.klein { padding: .1rem .45rem; font-size: .75rem; }
    .leer { padding: .3rem .2rem; }
  `],
})
export class PipelineComponent implements OnInit {
  private api = inject(VertriebApi);
  readonly spalten = STATUS_REIHE;
  readonly kat = signal<Vertriebskataloge | null>(null);
  readonly leads = signal<Lead[]>([]);
  readonly laedt = signal(true);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly gezogen = signal<Lead | null>(null);
  readonly ueber = signal<LeadStatus | null>(null);
  readonly verlust = signal<Lead | null>(null);
  readonly dialogFehler = signal<string | null>(null);
  readonly suche = signal('');
  readonly quelle = signal('');
  readonly zustaendig = signal('');
  grund = '';
  grundText = '';

  readonly quellen = computed(() => Object.entries(this.kat()?.quellen ?? {}));
  readonly personen = computed(() => this.kat()?.mitarbeitende ?? []);
  readonly verlustgruende = computed(() => Object.entries(this.kat()?.verlustgruende ?? {}).filter(([k]) => !this.kat()?.automatischeVerlustgruende.includes(k)));
  readonly gefiltert = computed(() => {
    const s = this.suche().trim().toLowerCase();
    return this.leads().filter(l => (!this.quelle() || l.quelle === this.quelle())
      && (!this.zustaendig() || (this.zustaendig() === 'ohne' ? !l.zustaendigId : l.zustaendigId === this.zustaendig()))
      && (!s || [l.vorname + ' ' + l.nachname, l.nummer, l.ort ?? '', l.email ?? ''].some(x => x.toLowerCase().includes(s))));
  });
  readonly jeStatus = computed(() => {
    const m = Object.fromEntries(STATUS_REIHE.map(s => [s, [] as Lead[]])) as Record<LeadStatus, Lead[]>;
    for (const l of this.gefiltert()) m[l.status].push(l);
    // Offene Spalten: überfällige Wiedervorlagen zuerst
    const rang = (l: Lead) => (l.ampel === 'ROT' ? 0 : l.ampel === 'GELB' ? 1 : 2);
    for (const s of ['NEU', 'KONTAKTIERT', 'QUALIFIZIERT', 'ANTRAG_LAEUFT'] as LeadStatus[]) m[s].sort((a, b) => rang(a) - rang(b));
    return m;
  });

  async ngOnInit() {
    try {
      const [k, l] = await Promise.all([this.api.kataloge(), this.api.leads()]);
      this.kat.set(k);
      this.leads.set(l);
    } catch (e) {
      this.meldung.set({ text: fehlerAus(e).text, fehler: true });
    } finally {
      this.laedt.set(false);
    }
  }

  offen(l: Lead) { return !['GEWONNEN', 'VERLOREN'].includes(l.status); }
  naechster(l: Lead) { return NAECHSTER[l.status]; }

  ziehen(ev: DragEvent, l: Lead) {
    this.gezogen.set(l);
    ev.dataTransfer?.setData('text/plain', l.id);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
  }

  ueberSpalte(ev: DragEvent, s: LeadStatus) {
    if (!this.gezogen()) return;
    ev.preventDefault();
    this.ueber.set(s);
  }

  fallen(ev: DragEvent, s: LeadStatus) {
    ev.preventDefault();
    this.ueber.set(null);
    const l = this.gezogen();
    this.gezogen.set(null);
    if (!l || l.status === s) return;
    if (s === 'VERLOREN') this.verlorenFragen(l);
    else this.verschieben(l, s);
  }

  /** Statuswechsel; das Backend prüft Reihenfolge und Einwilligung und erklärt eine Ablehnung. */
  async verschieben(l: Lead, s: LeadStatus) {
    this.meldung.set(null);
    try {
      const neu = await this.api.status(l.id, s);
      this.ersetzen(neu);
      this.meldung.set({ text: `${l.nummer} ${l.vorname} ${l.nachname}: jetzt „${this.kat()?.status[s]}“.`, fehler: false });
    } catch (e) {
      this.meldung.set({ text: `${l.nummer}: ${fehlerAus(e).text}`, fehler: true });
    }
  }

  verlorenFragen(l: Lead) {
    this.grund = '';
    this.grundText = '';
    this.dialogFehler.set(null);
    this.verlust.set(l);
  }

  async verlorenSetzen(l: Lead) {
    try {
      const neu = await this.api.status(l.id, 'VERLOREN', this.grund, this.grundText);
      this.ersetzen(neu);
      this.verlust.set(null);
      this.meldung.set({ text: `${l.nummer} als verloren markiert.`, fehler: false });
    } catch (e) {
      this.dialogFehler.set(fehlerAus(e).text);
    }
  }

  private ersetzen(neu: Lead) {
    this.leads.update(ls => ls.map(x => (x.id === neu.id ? neu : x)));
  }
}
