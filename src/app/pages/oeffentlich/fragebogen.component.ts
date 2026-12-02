import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fehlertext } from '../../core/services/auth.interceptor';
import { Eingangsbestaetigung, FormularDefinition, Pruefergebnis } from '../../core/services/formular-api.service';
import { FormularKanal, FormularRendererComponent } from '../../shared/formular-renderer.component';
import { DatumPipe } from '../../shared/pipes';

interface Ansicht {
  kennung: string;
  typ: string;
  titel: string;
  anlass: string;
  frist: string;
  status: string;
  folge: string;
  name: string;
  daten: Record<string, any>;
  hatKonto: boolean;
}

const SPEICHER = 'vp_fragebogen';

/**
 * Fragebogen mit Brief-PIN beantworten – ohne Benutzerkonto. Der Link aus dem Brief füllt nur die Vorgangskennung vor,
 * nie die PIN. Nach der Freischaltung gilt ein kurzlebiger Zugang nur für diesen Fragebogen (Kopf X-VP-Einmal).
 */
@Component({
  selector: 'vp-fragebogen',
  imports: [FormsModule, RouterLink, FormularRendererComponent, DatumPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (ansicht(); as a) {
      <div class="seitenkopf"><div>
        <h1>{{ a.titel }}</h1>
        <p class="leise">Für {{ a.name }} · Vorgangskennung {{ a.kennung }} · bitte beantworten bis {{ a.frist | datum }}</p>
      </div>
      <button type="button" class="btn link" (click)="beenden()">Beenden</button></div>
      @if (!fertig()) {
        <div class="hinweis info"><strong>Anlass:</strong> {{ a.anlass }}
          <p class="klein mt">Ihre Angaben werden automatisch zwischengespeichert. Sie können jederzeit aufhören und später {{ id() ? 'hier oder mit der PIN aus dem Brief' : 'mit derselben PIN' }} weitermachen.</p></div>
      }
      @if (def(); as d) {
        <vp-formular [definition]="d" [startdaten]="a.daten" [kanal]="kanal" (fertig)="abgeschlossen($event)" />
      }
      @if (fertig() && a.hatKonto && !id()) {
        <p class="hinweis info">Sie haben ein Online-Konto: Den Vorgang finden Sie nach der Anmeldung unter „Meine Vorgänge“.</p>
      }
    } @else if (id()) {
      @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> <a class="btn" routerLink="/start">Zur Übersicht</a> }
    } @else {
      <section class="karte schmal">
        <h1>Fragebogen mit Brief-PIN beantworten</h1>
        <p>Sie haben von uns einen Brief mit einer <strong>Einmal-PIN</strong> erhalten? Damit beantworten Sie genau diesen Fragebogen – ohne Benutzerkonto.</p>
        @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
        <form (ngSubmit)="freischalten()" autocomplete="off">
          <div class="feld mb">
            <label for="fb-vnr" class="pflicht">Versichertennummer</label>
            <input id="fb-vnr" name="vnr" [(ngModel)]="vnr" maxlength="10" spellcheck="false" autocapitalize="characters" placeholder="z. B. A123456789" />
          </div>
          <div class="feld mb">
            <label for="fb-kennung">Vorgangskennung aus dem Brief</label>
            <input id="fb-kennung" name="kennung" [(ngModel)]="kennung" maxlength="12" spellcheck="false" autocapitalize="characters" placeholder="FB-XXXX-XXXX" />
            <span class="klein leise">Wird beim Öffnen des Links oder QR-Codes automatisch eingetragen.</span>
          </div>
          <div class="feld mb">
            <label for="fb-pin" class="pflicht">Einmal-PIN aus dem Brief</label>
            <input id="fb-pin" name="pin" [(ngModel)]="pin" maxlength="9" spellcheck="false" autocapitalize="characters" autocomplete="one-time-code"
              [attr.type]="pinZeigen ? 'text' : 'password'" />
            <label class="klein"><input type="checkbox" [(ngModel)]="pinZeigen" name="zeigen" /> PIN anzeigen</label>
          </div>
          <div class="aktionen">
            <button class="btn primaer" type="submit" [disabled]="laedt() || !vnr.trim() || !pin.trim()">{{ laedt() ? 'Wird geprüft …' : 'Fragebogen öffnen' }}</button>
          </div>
        </form>
        <details class="mt">
          <summary>Hinweise zur PIN</summary>
          <ul class="klein">
            <li>Die PIN hat 8 Zeichen und gilt nur für den Fragebogen aus Ihrem Brief – bis zu der dort genannten Frist.</li>
            <li>Nach dem Absenden ist die PIN verbraucht. Nach fünf falschen Eingaben wird sie aus Sicherheitsgründen gesperrt.</li>
            <li>PIN verloren, abgelaufen oder gesperrt? Rufen Sie uns an oder fordern Sie einen neuen Brief an.</li>
            <li>Wir fragen Ihre PIN nie telefonisch oder per E-Mail ab.</li>
          </ul>
        </details>
        <details class="mt" id="neuer-brief">
          <summary>PIN verloren, abgelaufen oder gesperrt? Neuen Brief anfordern</summary>
          @if (briefHinweis()) {
            <div class="hinweis info" role="status">{{ briefHinweis() }}</div>
          } @else {
            <p class="klein">Wir schicken den neuen Brief an die Anschrift, die bei uns gespeichert ist. Die bisherige PIN gilt dann nicht mehr.</p>
            @if (briefFehler()) { <div class="hinweis fehler" role="alert">{{ briefFehler() }}</div> }
            <form (ngSubmit)="neuerBrief()">
              <div class="feld mb"><label for="nb-vnr" class="pflicht">Versichertennummer</label><input id="nb-vnr" name="nbvnr" [(ngModel)]="nbVnr" maxlength="10" /></div>
              <div class="feld mb"><label for="nb-geb" class="pflicht">Geburtsdatum</label><input id="nb-geb" name="nbgeb" type="date" [(ngModel)]="nbGeburtsdatum" /></div>
              <div class="feld mb"><label for="nb-kennung">Vorgangskennung (falls bekannt)</label><input id="nb-kennung" name="nbkennung" [(ngModel)]="nbKennung" maxlength="12" /></div>
              <button class="btn" type="submit" [disabled]="!nbVnr.trim() || !nbGeburtsdatum">Neuen Brief anfordern</button>
            </form>
          }
        </details>
        <p class="klein mt">Sie haben ein Online-Konto? Dann finden Sie den Fragebogen auch nach der <a routerLink="/anmelden">Anmeldung</a> unter „Für Sie zu erledigen“.</p>
      </section>
    }`,
})
export class FragebogenComponent implements OnInit {
  private http = inject(HttpClient);
  /** Vorgangskennung aus dem Link im Brief (nie die PIN) */
  readonly kennungAusLink = input<string | undefined>(undefined, { alias: 'kennung' });
  /** Im Online-Konto: Vorgangskennung aus der Route (/fragebogen/:id), angemeldet statt PIN */
  readonly id = input<string | undefined>(undefined);
  private router = inject(Router);

  /** Brief-Weg: Zugang im eigenen Kopf; Konto-Weg: normale Anmeldung */
  private basis() {
    const id = this.id();
    return id ? `/api/einmalformulare/${encodeURIComponent(id)}` : '/api/einmalformular';
  }

  readonly ansicht = signal<Ansicht | null>(null);
  readonly def = signal<FormularDefinition | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly laedt = signal(false);
  readonly fertig = signal(false);
  vnr = '';
  kennung = '';
  pin = '';
  pinZeigen = false;
  private token: string | null = null;
  readonly briefHinweis = signal<string | null>(null);
  readonly briefFehler = signal<string | null>(null);
  nbVnr = '';
  nbGeburtsdatum = '';
  nbKennung = '';

  async neuerBrief() {
    this.briefFehler.set(null);
    try {
      const r = await firstValueFrom(this.http.post<{ hinweis: string }>('/api/einmalformular/neuer-brief',
        { versichertennummer: this.nbVnr.trim(), geburtsdatum: this.nbGeburtsdatum, kennung: this.nbKennung.trim() || this.kennung.trim() }));
      this.briefHinweis.set(r.hinweis);
    } catch (e) {
      this.briefFehler.set(fehlertext(e));
    }
  }

  private kopf() {
    return this.id() ? {} : { headers: new HttpHeaders({ 'X-VP-Einmal': this.token ?? '' }) };
  }

  readonly kanal: FormularKanal = {
    pruefen: (daten, schritt) => firstValueFrom(this.http.post<Pruefergebnis>(`${this.basis()}/pruefung`, { daten, schritt }, this.kopf())),
    einreichen: async daten => {
      const r = await firstValueFrom(this.http.post<{ vorgangId: string; vorgangsnummer: string }>(`${this.basis()}/absenden`, { daten }, this.kopf()));
      return { id: r.vorgangId, vorgangsnummer: r.vorgangsnummer, status: 'EINGEREICHT' } as Eingangsbestaetigung;
    },
    zwischenspeichern: async daten => {
      await firstValueFrom(this.http.put(`${this.basis()}/zwischenstand`, { daten }, this.kopf()));
    },
  };

  async ngOnInit() {
    if (this.id()) {
      await this.laden();
      return;
    }
    const k = this.kennungAusLink();
    if (k && /^FB-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(k)) this.kennung = k.toUpperCase();
    // Zugang nur für diesen Tab (sessionStorage) – nach dem Schließen ist erneut die PIN nötig
    try {
      const s = JSON.parse(sessionStorage.getItem(SPEICHER) || 'null');
      if (s?.token) {
        this.token = s.token;
        await this.laden();
      }
    } catch {
      this.zuruecksetzen();
    }
  }

  async freischalten() {
    this.fehler.set(null);
    this.laedt.set(true);
    try {
      const r = await firstValueFrom(this.http.post<{ token: string; kennung: string }>('/api/einmalformular/freischalten',
        { versichertennummer: this.vnr.trim(), kennung: this.kennung.trim(), pin: this.pin }));
      this.pin = '';
      this.token = r.token;
      try { sessionStorage.setItem(SPEICHER, JSON.stringify({ token: r.token })); } catch { /* privater Modus */ }
      await this.laden();
    } catch (e) {
      this.pin = '';
      this.fehler.set(fehlertext(e, 'Der Fragebogen konnte nicht geöffnet werden.'));
    } finally {
      this.laedt.set(false);
    }
  }

  private async laden() {
    try {
      const [a, d] = await Promise.all([
        firstValueFrom(this.http.get<Ansicht>(this.basis(), this.kopf())),
        firstValueFrom(this.http.get<FormularDefinition>(`${this.basis()}/definition`, this.kopf())),
      ]);
      this.def.set(d);
      this.ansicht.set(a);
    } catch (e) {
      this.zuruecksetzen();
      this.fehler.set(fehlertext(e));
    }
  }

  abgeschlossen(_e: Eingangsbestaetigung) {
    this.fertig.set(true);
    this.token = null;
    try { sessionStorage.removeItem(SPEICHER); } catch { /* egal */ }
  }

  async beenden() {
    if (this.id()) {
      this.router.navigateByUrl('/start');
      return;
    }
    if (this.token) await firstValueFrom(this.http.post('/api/einmalformular/abmelden', {}, this.kopf())).catch(() => undefined);
    this.zuruecksetzen();
  }

  private zuruecksetzen() {
    this.token = null;
    this.ansicht.set(null);
    this.def.set(null);
    this.fertig.set(false);
    try { sessionStorage.removeItem(SPEICHER); } catch { /* egal */ }
  }
}
