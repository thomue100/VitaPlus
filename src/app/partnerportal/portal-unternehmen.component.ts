import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SitzungService } from '../core/services/sitzung.service';
import { DatumPipe } from '../shared/pipes';
import { fehlerAus, PortalApi, PortalKonto, PortalNachweis, PortalStammdaten } from './portal-api.service';
import { gewaehlt, hochladenMit, PORTAL_STIL } from './portal-teile';

interface Upload { ziel: 'PARTNER' | string; art: string; datei: File | null; gueltigBis: string }

/**
 * Unternehmen und Vermittler: Stammdaten pflegen, Nachweise hochladen, Vermittler melden und einladen, Zugänge sperren, Registrierung
 * einreichen. Ein Vermittlerkonto sieht nur die eigenen Angaben und Nachweise.
 */
@Component({
  selector: 'pp-unternehmen',
  imports: [FormsModule, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s(); as s) {
      <div class="pp-kopf"><h1>{{ s.unternehmen ? 'Unternehmen und Vermittler' : 'Meine Angaben' }}</h1>
        <span class="pp-plakette" [class.gut]="s.status === 'AKTIV' || s.status === 'FREIGEGEBEN'" [class.warn]="s.status === 'REGISTRIERUNG_BEGONNEN'">{{ s.statusText }}</span></div>
      @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="un-meldung">{{ m.text }}
        @if (fehlt().length) { <ul>@for (x of fehlt(); track x) { <li>{{ x }}</li> }</ul> } </div> }
      @if (s.nurLesen) { <div class="hinweis warnung" role="status">Ihr Zugang ist gesperrt. Sie können Ihre Daten ansehen, aber nichts ändern.</div> }

      @if (s.unternehmen && s.status === 'REGISTRIERUNG_BEGONNEN') {
        <section class="pp-box einreichen">
          <h2>Registrierung abschließen</h2>
          @if (s.eingereicht) {
            <p>Eingereicht am {{ s.eingereicht | datum: true }}. Ihre Partnerbetreuung prüft die Angaben und meldet sich bei Ihnen.</p>
          } @else {
            <p>Laden Sie die verlangten Nachweise für Ihr Unternehmen und Ihre Vermittler hoch@if (s.verguetung) {, hinterlegen Sie Bankverbindung und Rechnungsempfänger,}
              und reichen Sie die Registrierung dann zur Prüfung ein.</p>
            <button type="button" class="btn primaer" [disabled]="!s.einreichenMoeglich" (click)="einreichen()">Registrierung einreichen</button>
          }
        </section>
      }

      <div class="pp-spalten mt">
        <div class="pp-stapel">
          <section class="pp-box">
            <h2>{{ s.name }}</h2>
            @if (!bearbeiten()) {
              <dl class="pp-daten">
                <dt>Partnernummer</dt><dd>{{ s.id }}</dd>
                <dt>Form</dt><dd>{{ s.typName }}{{ s.rechtsform ? ' · ' + s.rechtsform : '' }}</dd>
                <dt>Anschrift</dt><dd>{{ s.anschrift.strasse }}, {{ s.anschrift.plz }} {{ s.anschrift.ort }}</dd>
                @if (s.email) { <dt>E-Mail</dt><dd>{{ s.email }}</dd> }
                @if (s.telefon) { <dt>Telefon</dt><dd>{{ s.telefon }}</dd> }
                @if (s.website) { <dt>Website</dt><dd>{{ s.website }}</dd> }
                @if (s.unternehmen) {
                  <dt>Ansprechpartner</dt><dd>@for (a of s.ansprechpartner ?? []; track $index) { <div>{{ a.name }}{{ a.funktion ? ' (' + a.funktion + ')' : '' }}{{ a.email ? ', ' + a.email : '' }}</div> } @empty { – }</dd>
                  <dt>Bankverbindung</dt><dd>@if (s.bank) { {{ s.bank.kontoinhaber }}, {{ s.bank.ibanMaskiert }}@if (s.bank.freigabeOffen) { <div class="klein warn-text">Änderung wird von der VitaPlus geprüft</div> } } @else { keine hinterlegt }</dd>
                  <dt>Rechnungsempfänger</dt><dd>{{ s.rechnung?.empfaenger || '–' }}{{ s.rechnung?.ustId ? ' · USt-IdNr. ' + s.rechnung?.ustId : '' }}</dd>
                }
              </dl>
              @if (s.unternehmen && !s.nurLesen) { <p class="mt"><button type="button" class="btn klein" (click)="bearbeitenStart(s)">Angaben ändern</button></p> }
            } @else {
              <form class="pp-formular" (submit)="$event.preventDefault(); speichern()" aria-label="Angaben ändern">
                <p class="klein leise">Name, Form und Rechtsform ändert Ihre Partnerbetreuung auf Nachricht.</p>
                <div class="pp-reihe">
                  <div class="feld"><label for="u-tel">Telefon</label><input id="u-tel" name="telefon" [(ngModel)]="e.telefon" /></div>
                  <div class="feld"><label for="u-web">Website</label><input id="u-web" name="website" [(ngModel)]="e.website" /></div>
                </div>
                <div class="pp-reihe">
                  <div class="feld"><label for="u-str">Straße</label><input id="u-str" name="strasse" [(ngModel)]="e.strasse" [attr.aria-invalid]="!!f()['strasse']" /></div>
                  <div class="feld"><label for="u-plz">PLZ</label><input id="u-plz" name="plz" maxlength="5" [(ngModel)]="e.plz" [attr.aria-invalid]="!!f()['plz']" /></div>
                  <div class="feld"><label for="u-ort">Ort</label><input id="u-ort" name="ort" [(ngModel)]="e.ort" [attr.aria-invalid]="!!f()['ort']" /></div>
                </div>
                <fieldset class="einfach"><legend>Ansprechpartner</legend>
                  @for (a of e.ansprechpartner; track $index; let i = $index) {
                    <div class="pp-reihe">
                      <div class="feld"><label [for]="'ap-n' + i">Name</label><input [id]="'ap-n' + i" [name]="'apn' + i" [(ngModel)]="a.name" /></div>
                      <div class="feld"><label [for]="'ap-f' + i">Funktion</label><input [id]="'ap-f' + i" [name]="'apf' + i" [(ngModel)]="a.funktion" /></div>
                      <div class="feld"><label [for]="'ap-e' + i">E-Mail</label><input [id]="'ap-e' + i" [name]="'ape' + i" type="email" [(ngModel)]="a.email" /></div>
                    </div>
                  }
                  <div><button type="button" class="btn link klein" (click)="e.ansprechpartner.push({ name: '', funktion: '', email: '', telefon: '' })">Weiteren Ansprechpartner hinzufügen</button></div>
                </fieldset>
                @if (s.verguetung) {
                  <fieldset class="einfach"><legend>Bankverbindung und Rechnung</legend>
                    <div class="pp-reihe">
                      <div class="feld"><label for="u-ki">Kontoinhaber</label><input id="u-ki" name="kontoinhaber" [(ngModel)]="e.kontoinhaber" /></div>
                      <div class="feld"><label for="u-iban">Neue IBAN</label><input id="u-iban" name="iban" placeholder="nur bei Änderung" [(ngModel)]="e.iban" [attr.aria-invalid]="!!f()['iban']" /></div>
                    </div>
                    <p class="klein leise">Eine neue Bankverbindung prüft die VitaPlus, bevor sie für Zahlungen gilt.</p>
                    <div class="pp-reihe">
                      <div class="feld"><label for="u-re">Rechnungs- bzw. Gutschriftempfänger</label><input id="u-re" name="empfaenger" [(ngModel)]="e.empfaenger" /></div>
                      <div class="feld"><label for="u-ust">USt-IdNr. (falls vorhanden)</label><input id="u-ust" name="ustId" [(ngModel)]="e.ustId" /></div>
                    </div>
                  </fieldset>
                }
                @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
                <div class="pp-aktionen"><button class="btn primaer" type="submit">Speichern</button><button class="btn link" type="button" (click)="bearbeiten.set(false)">Abbrechen</button></div>
              </form>
            }
          </section>

          @if (s.unternehmen && s.nachweise?.length) {
            <section class="pp-box">
              <h2>Nachweise des Unternehmens</h2>
              <ul class="nachweise">@for (n of s.nachweise; track n.art) {
                <li><span><strong>{{ n.name }}</strong><br /><span class="klein leise">@if (n.dateiname) { {{ n.dateiname }} · } @if (n.gueltigBis) { gültig bis {{ n.gueltigBis | datum }} }</span></span>
                  <span class="pp-plakette" [class]="'pp-plakette ' + nKlasse(n)">{{ n.statusText }}</span>
                  @if (!s.nurLesen) { <button type="button" class="btn link klein" (click)="hochladenStart('PARTNER', n.art)">{{ n.status === 'VORHANDEN' ? 'Ersetzen' : 'Hochladen' }}</button> }</li>
                @if (u()?.ziel === 'PARTNER' && u()?.art === n.art) { <li class="upload">
                  <form class="pp-formular" (submit)="$event.preventDefault(); hochladen()" [attr.aria-label]="'Nachweis hochladen: ' + n.name">
                    <div class="pp-reihe"><div class="feld"><label for="up-datei">Datei (PDF, JPG oder PNG)</label><input id="up-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="setzeDatei($event)" /></div>
                      <div class="feld"><label for="up-bis">Gültig bis (falls befristet)</label><input id="up-bis" name="gueltigBis" type="date" [(ngModel)]="gueltigBis" /></div></div>
                    <div class="pp-aktionen"><button class="btn primaer klein" type="submit">Hochladen</button><button class="btn link klein" type="button" (click)="u.set(null)">Abbrechen</button></div>
                  </form></li> }
              }</ul>
            </section>
          }
        </div>

        <div class="pp-stapel">
          <section class="pp-box">
            <h2>{{ s.unternehmen ? 'Vermittler' : 'Meine Nachweise' }}</h2>
            @for (v of s.vermittler; track v.id) {
              <div class="vermittler">
                <div class="vkopf"><strong>{{ v.name }}</strong> <span class="leise klein">{{ v.id }}{{ v.typText ? ' · ' + v.typText : '' }}</span>
                  <span class="pp-plakette" [class.gut]="v.vermittlungMoeglich" [class.warn]="!v.vermittlungMoeglich">{{ v.statusText }}</span></div>
                @if (!v.vermittlungMoeglich && v.vermittlungGesperrtGrund) { <p class="klein warn-text">{{ v.vermittlungGesperrtGrund }}</p> }
                @if (s.unternehmen) {
                  <p class="klein">Portalzugang: {{ v.portalzugang }}
                    @if (v.portalzugang === 'Kein Zugang' && v.email && !s.nurLesen) { · <button type="button" class="btn link klein" (click)="einladen(v.id, v.name)">Zugang einladen</button> }
                    @if (v.portalzugang === 'Kein Zugang' && !v.email) { <span class="leise"> (für eine Einladung fehlt die E-Mail-Adresse)</span> }</p>
                }
                <ul class="nachweise">@for (n of v.nachweise; track n.art) {
                  <li><span>{{ n.name }}@if (n.gueltigBis) { <span class="klein leise"> · bis {{ n.gueltigBis | datum }}</span> }</span>
                    <span class="pp-plakette" [class]="'pp-plakette ' + nKlasse(n)">{{ n.statusText }}</span>
                    @if (!s.nurLesen) { <button type="button" class="btn link klein" (click)="hochladenStart(v.id, n.art)">{{ n.status === 'VORHANDEN' ? 'Ersetzen' : 'Hochladen' }}</button> }</li>
                  @if (u()?.ziel === v.id && u()?.art === n.art) { <li class="upload">
                    <form class="pp-formular" (submit)="$event.preventDefault(); hochladen()" [attr.aria-label]="'Nachweis hochladen: ' + n.name">
                      <div class="pp-reihe"><div class="feld"><label for="upv-datei">Datei (PDF, JPG oder PNG)</label><input id="upv-datei" name="datei" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="setzeDatei($event)" /></div>
                        <div class="feld"><label for="upv-bis">Gültig bis (falls befristet)</label><input id="upv-bis" name="gueltigBis" type="date" [(ngModel)]="gueltigBis" /></div></div>
                      <div class="pp-aktionen"><button class="btn primaer klein" type="submit">Hochladen</button><button class="btn link klein" type="button" (click)="u.set(null)">Abbrechen</button></div>
                    </form></li> }
                } @empty { <li class="klein leise">Keine Nachweise verlangt.</li> }</ul>
              </div>
            } @empty { <p class="pp-leer">Noch keine Vermittler.</p> }

            @if (s.unternehmen && !s.nurLesen) {
              @if (!melden()) { <p><button type="button" class="btn klein" (click)="melden.set(true)">Weiteren Vermittler melden</button></p> }
              @else {
                <form class="pp-formular melden" (submit)="$event.preventDefault(); vermittlerMelden()" aria-label="Vermittler melden">
                  <h3>Vermittler melden</h3>
                  <p class="klein leise">Die VitaPlus prüft neue Vermittler und ihre Nachweise, bevor sie vermitteln dürfen.</p>
                  <div class="pp-reihe">
                    <div class="feld"><label for="vm-vn">Vorname</label><input id="vm-vn" name="vorname" [(ngModel)]="vm.vorname" [attr.aria-invalid]="!!f()['vorname']" /></div>
                    <div class="feld"><label for="vm-nn">Nachname</label><input id="vm-nn" name="nachname" [(ngModel)]="vm.nachname" [attr.aria-invalid]="!!f()['nachname']" /></div>
                  </div>
                  <div class="pp-reihe">
                    <div class="feld"><label for="vm-mail">E-Mail-Adresse</label><input id="vm-mail" name="email" type="email" [(ngModel)]="vm.email" [attr.aria-invalid]="!!f()['email']" /></div>
                    <div class="feld"><label for="vm-tel">Telefon</label><input id="vm-tel" name="telefon" [(ngModel)]="vm.telefon" /></div>
                  </div>
                  <div class="feld"><label for="vm-typ">Art der Tätigkeit</label>
                    <select id="vm-typ" name="typ" [(ngModel)]="vm.typ" [attr.aria-invalid]="!!f()['typ']"><option value="">Bitte wählen</option>
                      @for (t of typen(); track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select></div>
                  @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
                  <div class="pp-aktionen"><button class="btn primaer klein" type="submit">Melden</button><button class="btn link klein" type="button" (click)="melden.set(false)">Abbrechen</button></div>
                </form>
              }
            }
          </section>

          @if (s.unternehmen) {
            <section class="pp-box">
              <h2>Zugänge zum Portal</h2>
              <ul class="konten">@for (k of konten(); track k.id) {
                <li><span><strong>{{ k.name }}</strong><span class="klein leise"> · {{ k.rolleText }} · {{ k.email }}</span>
                    @if (k.sperrgrund) { <br /><span class="klein">Gesperrt von {{ k.gesperrtDurch }}: {{ k.sperrgrund }}</span> }</span>
                  <span class="pp-plakette" [class.gut]="k.status === 'AKTIV'" [class.schlecht]="k.status === 'GESPERRT'">{{ k.statusText }}</span>
                  @if (k.id !== ich() && !s.nurLesen && k.rolle === 'EXTERNER_VERMITTLER') {
                    <button type="button" class="btn link klein" (click)="sperren(k)">{{ k.status === 'GESPERRT' ? 'Entsperren' : 'Sperren' }}</button>
                  }</li>
              }</ul>
              <p class="klein leise">Scheidet ein Vermittler aus, sperren Sie seinen Zugang bitte sofort.</p>
            </section>
          }
        </div>
      </div>
    } @else if (meldung()) { <div class="hinweis fehler" role="alert">{{ meldung()!.text }}</div> } @else { <p class="leise">Wird geladen …</p> }
  `,
  styles: [PORTAL_STIL, `
    .nachweise, .konten { list-style: none; padding: 0; margin: .25rem 0 0; display: grid; gap: .4rem; }
    .nachweise li, .konten li { display: flex; gap: .75rem; align-items: center; justify-content: space-between; flex-wrap: wrap; border-bottom: 1px dashed var(--vp-rand); padding-bottom: .35rem; }
    .nachweise li > span:first-child, .konten li > span:first-child { flex: 1 1 14rem; }
    .nachweise li.upload { display: block; background: #f7faf9; padding: .6rem; border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); }
    .vermittler { border: 1px solid var(--vp-rand); border-radius: var(--vp-radius-klein); padding: .6rem .75rem; margin-bottom: .75rem; }
    .vkopf { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
    .warn-text { color: #8a5a00; }
    .einreichen { border-left: 4px solid var(--vp-akzent); }
    .melden { border-top: 1px solid var(--vp-rand); padding-top: .75rem; margin-top: .5rem; }
    .melden h3 { margin: 0; font-size: 1rem; }
    fieldset.einfach { border: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    fieldset.einfach legend { font-weight: 600; padding: 0; margin-bottom: .25rem; }
  `],
})
export class PortalUnternehmenComponent implements OnInit {
  private api = inject(PortalApi);
  private sitzung = inject(SitzungService);
  readonly s = signal<PortalStammdaten | null>(null);
  readonly konten = signal<PortalKonto[]>([]);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly fehlt = signal<string[]>([]);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.f()))]);
  readonly bearbeiten = signal(false);
  readonly melden = signal(false);
  readonly u = signal<Upload | null>(null);
  readonly typen = computed(() => Object.entries(this.s()?.vermittlertypen ?? {}));
  readonly ich = computed(() => this.sitzung.benutzer()?.id);
  e = { telefon: '', website: '', strasse: '', plz: '', ort: '', ansprechpartner: [] as { name: string; funktion: string; email: string; telefon: string }[],
    kontoinhaber: '', iban: '', empfaenger: '', ustId: '' };
  vm = { vorname: '', nachname: '', email: '', telefon: '', typ: '' };
  gueltigBis = '';

  async ngOnInit() {
    try {
      const s = await this.api.stammdaten();
      this.s.set(s);
      if (s.unternehmen) this.konten.set(await this.api.konten());
    } catch (x) {
      this.zeigen(fehlerAus(x).text, true);
    }
  }

  nKlasse(n: PortalNachweis) {
    return n.status === 'VORHANDEN' ? 'gut' : n.status === 'ABGELAUFEN' ? 'schlecht' : 'warn';
  }

  private zeigen(text: string, fehler = false, fehlt: string[] = []) {
    this.meldung.set({ text, fehler });
    this.fehlt.set(fehlt);
    setTimeout(() => document.getElementById('un-meldung')?.focus());
  }

  bearbeitenStart(s: PortalStammdaten) {
    this.f.set({});
    this.e = { telefon: s.telefon, website: s.website, strasse: s.anschrift.strasse ?? '', plz: s.anschrift.plz ?? '', ort: s.anschrift.ort ?? '',
      ansprechpartner: (s.ansprechpartner ?? []).map(a => ({ name: a.name, funktion: a.funktion ?? '', email: a.email ?? '', telefon: a.telefon ?? '' })),
      kontoinhaber: s.bank?.kontoinhaber ?? s.name, iban: '', empfaenger: s.rechnung?.empfaenger ?? '', ustId: s.rechnung?.ustId ?? '' };
    if (!this.e.ansprechpartner.length) this.e.ansprechpartner.push({ name: '', funktion: '', email: '', telefon: '' });
    this.bearbeiten.set(true);
  }

  async speichern() {
    this.f.set({});
    const e = this.e;
    const d: Record<string, unknown> = {
      telefon: e.telefon, website: e.website, anschrift: { strasse: e.strasse, plz: e.plz, ort: e.ort },
      ansprechpartner: e.ansprechpartner.filter(a => a.name.trim() || a.email.trim()),
    };
    if (this.s()?.verguetung) {
      d['rechnung'] = { empfaenger: e.empfaenger, ustId: e.ustId };
      if (e.iban.trim()) d['bank'] = { kontoinhaber: e.kontoinhaber, iban: e.iban.replace(/\s/g, '') };
    }
    try {
      this.s.set(await this.api.stammdatenAendern(d));
      this.bearbeiten.set(false);
      this.zeigen(e.iban.trim() ? 'Gespeichert. Die neue Bankverbindung prüft die VitaPlus, bevor sie für Zahlungen gilt.' : 'Ihre Angaben sind gespeichert.');
    } catch (x) {
      const r = fehlerAus(x);
      this.f.set(Object.keys(r.felder).length ? r.felder : { allgemein: r.text });
    }
  }

  hochladenStart(ziel: string, art: string) {
    this.gueltigBis = '';
    this.u.set({ ziel, art, datei: null, gueltigBis: '' });
  }

  setzeDatei(ev: Event) {
    const u = this.u();
    if (u) u.datei = gewaehlt(ev);
  }

  async hochladen() {
    const u = this.u();
    if (!u) return;
    if (!u.datei) { this.zeigen('Bitte wählen Sie eine Datei.', true); return; }
    const up = await hochladenMit(x => this.api.hochladen(x), u.datei);
    if (up.fehler) { this.zeigen(up.fehler, true); return; }
    const d = { art: u.art, dateiId: up.id, gueltigBis: this.gueltigBis };
    try {
      this.s.set(u.ziel === 'PARTNER' ? await this.api.nachweisPartner(d) : await this.api.nachweisVermittler(u.ziel, d));
      this.u.set(null);
      this.zeigen('Der Nachweis ist hochgeladen. Die VitaPlus prüft ihn.');
    } catch (x) {
      this.zeigen(fehlerAus(x).text, true);
    }
  }

  async vermittlerMelden() {
    this.f.set({});
    try {
      this.s.set(await this.api.vermittlerMelden(this.vm));
      this.vm = { vorname: '', nachname: '', email: '', telefon: '', typ: '' };
      this.melden.set(false);
      this.zeigen('Der Vermittler ist gemeldet. Laden Sie bitte seine Nachweise hoch; die VitaPlus prüft und gibt ihn frei.');
    } catch (x) {
      const r = fehlerAus(x);
      this.f.set(Object.keys(r.felder).length ? r.felder : { allgemein: r.text });
    }
  }

  async einladen(id: string, name: string) {
    try {
      await this.api.vermittlerEinladen(id);
      this.s.set(await this.api.stammdaten());
      this.konten.set(await this.api.konten());
      this.zeigen(`${name} erhält eine Einladung per E-Mail.`);
    } catch (x) {
      this.zeigen(fehlerAus(x).text, true);
    }
  }

  async sperren(k: PortalKonto) {
    const sperren = k.status !== 'GESPERRT';
    let grund = '';
    if (sperren) {
      grund = prompt(`Zugang von ${k.name} sperren – bitte den Grund angeben (z. B. ausgeschieden):`) ?? '';
      if (!grund.trim()) return;
    } else if (!confirm(`Zugang von ${k.name} wieder freigeben?`)) {
      return;
    }
    try {
      await this.api.kontoSperren(k.id, sperren, grund);
      this.konten.set(await this.api.konten());
      this.s.set(await this.api.stammdaten());
      this.zeigen(sperren ? `Der Zugang von ${k.name} ist gesperrt.` : `Der Zugang von ${k.name} ist wieder freigegeben.`);
    } catch (x) {
      this.zeigen(fehlerAus(x).text, true);
    }
  }

  async einreichen() {
    try {
      this.s.set(await this.api.einreichen());
      this.zeigen('Vielen Dank – Ihre Registrierung ist eingereicht. Ihre Partnerbetreuung prüft die Angaben.');
    } catch (x) {
      const r = fehlerAus(x);
      const d = r.details as { fehlt?: string[] } | undefined;
      this.zeigen(r.code === 'UNVOLLSTAENDIG' ? 'Es fehlen noch Angaben oder Nachweise:' : r.text, true, d?.fehlt ?? []);
    }
  }
}
