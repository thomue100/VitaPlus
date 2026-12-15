import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { AmpelComponent, fehlerAus, StatusComponent, VS_STIL } from './vertrieb-bausteine';
import { Lead, LeadEreignis, LeadStatus, VertriebApi, Vertriebskataloge } from './vertrieb-api.service';

const NAECHSTER: Partial<Record<LeadStatus, LeadStatus>> = { NEU: 'KONTAKTIERT', KONTAKTIERT: 'QUALIFIZIERT' };
const ART_SYMBOL: Record<LeadEreignis['art'], string> = { ANGELEGT: 'plus', STATUS: 'arrow-right', KONTAKT: 'phone', NOTIZ: 'message-square-text', WIEDERVORLAGE: 'calendar-clock',
  ANTRAG: 'file-check', EINLADUNG: 'send', SYSTEM: 'server', GEAENDERT: 'settings', BLOCKIERT: 'shield-alert' };

/** Lead-Detail: Stammdaten, Einwilligung, Aktionen (Status, Kontakt, Wiedervorlage, Antrag, Notiz) und Historie. */
@Component({
  selector: 'vs-lead-detail',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent, AmpelComponent, StatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/vertrieb/leads">Zur Liste</a></div> }
    @if (lead(); as l) {
      <div class="vs-seitenkopf">
        <h1>{{ l.vorname }} {{ l.nachname }}</h1>
        <span class="leise">{{ l.nummer }}</span>
        <vs-status [status]="l.status" [text]="kat()?.status?.[l.status] ?? l.status" />
        <div class="rechts">
          @if (offen()) { <a class="btn klein" [routerLink]="['/vertrieb/leads', l.id, 'bearbeiten']"><vp-symbol name="settings" [groesse]="15" /> Bearbeiten</a> }
          <a class="btn link klein" routerLink="/vertrieb">Zur Pipeline</a>
        </div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="detail-meldung">{{ m.text }}</div> }
      @if (!l.kontaktErlaubt && offen()) {
        <div class="hinweis fehler mit-symbol" role="note"><vp-symbol name="shield-alert" [groesse]="18" />
          <div><p><strong>Kontaktaufnahme gesperrt.</strong> Für diese Person ist weder eine Werbeeinwilligung noch eine andere Rechtsgrundlage dokumentiert
            (§ 7 Abs. 2 UWG, Art. 6 DSGVO). Anrufe, E-Mails, Besuche und Einladungen werden abgelehnt und protokolliert.</p>
            <p><a [routerLink]="['/vertrieb/leads', l.id, 'bearbeiten']">Einwilligung dokumentieren</a>, sobald sie vorliegt.</p></div></div>
      }
      <div class="spalten">
        <div class="links">
          <section class="vs-box">
            <h2>Stammdaten</h2>
            <dl class="daten">
              <dt>E-Mail</dt><dd>{{ l.email ?? '–' }}</dd>
              <dt>Telefon</dt><dd>{{ l.telefon ?? '–' }}</dd>
              <dt>Ort</dt><dd>{{ l.plz }} {{ l.ort }}</dd>
              <dt>Geburtsdatum</dt><dd>{{ l.geburtsdatum | datum }}</dd>
              <dt>Gebiet</dt><dd>{{ l.gebiet ? kat()?.gebiete?.[l.gebiet] : '–' }}</dd>
              <dt>Zuständig</dt><dd>{{ l.zustaendigName ?? 'niemand zugeordnet' }}</dd>
              <dt>Angelegt</dt><dd>{{ l.erstelltAm | datum: true }}</dd>
              @if (l.letzterKontakt) { <dt>Letzter Kontakt</dt><dd>{{ l.letzterKontakt | datum: true }}</dd> }
            </dl>
          </section>
          <section class="vs-box">
            <h2>Herkunft und Einwilligung</h2>
            <dl class="daten">
              <dt>Quelle</dt><dd>{{ kat()?.quellen?.[l.quelle] }} · {{ kat()?.kanaele?.[l.kanal] }}</dd>
              @if (l.vermittlerId) { <dt>Vermittler</dt><dd>{{ l.vermittlerName }} ({{ l.vermittlerId }})<div class="leise klein">{{ l.partnerName }}</div>
                @if (l.vermittlung; as vm) { <div class="klein">Vermittlung {{ vm.id }}: {{ vm.statusText }}</div> }</dd> }
              @else if (l.vermittler) { <dt>Vermittler</dt><dd>{{ l.vermittler }}</dd> }
              @if (l.empfohlenVon) { <dt>Empfohlen von</dt><dd>{{ l.empfohlenVon }}</dd> }
              @if (l.kampagne) { <dt>Kampagne</dt><dd>{{ l.kampagne }}</dd> }
              <dt>Herkunft</dt><dd>{{ l.herkunft ?? '–' }}</dd>
              <dt>Einwilligung</dt><dd>{{ kat()?.einwilligung?.[l.einwilligung] }}
                @if (l.einwilligung === 'JA') { <div class="leise klein">am {{ l.einwilligungAm | datum }} · {{ l.einwilligungNachweis }}</div> }
                @if (l.rechtsgrundlage) { <div class="leise klein">{{ kat()?.rechtsgrundlagen?.[l.rechtsgrundlage] }}</div> }</dd>
            </dl>
          </section>
          <section class="vs-box">
            <h2>Beitritt</h2>
            @switch (l.status) {
              @case ('QUALIFIZIERT') {
                <p class="leise klein">Der Beitritt läuft über den Mitgliedsantrag. Verknüpfen Sie einen vorhandenen Antrag oder laden Sie die Person zum Online-Antrag ein (Angaben vorausgefüllt).</p>
                <form class="inline" (submit)="$event.preventDefault(); verknuepfen()">
                  <div class="feld"><label for="vnr">Vorgangsnummer des Mitgliedsantrags</label><input id="vnr" name="vnr" [(ngModel)]="vorgangsnummer" placeholder="VP-2026-…" /></div>
                  <button type="submit" class="btn klein">Antrag verknüpfen</button>
                </form>
                <div class="mt"><button type="button" class="btn klein primaer" (click)="einladen()"><vp-symbol name="send" [groesse]="15" /> Einladung zum Mitgliedsantrag senden</button>
                  @if (l.einladung) { <span class="leise klein"> Zuletzt gesendet {{ l.einladung.versendetAm | datum: true }}</span> }</div>
              }
              @case ('ANTRAG_LAEUFT') {
                <p>Mitgliedsantrag <strong>{{ l.vorgangsnummer }}</strong> in Bearbeitung.</p>
                @if (l.mitgliedAb) { <p>Genehmigt – Mitgliedschaft beginnt am <strong>{{ l.mitgliedAb | datum }}</strong>. Der Lead wird dann automatisch „Gewonnen“.</p> }
                @else { <p class="leise klein">Wird der Antrag genehmigt und beginnt die Mitgliedschaft, setzt VitaSale den Lead automatisch auf „Gewonnen“; bei Ablehnung oder Rücknahme auf „Verloren“.</p> }
              }
              @case ('GEWONNEN') { <p>Mitglied seit <strong>{{ l.mitgliedAb | datum }}</strong>@if (l.versichertennummer) { · Versichertennummer {{ l.versichertennummer }} }@if (l.vorgangsnummer) { · Antrag {{ l.vorgangsnummer }} }</p> }
              @case ('VERLOREN') { <p>Verloren: {{ kat()?.verlustgruende?.[l.verlustgrund ?? ''] }}@if (l.verlustText) { – {{ l.verlustText }} }</p>
                @if (l.vorgangsnummer) { <p class="leise klein">Antrag {{ l.vorgangsnummer }}</p> } }
              @default { <p class="leise klein">Ein Antrag wird erst für einen qualifizierten Lead angestoßen.</p> }
            }
          </section>
        </div>

        <div class="rechts-spalte">
          @if (offen()) {
            <section class="vs-box">
              <h2>Status</h2>
              <div class="aktionen">
                @if (naechster(); as n) { <button type="button" class="btn klein primaer" (click)="status(n)">Weiter: {{ kat()?.status?.[n] }}</button> }
                <button type="button" class="btn klein" (click)="verlustOffen.set(!verlustOffen())" [attr.aria-expanded]="verlustOffen()">Als verloren markieren …</button>
              </div>
              @if (verlustOffen()) {
                <form class="inline mt" (submit)="$event.preventDefault(); verloren()">
                  <div class="feld"><label for="d-grund" class="pflicht">Verlustgrund</label>
                    <select id="d-grund" name="grund" [(ngModel)]="grund"><option value="">Bitte wählen</option>
                      @for (g of verlustgruende(); track g[0]) { <option [value]="g[0]">{{ g[1] }}</option> }</select></div>
                  <div class="feld"><label for="d-gtext" [class.pflicht]="grund === 'SONSTIGES'">Erläuterung</label><input id="d-gtext" name="gtext" [(ngModel)]="grundText" /></div>
                  <button type="submit" class="btn klein gefahr">Verloren</button>
                </form>
              }
            </section>
            <section class="vs-box">
              <h2>Kontakt erfassen</h2>
              <form (submit)="$event.preventDefault(); kontakt()">
                <div class="inline">
                  <div class="feld"><label for="k-art">Art</label><select id="k-art" name="art" [(ngModel)]="kontaktArt">
                    @for (a of eintraege(kat()?.kontaktarten); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
                  <div class="feld wachsen"><label for="k-text">Ergebnis</label><input id="k-text" name="ktext" [(ngModel)]="kontaktText" placeholder="z. B. Erstgespräch, Interesse am Bonusprogramm" /></div>
                </div>
                <button type="submit" class="btn klein mt"><vp-symbol name="phone" [groesse]="15" /> Kontakt speichern</button>
                @if (l.status === 'NEU') { <span class="leise klein"> Der erste Kontakt setzt den Lead auf „Kontaktiert“.</span> }
              </form>
            </section>
            <section class="vs-box">
              <h2>Wiedervorlage</h2>
              @if (l.wiedervorlage) { <p><vs-ampel [ampel]="l.ampel" [datum]="l.wiedervorlage.datum" /> @if (l.wiedervorlage.text) { – {{ l.wiedervorlage.text }} }</p> }
              <form class="inline" (submit)="$event.preventDefault(); wiedervorlage()">
                <div class="feld"><label for="w-datum">Datum</label><input id="w-datum" name="wdatum" type="date" [min]="kat()?.heute" [(ngModel)]="wvDatum" /></div>
                <div class="feld wachsen"><label for="w-text">Anlass</label><input id="w-text" name="wtext" [(ngModel)]="wvText" /></div>
                <button type="submit" class="btn klein">Setzen</button>
                @if (l.wiedervorlage) { <button type="button" class="btn link klein" (click)="wvDatum = ''; wiedervorlage()">Entfernen</button> }
              </form>
            </section>
          }
          <section class="vs-box">
            <h2>Notiz</h2>
            <form (submit)="$event.preventDefault(); notiz()">
              <label for="n-text" class="sr-only">Notiz</label>
              <textarea id="n-text" name="ntext" rows="2" [(ngModel)]="notizText"></textarea>
              <button type="submit" class="btn klein mt">Notiz speichern</button>
            </form>
          </section>
          <section class="vs-box">
            <h2>Historie</h2>
            <ol class="historie">
              @for (e of historie(); track $index) {
                <li [class]="'art-' + e.art">
                  <vp-symbol [name]="symbol[e.art]" [groesse]="15" />
                  <div><div class="kopfzeile"><span class="nowrap">{{ e.zeitpunkt | datum: true }}</span> · {{ e.von }}
                    @if (e.nachStatus) { · <strong>@if (e.vonStatus) { {{ kat()?.status?.[e.vonStatus] }} → }{{ kat()?.status?.[e.nachStatus] }}</strong> }</div>
                    @if (e.text) { <div>{{ e.text }}</div> }</div>
                </li>
              }
            </ol>
          </section>
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Lead wird geladen …</p> }
  `,
  styles: [VS_STIL, `
    .spalten { display: grid; grid-template-columns: minmax(300px, 1fr) minmax(360px, 1.3fr); gap: .75rem; align-items: start; }
    @media (max-width: 900px) { .spalten { grid-template-columns: 1fr; } }
    .links, .rechts-spalte { display: grid; gap: .75rem; }
    .daten { display: grid; grid-template-columns: 9rem 1fr; gap: .2rem .6rem; margin: 0; font-size: .875rem; }
    .daten dt { color: var(--vp-text-leise); }
    .daten dd { margin: 0; }
    .inline { display: flex; flex-wrap: wrap; gap: .5rem; align-items: flex-end; }
    .inline .feld { gap: .15rem; }
    .inline .feld label { font-size: .8rem; }
    .wachsen { flex: 1 1 14rem; }
    .feld input, .feld select, textarea { padding: .3rem .45rem; font-size: .875rem; width: 100%; }
    .historie { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; font-size: .85rem; }
    .historie li { display: grid; grid-template-columns: 1.2rem 1fr; gap: .4rem; border-left: 2px solid var(--vp-rand); padding-left: .5rem; }
    .historie .kopfzeile { color: var(--vp-text-leise); font-size: .78rem; }
    .historie li.art-BLOCKIERT { border-left-color: var(--vp-fehler); color: var(--vp-fehler); }
    .historie li.art-STATUS { border-left-color: var(--vp-primaer); }
  `],
})
export class LeadDetailComponent implements OnInit {
  private api = inject(VertriebApi);
  private router = inject(Router);
  /** Meldung der vorigen Seite (z. B. „Lead angelegt“), solange die Navigation noch läuft */
  private readonly mitgebracht = (this.router.currentNavigation()?.extras.state as { meldung?: string } | undefined)?.meldung;
  readonly id = input.required<string>();
  readonly kat = signal<Vertriebskataloge | null>(null);
  readonly lead = signal<Lead | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly fehlerSeite = signal<string | null>(null);
  readonly verlustOffen = signal(false);
  readonly symbol = ART_SYMBOL;
  readonly offen = computed(() => !['GEWONNEN', 'VERLOREN'].includes(this.lead()?.status ?? ''));
  readonly naechster = computed(() => NAECHSTER[this.lead()?.status as LeadStatus]);
  readonly historie = computed(() => [...(this.lead()?.historie ?? [])].reverse());
  readonly verlustgruende = computed(() => Object.entries(this.kat()?.verlustgruende ?? {}).filter(([k]) => !this.kat()?.automatischeVerlustgruende.includes(k)));
  kontaktArt = 'TELEFON';
  kontaktText = '';
  wvDatum = '';
  wvText = '';
  notizText = '';
  vorgangsnummer = '';
  grund = '';
  grundText = '';

  async ngOnInit() {
    if (this.mitgebracht) this.meldung.set({ text: this.mitgebracht, fehler: false });
    try {
      const [k] = await Promise.all([this.api.kataloge(), this.neuLaden()]);
      this.kat.set(k);
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  eintraege(m?: Record<string, string>) { return Object.entries(m ?? {}); }

  private async neuLaden() {
    const l = await this.api.lead(this.id());
    this.lead.set(l);
    this.wvDatum = l.wiedervorlage?.datum ?? '';
    this.wvText = l.wiedervorlage?.text ?? '';
  }

  /** Aktion ausführen, danach Lead samt Historie neu laden; Fehler des Backends (z. B. fehlende Einwilligung) erscheinen oben. */
  private async ausfuehren(aktion: () => Promise<unknown>, erfolg: string): Promise<boolean> {
    this.meldung.set(null);
    let ok = true;
    try {
      await aktion();
      this.meldung.set({ text: erfolg, fehler: false });
    } catch (e) {
      ok = false;
      this.meldung.set({ text: fehlerAus(e).text, fehler: true });
    }
    try { await this.neuLaden(); } catch { /* Anzeige bleibt */ }
    setTimeout(() => document.getElementById('detail-meldung')?.focus());
    return ok;
  }

  status(s: LeadStatus) {
    this.ausfuehren(() => this.api.status(this.id(), s), `Status: ${this.kat()?.status[s]}.`);
  }

  async verloren() {
    if (await this.ausfuehren(() => this.api.status(this.id(), 'VERLOREN', this.grund, this.grundText), 'Als verloren markiert.')) this.verlustOffen.set(false);
  }

  async kontakt() {
    if (await this.ausfuehren(() => this.api.kontakt(this.id(), this.kontaktArt, this.kontaktText), 'Kontakt gespeichert.')) this.kontaktText = '';
  }

  wiedervorlage() {
    this.ausfuehren(() => this.api.wiedervorlage(this.id(), this.wvDatum, this.wvText), this.wvDatum ? 'Wiedervorlage gesetzt.' : 'Wiedervorlage entfernt.');
  }

  async notiz() {
    if (await this.ausfuehren(() => this.api.notiz(this.id(), this.notizText), 'Notiz gespeichert.')) this.notizText = '';
  }

  verknuepfen() {
    this.ausfuehren(() => this.api.antragVerknuepfen(this.id(), this.vorgangsnummer.trim()), 'Mitgliedsantrag verknüpft – Status „Antrag läuft“.');
  }

  einladen() {
    this.ausfuehren(() => this.api.einladen(this.id()), 'Einladung per E-Mail gesendet. Stellt die Person den Antrag über den Link, wird er automatisch verknüpft.');
  }
}
