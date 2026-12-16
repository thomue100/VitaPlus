import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SitzungService } from '../core/services/sitzung.service';
import { DatumPipe } from '../shared/pipes';
import { SymbolComponent } from '../shared/symbol.component';
import { fehlerAus, PORTAL_STUFEN, PortalApi, PortalFormular, PortalIch, PortalVermittlung, stufenKlasse } from './portal-api.service';
import { gewaehlt, hochladenMit, PORTAL_STIL } from './portal-teile';

// ================================================================== Liste

@Component({
  selector: 'pp-vermittlungen',
  imports: [FormsModule, RouterLink, DatumPipe, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf">
      <h1>Vermittlungen</h1>
      <div class="rechts">
        @if (ich()?.kannVermitteln && !ich()?.nurLesen) { <a class="btn primaer" routerLink="/partnerportal/vermittlungen/neu"><vp-symbol name="plus" [groesse]="16" /> Interessent übermitteln</a> }
      </div>
    </div>
    @for (h of ich()?.hinweise ?? []; track h) { <div class="hinweis warnung" role="status">{{ h }}</div> }
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <div class="filter">
      <div class="feld"><label for="vm-suche">Suche</label><input id="vm-suche" name="suche" type="search" placeholder="Name oder Nummer" [(ngModel)]="suche" (ngModelChange)="such.set($event)" /></div>
      <div class="feld"><label for="vm-stand">Stand</label>
        <select id="vm-stand" name="stand" [(ngModel)]="standFilter" (ngModelChange)="sf.set($event)">
          <option value="">alle</option>
          @for (s of staende(); track s) { <option [value]="s">{{ s }}</option> }
        </select></div>
      <span class="leise klein">{{ gefiltert().length }} von {{ liste().length }}</span>
    </div>
    <section class="pp-box">
      @if (gefiltert().length) {
        <table class="tabelle pp-tabelle"><caption class="sr-only">Ihre Vermittlungen</caption>
          <thead><tr><th scope="col">Nr.</th><th scope="col">Interessent</th>@if (ich()?.unternehmen) { <th scope="col">Vermittler</th> }
            <th scope="col">Übermittelt</th><th scope="col">Stand</th><th scope="col">Vergütung</th><th scope="col" class="rechts">Betrag</th></tr></thead>
          <tbody>
            @for (v of gefiltert(); track v.id) {
              <tr>
                <td><a class="zeile" [routerLink]="['/partnerportal/vermittlungen', v.id]">{{ v.id }}</a></td>
                <td>{{ v.interessent }}</td>
                @if (ich()?.unternehmen) { <td>{{ v.vermittlerName }}</td> }
                <td>{{ v.uebermitteltAm | datum }}</td>
                <td><span class="pp-plakette" [class]="'pp-plakette ' + klasse(v.stand)">{{ v.stand }}</span></td>
                <td>{{ v.verguetung }}</td>
                <td class="rechts">{{ v.betrag ?? '–' }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else { <p class="pp-leer">{{ liste().length ? 'Keine Vermittlung passt zum Filter.' : 'Noch keine Vermittlungen.' }}</p> }
    </section>
    <p class="klein leise mt">Das Portal zeigt den Stand der Beratung in Stufen. Angaben zur Mitgliedschaft und zur Gesundheit der vermittelten Personen bleiben bei der VitaPlus.</p>
  `,
  styles: [PORTAL_STIL, `
    .filter { display: flex; flex-wrap: wrap; gap: .75rem; align-items: flex-end; margin-bottom: 1rem; }
    .filter .feld { min-width: 12rem; }
  `],
})
export class PortalVermittlungenComponent implements OnInit {
  private api = inject(PortalApi);
  readonly liste = signal<PortalVermittlung[]>([]);
  readonly ich = signal<PortalIch | null>(null);
  readonly fehler = signal<string | null>(null);
  /** Stufen, die in der Liste vorkommen, in der Reihenfolge des Ablaufs */
  readonly staende = computed(() => { const da = new Set(this.liste().map(v => v.stand)); return [...PORTAL_STUFEN.filter(s => da.has(s)), ...[...da].filter(s => !PORTAL_STUFEN.includes(s))]; });
  readonly klasse = stufenKlasse;
  readonly such = signal('');
  readonly sf = signal('');
  suche = '';
  standFilter = '';
  readonly gefiltert = computed(() => {
    const q = this.such().trim().toLowerCase();
    return this.liste().filter(v => (!this.sf() || v.stand === this.sf()) && (!q || v.interessent.toLowerCase().includes(q) || v.id.toLowerCase().includes(q)));
  });

  async ngOnInit() {
    try {
      const [l, i] = await Promise.all([this.api.vermittlungen(), this.api.ich()]);
      this.liste.set([...l].sort((a, b) => b.uebermitteltAm.localeCompare(a.uebermitteltAm)));
      this.ich.set(i);
    } catch (e) {
      this.fehler.set(fehlerAus(e).text);
    }
  }
}

// ================================================================== Übermitteln

/** Neuen Interessenten übermitteln – nur mit aktueller Einwilligung der Person in der Fassung des Portals. */
@Component({
  selector: 'pp-uebermitteln',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp-kopf"><h1>Interessent übermitteln</h1><div class="rechts"><a class="btn link" routerLink="/partnerportal/vermittlungen">Abbrechen</a></div></div>
    @if (meldung()) { <div class="hinweis fehler" role="alert" tabindex="-1" id="ue-meldung">{{ meldung() }}
      @if (fehlerListe().length > 1) { <ul>@for (x of fehlerListe(); track x) { <li>{{ x }}</li> }</ul> } </div> }
    @if (formular(); as fo) {
      <form class="pp-formular" (submit)="$event.preventDefault(); senden()" aria-label="Interessent übermitteln" novalidate>
        <section class="pp-box">
          <h2>Kontaktdaten der Person</h2>
          <p class="klein leise">Bitte nur Name und Kontaktdaten – keine Angaben zur Gesundheit, zur bisherigen Krankenkasse oder zum Einkommen.</p>
          <div class="pp-reihe">
            <div class="feld"><label for="ue-vn">Vorname *</label><input id="ue-vn" name="vorname" [(ngModel)]="d.vorname" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['vorname']" />
              @if (f()['vorname']) { <span class="feldfehler">{{ f()['vorname'] }}</span> }</div>
            <div class="feld"><label for="ue-nn">Nachname *</label><input id="ue-nn" name="nachname" [(ngModel)]="d.nachname" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['nachname']" />
              @if (f()['nachname']) { <span class="feldfehler">{{ f()['nachname'] }}</span> }</div>
          </div>
          <div class="pp-reihe">
            <div class="feld"><label for="ue-mail">E-Mail-Adresse</label><input id="ue-mail" name="email" type="email" [(ngModel)]="d.email" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['email']" />
              @if (f()['email']) { <span class="feldfehler">{{ f()['email'] }}</span> }</div>
            <div class="feld"><label for="ue-tel">Telefon</label><input id="ue-tel" name="telefon" type="tel" [(ngModel)]="d.telefon" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['telefon']" />
              @if (f()['telefon']) { <span class="feldfehler">{{ f()['telefon'] }}</span> }</div>
          </div>
          <div class="pp-reihe">
            <div class="feld"><label for="ue-plz">PLZ</label><input id="ue-plz" name="plz" inputmode="numeric" maxlength="5" [(ngModel)]="d.plz" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['plz']" />
              @if (f()['plz']) { <span class="feldfehler">{{ f()['plz'] }}</span> }</div>
            <div class="feld"><label for="ue-ort">Ort</label><input id="ue-ort" name="ort" [(ngModel)]="d.ort" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['ort']" />
              @if (f()['ort']) { <span class="feldfehler">{{ f()['ort'] }}</span> }</div>
          </div>
          <p class="klein leise">Mindestens eine Kontaktmöglichkeit (E-Mail oder Telefon) ist nötig.</p>
          @if (unternehmen()) {
            <div class="feld"><label for="ue-vm">Vermittler, der den Kontakt hergestellt hat *</label>
              <select id="ue-vm" name="vermittlerId" [(ngModel)]="d.vermittlerId" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['vermittlerId']">
                <option value="">Bitte wählen</option>
                @for (v of fo.vermittler; track v.id) { <option [value]="v.id" [disabled]="!v.zulaessig">{{ v.name }} ({{ v.id }}){{ v.zulaessig ? '' : ' – ' + v.grund }}</option> }
              </select>
              @if (f()['vermittlerId']) { <span class="feldfehler">{{ f()['vermittlerId'] }}</span> }</div>
          }
          <div class="feld"><label for="ue-hinweis">Hinweis für die Beratung (optional)</label>
            <textarea id="ue-hinweis" name="hinweis" rows="2" maxlength="500" placeholder="z. B. am besten nachmittags erreichbar" [(ngModel)]="d.hinweis" (ngModelChange)="dirty = true"></textarea>
            @if (f()['hinweis']) { <span class="feldfehler">{{ f()['hinweis'] }}</span> }</div>
        </section>

        <section class="pp-box">
          <h2>Einwilligung der Person</h2>
          <p>Eine Übermittlung ist nur zulässig, wenn die Person in diese Erklärung eingewilligt hat (Fassung {{ fo.einwilligungVersion }}):</p>
          <blockquote class="erklaerung">{{ fo.einwilligungText }}</blockquote>
          <label class="check"><input type="checkbox" name="einwilligung" [(ngModel)]="d.einwilligung" (ngModelChange)="dirty = true" />
            <span>Die Person hat in diese Erklärung eingewilligt. *</span></label>
          @if (f()['einwilligung']) { <p class="feldfehler">{{ f()['einwilligung'] }}</p> }
          <fieldset class="einfach">
            <legend>Wie wurde die Einwilligung erteilt? *</legend>
            @for (a of arten(); track a[0]) {
              <label class="check"><input type="radio" name="einwilligungsart" [value]="a[0]" [(ngModel)]="d.einwilligungsart" (ngModelChange)="dirty = true" /><span>{{ a[1] }}</span></label>
            }
            @if (f()['einwilligungsart']) { <p class="feldfehler">{{ f()['einwilligungsart'] }}</p> }
          </fieldset>
          <div class="pp-reihe">
            <div class="feld"><label for="ue-am">Erteilt am *</label><input id="ue-am" name="einwilligungAm" type="date" [max]="heute" [(ngModel)]="d.einwilligungAm" (ngModelChange)="dirty = true" [attr.aria-invalid]="!!f()['einwilligungAm']" />
              <span class="klein leise">Nicht älter als {{ fo.einwilligungMaxMonate }} Monate.</span>
              @if (f()['einwilligungAm']) { <span class="feldfehler">{{ f()['einwilligungAm'] }}</span> }</div>
            <div class="feld"><label for="ue-datei">Einwilligungserklärung{{ d.einwilligungsart === 'SCHRIFTLICH' ? ' *' : ' (optional)' }}</label>
              <input id="ue-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="datei = gewaehlt($event); dirty = true" [attr.aria-invalid]="!!f()['datei']" />
              <span class="klein leise">PDF, JPG oder PNG; bei schriftlicher Einwilligung Pflicht.</span>
              @if (f()['datei']) { <span class="feldfehler">{{ f()['datei'] }}</span> }</div>
          </div>
          <label class="check"><input type="checkbox" name="informiert" [(ngModel)]="d.informiert" (ngModelChange)="dirty = true" />
            <span>Ich habe die Person darüber informiert, dass ihre Daten an die VitaPlus gehen und die VitaPlus sich bei ihr meldet. *</span></label>
          @if (f()['informiert']) { <p class="feldfehler">{{ f()['informiert'] }}</p> }
          <p class="klein leise">Die VitaPlus informiert die Person nach der Übermittlung selbst über die Verarbeitung ihrer Daten (Art. 14 DSGVO).</p>
        </section>
        <div class="pp-aktionen"><button class="btn primaer" type="submit" [disabled]="laedt()">Übermitteln</button>
          <a class="btn link" routerLink="/partnerportal/vermittlungen">Abbrechen</a></div>
      </form>
    } @else if (!meldung()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `
    .erklaerung { margin: .5rem 0 .75rem; padding: .75rem 1rem; background: #f7faf9; border-left: 4px solid var(--vp-primaer); }
    fieldset.einfach { border: none; padding: 0; margin: .75rem 0; display: grid; gap: .35rem; }
    fieldset.einfach legend { font-weight: 600; margin-bottom: .35rem; padding: 0; }
    .pp-box { display: grid; gap: .6rem; }
    .pp-box + .pp-box { margin-top: 0; }
  `],
})
export class PortalUebermittelnComponent implements OnInit {
  private api = inject(PortalApi);
  private router = inject(Router);
  private sitzung = inject(SitzungService);
  readonly formular = signal<PortalFormular | null>(null);
  readonly meldung = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.f()))]);
  readonly laedt = signal(false);
  readonly unternehmen = computed(() => this.sitzung.benutzer()?.rolle === 'EXTERNER_PARTNER');
  readonly arten = computed(() => Object.entries(this.formular()?.einwilligungsarten ?? {}));
  readonly heute = new Date().toISOString().slice(0, 10);
  readonly gewaehlt = gewaehlt;
  d = { vorname: '', nachname: '', email: '', telefon: '', plz: '', ort: '', vermittlerId: '', hinweis: '', einwilligung: false, einwilligungsart: '', einwilligungAm: '', informiert: false };
  datei: File | null = null;
  dirty = false;
  private gesendet = false;

  ungespeichert() {
    return this.dirty && !this.gesendet;
  }

  async ngOnInit() {
    try {
      const fo = await this.api.formular();
      this.formular.set(fo);
      const zulaessig = fo.vermittler.filter(v => v.zulaessig);
      if (zulaessig.length === 1) this.d.vermittlerId = zulaessig[0].id;
    } catch (e) {
      this.meldung.set(fehlerAus(e).text);
    }
  }

  private zeigen(text: string) {
    this.meldung.set(text);
    setTimeout(() => document.getElementById('ue-meldung')?.focus());
  }

  async senden() {
    this.f.set({});
    this.meldung.set(null);
    this.laedt.set(true);
    try {
      const up = await hochladenMit(f => this.api.hochladen(f), this.datei);
      if (up.fehler) { this.f.set({ datei: up.fehler }); this.zeigen(up.fehler); return; }
      const v = await this.api.uebermitteln({ ...this.d, einwilligungVersion: this.formular()!.einwilligungVersion, dateiId: up.id ?? '' });
      this.gesendet = true;
      this.router.navigate(['/partnerportal/vermittlungen', v.id], { state: { neu: true } });
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.zeigen(x.text);
    } finally {
      this.laedt.set(false);
    }
  }
}

// ================================================================== Detail

@Component({
  selector: 'pp-vermittlung',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (fehlerSeite()) { <div class="hinweis fehler" role="alert">{{ fehlerSeite() }} <a routerLink="/partnerportal/vermittlungen">Zu den Vermittlungen</a></div> }
    @if (v(); as v) {
      <div class="pp-kopf">
        <h1>{{ v.interessent }}</h1>
        <span class="pp-plakette" [class]="'pp-plakette ' + klasse(v.stand)">{{ v.stand }}</span>
        <span class="leise">{{ v.id }}</span>
        <div class="rechts">
          <a class="btn klein" routerLink="/partnerportal/nachrichten/neu" [queryParams]="{ bezug: v.id }">Rückfrage stellen</a>
          <a class="btn link klein" routerLink="/partnerportal/vermittlungen">Zur Liste</a>
        </div>
      </div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="vm-meldung">{{ m.text }}</div> }
      <div class="pp-spalten">
        <div class="pp-stapel">
          <section class="pp-box">
            <h2>Überblick</h2>
            <dl class="pp-daten">
              <dt>Übermittelt am</dt><dd>{{ v.uebermitteltAm | datum: true }}</dd>
              <dt>Vermittler</dt><dd>{{ v.vermittlerName }} ({{ v.vermittlerId }})</dd>
              <dt>Stand der Beratung</dt><dd>{{ v.stand }}</dd>
              <dt>Vergütung</dt><dd>{{ v.verguetung }}@if (v.betrag) { · {{ v.betrag }} }</dd>
              @if (v.abrechnungId) { <dt>Abrechnung</dt><dd><a [routerLink]="['/partnerportal/abrechnungen', v.abrechnungId]">{{ v.abrechnungId }}</a></dd> }
              @if (v.stornoGrund) { <dt>Storno</dt><dd>{{ v.stornoGrund }}</dd> }
              @if (v.einwilligung; as e) { <dt>Einwilligung</dt><dd>{{ e.art }}, erteilt am {{ e.am | datum }} (Fassung {{ e.fassung }})</dd> }
            </dl>
            @if (v.maengel?.length) {
              <div class="hinweis warnung mt" role="status"><strong>Warum keine Vergütung?</strong>
                <ul>@for (m of v.maengel; track m) { <li>{{ m }}</li> }</ul>
                Fragen dazu klären Sie bitte über „Rückfrage stellen“.</div>
            }
          </section>

          @if (v.korrigierbar && v.kontakt) {
            <section class="pp-box">
              <h2>Angaben korrigieren</h2>
              <p class="klein leise">Möglich, solange die VitaPlus noch keinen Kontakt aufgenommen hat. Die Zuordnung zum Vermittler bleibt fest.</p>
              <form class="pp-formular" (submit)="$event.preventDefault(); korrigieren()" aria-label="Angaben korrigieren">
                <div class="pp-reihe">
                  <div class="feld"><label for="k-vn">Vorname</label><input id="k-vn" name="vorname" [(ngModel)]="k.vorname" [attr.aria-invalid]="!!f()['vorname']" /></div>
                  <div class="feld"><label for="k-nn">Nachname</label><input id="k-nn" name="nachname" [(ngModel)]="k.nachname" [attr.aria-invalid]="!!f()['nachname']" /></div>
                </div>
                <div class="pp-reihe">
                  <div class="feld"><label for="k-mail">E-Mail-Adresse</label><input id="k-mail" name="email" type="email" [(ngModel)]="k.email" [attr.aria-invalid]="!!f()['email']" /></div>
                  <div class="feld"><label for="k-tel">Telefon</label><input id="k-tel" name="telefon" type="tel" [(ngModel)]="k.telefon" [attr.aria-invalid]="!!f()['telefon']" /></div>
                </div>
                <div class="pp-reihe">
                  <div class="feld"><label for="k-plz">PLZ</label><input id="k-plz" name="plz" maxlength="5" [(ngModel)]="k.plz" [attr.aria-invalid]="!!f()['plz']" /></div>
                  <div class="feld"><label for="k-ort">Ort</label><input id="k-ort" name="ort" [(ngModel)]="k.ort" [attr.aria-invalid]="!!f()['ort']" /></div>
                </div>
                @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
                <div class="pp-aktionen"><button class="btn primaer" type="submit" [disabled]="nurLesen()">Korrektur speichern</button></div>
              </form>
            </section>
          } @else if (v.korrekturGesperrt) {
            <p class="klein leise">Korrektur nicht mehr möglich: {{ v.korrekturGesperrt }}</p>
          }
        </div>

        <div class="pp-stapel">
          <section class="pp-box">
            <h2>Verlauf</h2>
            @if (verlauf().length) {
              <ol class="pp-verlauf">@for (e of verlauf(); track $index) { <li><div class="wann">{{ e.zeitpunkt | datum: true }}</div>{{ e.text }}</li> }</ol>
            } @else { <p class="pp-leer">Noch keine Einträge.</p> }
          </section>
          <section class="pp-box">
            <h2>Nachweise</h2>
            @if (v.nachweise?.length) {
              <ul class="nachweise">@for (n of v.nachweise; track $index) { <li><strong>{{ n.art }}</strong> · {{ n.dateiname }}<br /><span class="klein leise">{{ n.am | datum: true }}, {{ n.von }}</span></li> }</ul>
            } @else { <p class="pp-leer">Keine Nachweise.</p> }
            @if (offen(v) && !nurLesen()) {
              <form class="pp-formular mt" (submit)="$event.preventDefault(); nachweis()" aria-label="Nachweis nachreichen">
                <div class="feld"><label for="n-art">Art des Nachweises</label><input id="n-art" name="art" maxlength="80" placeholder="z. B. Einwilligungserklärung" [(ngModel)]="nArt" /></div>
                <div class="feld"><label for="n-datei">Datei (PDF, JPG oder PNG)</label><input id="n-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="nDatei = gewaehlt($event)" /></div>
                <div class="pp-aktionen"><button class="btn klein" type="submit" [disabled]="!nDatei">Nachweis hochladen</button></div>
              </form>
            }
          </section>
        </div>
      </div>
    } @else if (!fehlerSeite()) { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `.nachweise { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }`],
})
export class PortalVermittlungComponent implements OnInit {
  private api = inject(PortalApi);
  readonly id = input.required<string>();
  readonly v = signal<PortalVermittlung | null>(null);
  readonly nurLesen = signal(false);
  readonly fehlerSeite = signal<string | null>(null);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.f()))]);
  readonly verlauf = computed(() => [...(this.v()?.verlauf ?? [])].reverse());
  readonly klasse = stufenKlasse;
  readonly gewaehlt = gewaehlt;
  k = { vorname: '', nachname: '', email: '', telefon: '', plz: '', ort: '' };
  nArt = '';
  nDatei: File | null = null;

  async ngOnInit() {
    try {
      const [v, i] = await Promise.all([this.api.vermittlung(this.id()), this.api.ich()]);
      this.setzen(v);
      this.nurLesen.set(i.nurLesen);
      if (history.state?.neu) this.zeigen('Vielen Dank – der Interessent ist übermittelt. Die VitaPlus meldet sich bei der Person.');
    } catch (e) {
      this.fehlerSeite.set(fehlerAus(e).text);
    }
  }

  offen(v: PortalVermittlung) {
    return !['ABGERECHNET', 'STORNIERT', 'NICHT_ZUSTANDE_GEKOMMEN'].includes(v.status);
  }

  private setzen(v: PortalVermittlung) {
    this.v.set(v);
    if (v.kontakt) this.k = { ...v.kontakt };
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('vm-meldung')?.focus());
  }

  async korrigieren() {
    this.f.set({});
    try {
      this.setzen(await this.api.korrigieren(this.id(), this.k));
      this.zeigen('Die Angaben sind korrigiert.');
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.zeigen(x.text, true);
    }
  }

  async nachweis() {
    const up = await hochladenMit(f => this.api.hochladen(f), this.nDatei);
    if (up.fehler) { this.zeigen(up.fehler, true); return; }
    try {
      this.setzen(await this.api.vermittlungNachweis(this.id(), { art: this.nArt, dateiId: up.id }));
      this.nArt = '';
      this.nDatei = null;
      const feld = document.getElementById('n-datei') as HTMLInputElement | null;
      if (feld) feld.value = '';
      this.zeigen('Der Nachweis ist übermittelt.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }
}
