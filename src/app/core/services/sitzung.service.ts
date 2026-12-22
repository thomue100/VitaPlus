import { HttpClient } from '@angular/common/http';
import { passkeyVerwenden } from '../util/webauthn';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SESSION_TIMEOUT_MINUTEN } from '../konfiguration';
import { Benutzer, Rolle, VERTRIEBSROLLEN, VITASALE_ROLLEN } from '../models';
import { apiFehler, type PasskeyAnmeldeoptionen } from '../api-typen';

export type AngemeldeterBenutzer = Omit<Benutzer, 'passwort' | 'zweiFaktorCode' | 'fehlversuche'> & { bank?: Benutzer['bank'] & { ibanMaskiert?: string } };

export interface LoginAntwort {
  zweiFaktorErforderlich: boolean;
  token: string;
  /** Zweiter Faktor: AUTHENTICATOR_APP */
  verfahren?: string;
  benutzer?: AngemeldeterBenutzer;
  letzterLogin?: string;
}

const TOKEN_KEY = 'vp_token';

/** Jede Anwendung hat ihre eigene Anmeldung; das Backend weist Konten der jeweils anderen ab. */
export type Einstieg = 'GESCHAEFTSSTELLE' | 'VITASALE' | 'PARTNERPORTAL';

@Injectable({ providedIn: 'root' })
export class SitzungService {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly benutzer = signal<AngemeldeterBenutzer | null>(null);
  readonly angemeldet = computed(() => !!this.benutzer());
  readonly istSachbearbeitung = computed(() => this.benutzer()?.rolle === 'SACHBEARBEITER');
  readonly istVertrieb = computed(() => VERTRIEBSROLLEN.includes(this.benutzer()?.rolle as Rolle));
  /** Alle Rollen des internen Bereichs VitaSale (Leads und Partnermanagement) */
  readonly istVitasale = computed(() => VITASALE_ROLLEN.includes(this.benutzer()?.rolle as Rolle));
  /** Externe Konten des Partnerportals (Partnerunternehmen, Vermittler) */
  readonly istPortal = computed(() => ['EXTERNER_PARTNER', 'EXTERNER_VERMITTLER'].includes(this.benutzer()?.rolle ?? ''));
  /** Mitarbeitende (Sachbearbeitung, Administration, Vertrieb) – nicht Versicherte */
  readonly istMitarbeiter = computed(() => !!this.benutzer() && this.benutzer()?.rolle !== 'VERSICHERTER');
  readonly restSekunden = signal(SESSION_TIMEOUT_MINUTEN * 60);
  readonly letzterLogin = signal<string | undefined>(undefined);

  private letzteAktivitaet = Date.now();
  private timerId?: ReturnType<typeof setInterval>;
  private vorlaeufigesToken?: string;

  startseite(): string {
    const r = this.benutzer()?.rolle;
    if (this.istVertrieb()) return '/vertrieb';
    if (this.istPortal()) return '/partnerportal';
    if (r === 'PARTNERBETREUER' || r === 'COMPLIANCE') return '/vertrieb/partner';
    if (r === 'AUDITOR') return '/vertrieb/protokoll';
    if (r === 'ABRECHNUNG') return '/vertrieb/verguetung';
    if (r === 'KUNDENBERATER' || r === 'SERVICECENTER') return '/vertrieb/kunden';
    if (r === 'TEAMLEITER') return '/vertrieb/vorgaenge';
    if (r === 'CRM_ADMINISTRATOR') return '/vertrieb/einstellungen/vorgaenge';
    if (r === 'WISSENSREDAKTION') return '/vertrieb/wissen';
    if (r === 'BESCHWERDEMANAGEMENT') return '/vertrieb/beschwerden';
    if (r === 'MARKETING') return '/vertrieb/marketing';
    if (r === 'VERTRIEBSCONTROLLING') return '/vertrieb/berichte';
    if (r === 'DATENSCHUTZ') return '/vertrieb/datenschutz';
    return r === 'SACHBEARBEITER' ? '/sachbearbeitung' : r === 'ADMIN' ? '/admin' : '/start';
  }

  /** Anmeldung mit dem Code des Identitätsdienstes (Online-Ausweis bzw. GesundheitsID) */
  async anmeldenMitAusweis(code: string, verfahren: 'GESUNDHEITSID' | 'EID'): Promise<LoginAntwort> {
    const a = await firstValueFrom(this.http.post<LoginAntwort>('/api/auth/ausweis', { code, verfahren }));
    this.abschliessen(a);
    return a;
  }

  /** Anmeldung mit Passkey (ohne Kennung und Passwort) */
  async anmeldenMitPasskey(einstieg: Einstieg): Promise<LoginAntwort> {
    const optionen = await firstValueFrom(this.http.post<PasskeyAnmeldeoptionen>('/api/auth/passkey/optionen', {}));
    const credential = await passkeyVerwenden(optionen);
    const a = await firstValueFrom(this.http.post<LoginAntwort>('/api/auth/passkey', { credential, einstieg }));
    this.abschliessen(a);
    return a;
  }

  get token(): string | null {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  async wiederherstellen(): Promise<void> {
    if (!this.token) return;
    try {
      const b = await firstValueFrom(this.http.get<AngemeldeterBenutzer>('/api/auth/ich'));
      this.setzen(b);
    } catch {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  }

  async anmelden(kennung: string, passwort: string, einstieg: Einstieg): Promise<LoginAntwort> {
    const a = await firstValueFrom(this.http.post<LoginAntwort>('/api/auth/login', { kennung, passwort, einstieg }));
    if (a.zweiFaktorErforderlich) {
      this.vorlaeufigesToken = a.token;
    } else {
      this.abschliessen(a);
    }
    return a;
  }

  get wartetAufZweiFaktor(): boolean {
    return !!this.vorlaeufigesToken;
  }

  async codeBestaetigen(code: string): Promise<LoginAntwort> {
    try {
      const a = await firstValueFrom(this.http.post<LoginAntwort>('/api/auth/zwei-faktor', { token: this.vorlaeufigesToken, code }));
      this.vorlaeufigesToken = undefined;
      this.abschliessen(a);
      return a;
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      if (e?.error?.code === 'SITZUNG_ABGELAUFEN') this.vorlaeufigesToken = undefined;
      throw e;
    }
  }

  zweiFaktorAbbrechen() {
    this.vorlaeufigesToken = undefined;
  }

  private abschliessen(a: LoginAntwort) {
    sessionStorage.setItem(TOKEN_KEY, a.token);
    this.letzterLogin.set(a.letzterLogin);
    this.setzen(a.benutzer!);
  }

  setzen(b: AngemeldeterBenutzer) {
    this.benutzer.set(b);
    document.documentElement.dataset['schrift'] = b.schriftgroesse;
    this.aktivitaet();
    this.timerStarten();
  }

  aktivitaet() {
    this.letzteAktivitaet = Date.now();
    this.restSekunden.set(SESSION_TIMEOUT_MINUTEN * 60);
  }

  private timerStarten() {
    if (this.timerId) return;
    this.timerId = setInterval(() => {
      const rest = Math.max(0, SESSION_TIMEOUT_MINUTEN * 60 - Math.floor((Date.now() - this.letzteAktivitaet) / 1000));
      this.restSekunden.set(rest);
      if (rest === 0) this.abmelden('timeout');
    }, 1000);
  }

  async abmelden(grund?: 'timeout' | 'passwort' | 'manuell') {
    if (this.token) {
      try {
        await firstValueFrom(this.http.post('/api/auth/logout', {}));
      } catch {
        /* ignorieren */
      }
    }
    const ziel = this.anmeldeseite();
    this.lokalBeenden();
    this.router.navigate([ziel], { queryParams: grund && grund !== 'manuell' ? { grund } : {} });
  }

  /** Anmeldeseite der Anwendung, zu der das angemeldete Konto gehört */
  anmeldeseite(): string {
    return this.istPortal() ? '/partnerportal/anmelden' : this.istVitasale() ? '/vertrieb/anmelden' : '/anmelden';
  }

  lokalBeenden() {
    sessionStorage.removeItem(TOKEN_KEY);
    this.benutzer.set(null);
    delete document.documentElement.dataset['schrift'];
    if (this.timerId) clearInterval(this.timerId);
    this.timerId = undefined;
  }
}
