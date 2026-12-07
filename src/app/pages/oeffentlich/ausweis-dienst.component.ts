import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/services/api.service';
import { fehlertext } from '../../core/services/auth.interceptor';
import { anEchtesBackend } from '../../core/laufzeit';
import { apiFehler } from '../../core/api-typen';

interface Testausweis { id: string; name: string; dokument: string; nummer: string; gesperrt: boolean; fehlversuche: number }

const ZWECK_TEXT: Record<string, string> = {
  ANMELDUNG_EID: 'Anmeldung bei der Online-Geschäftsstelle',
  ANMELDUNG_GESUNDHEITSID: 'Anmeldung mit Ihrer GesundheitsID',
  GESUNDHEITSID: 'Einrichtung Ihrer GesundheitsID',
};

/**
 * Simulierter Identitätsdienst (Demo) im Stil der AusweisApp: Anbieter und Daten bestätigen, Ausweis auflegen, PIN eingeben.
 * Nach Erfolg zurück zur Online-Geschäftsstelle mit einmaligem Code.
 */
@Component({
  selector: 'vp-ausweis-dienst',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ausweis-dienst">
      <p class="demo-band" role="note"><strong>Demo</strong> – simulierter Identitätsdienst. Es werden keine echten Ausweise gelesen.</p>
      <section class="karte">
        <p class="klein leise">Online-Ausweis · Identitätsdienst</p>
        <ol class="schritte" aria-label="Fortschritt">
          @for (s of ['Anbieter', 'Ausweis', 'PIN', 'Fertig']; track s; let i = $index) {
            <li [class.aktiv]="schritt() === i + 1" [class.erledigt]="schritt() > i + 1" [attr.aria-current]="schritt() === i + 1 ? 'step' : null">{{ s }}</li>
          }
        </ol>
        @if (!verfuegbar) {
          <h1>Nicht verfügbar</h1>
          <p>Der Identitätsdienst steht in der Simulation nicht zur Verfügung. Nutzen Sie dort die vereinfachte Identifizierung.</p>
          <a class="btn" routerLink="/anmelden">Zurück</a>
        } @else {
          @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
          @switch (schritt()) {
            @case (1) {
              <h1>Ihre Identität bestätigen</h1>
              <dl class="daten">
                <dt>Anbieter</dt><dd>VitaPlus Online-Geschäftsstelle</dd>
                <dt>Zweck</dt><dd>{{ zweckText() }}</dd>
                <dt>Angefragte Daten</dt><dd>{{ vorgang()?.daten?.join(', ') || 'Vor- und Nachname, Geburtsdatum, Anschrift, Dokumentart' }}</dd>
              </dl>
              <p class="klein leise">Die Daten werden nur für diesen Zweck übermittelt.</p>
              <div class="aktionen"><button class="btn primaer" type="button" (click)="starten()" [disabled]="laedt()">Weiter zur Ausweisprüfung</button>
                <button class="btn" type="button" (click)="abbrechen()">Abbrechen</button></div>
            }
            @case (2) {
              <h1>Ausweis auflegen</h1>
              <div class="ausweis-bild" aria-hidden="true">🪪</div>
              <p>Legen Sie Ihren Ausweis auf das Kartenlesegerät oder halten Sie ihn an die Rückseite Ihres Smartphones.</p>
              <p class="klein leise">Demo: Wählen Sie einen Testausweis – das simuliert das Auflegen. Die PINs stehen im Demo-Bereich unter „Testausweise“.</p>
              <ul class="liste-ohne testausweise">
                @for (a of ausweise(); track a.id) {
                  <li><button type="button" class="btn breit" (click)="auflegen(a)" [disabled]="laedt()">
                    <span>{{ a.name }}</span> <span class="klein leise">{{ a.dokument }} · {{ a.nummer }}</span>
                    @if (a.gesperrt) { <span class="badge rot">PIN gesperrt</span> }</button></li>
                }
              </ul>
              <div class="aktionen"><button class="btn" type="button" (click)="abbrechen()">Abbrechen</button></div>
            }
            @case (3) {
              <h1>PIN eingeben</h1>
              <p>Ausweis erkannt: {{ gewaehlt()?.name }}. Geben Sie Ihre 6-stellige PIN ein.</p>
              <form (ngSubmit)="pinSenden()">
                <div class="feld"><label for="eid-pin" class="pflicht">Ausweis-PIN</label>
                  <input id="eid-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" [(ngModel)]="pin"
                    [attr.aria-invalid]="fehler() ? true : null" [attr.aria-describedby]="'eid-versuche'" /></div>
                <p id="eid-versuche" class="klein leise">Verbleibende Versuche: {{ versuche() }}. Nach drei falschen Eingaben ist die PIN gesperrt.</p>
                <div class="aktionen"><button class="btn primaer" type="submit" [disabled]="laedt() || pin.length !== 6">Bestätigen</button>
                  <button class="btn" type="button" (click)="abbrechen()">Abbrechen</button></div>
              </form>
            }
            @case (4) {
              <h1>Identität bestätigt</h1>
              <p>Sie werden zur Online-Geschäftsstelle zurückgeleitet …</p>
            }
          }
        }
      </section>
    </div>`,
  styles: [`
    .ausweis-dienst { max-width: 600px; margin: 0 auto; }
    .ausweis-dienst .karte { border-top: 6px solid #1d5d99; }
    .demo-band { background: var(--vp-warnung-hell, #fff4d6); border: 1px dashed var(--vp-warnung, #8a5a00); padding: .4rem .75rem; border-radius: 6px; }
    .schritte { display: flex; gap: .5rem; list-style: none; padding: 0; margin: .5rem 0 1rem; flex-wrap: wrap; }
    .schritte li { padding: .2rem .6rem; border-radius: 999px; background: var(--vp-flaeche, #eef2f5); font-size: .85rem; }
    .schritte li.aktiv { background: #1d5d99; color: #fff; }
    .schritte li.erledigt { text-decoration: line-through; opacity: .7; }
    .ausweis-bild { font-size: 3rem; text-align: center; }
    .testausweise li { margin: .35rem 0; }
    .testausweise .btn { display: flex; justify-content: space-between; gap: .5rem; flex-wrap: wrap; text-align: left; }
  `],
})
export class AusweisDienstComponent implements OnInit {
  private api = inject(Api);
  private router = inject(Router);
  readonly zweck = input<string>('ANMELDUNG_EID');
  readonly verfuegbar = anEchtesBackend('POST', '/api/demo-idp/vorgaenge');
  readonly schritt = signal(1);
  readonly fehler = signal<string | null>(null);
  readonly laedt = signal(false);
  readonly vorgang = signal<{ id: string; daten: string[] } | null>(null);
  readonly ausweise = signal<Testausweis[]>([]);
  readonly gewaehlt = signal<Testausweis | null>(null);
  readonly versuche = signal(3);
  readonly zweckText = computed(() => ZWECK_TEXT[this.zweck()] ?? ZWECK_TEXT['ANMELDUNG_EID']);
  pin = '';

  ngOnInit() {
    if (!ZWECK_TEXT[this.zweck()]) this.fehler.set('Unbekannter Zweck der Identifizierung.');
  }

  private async schrittAusfuehren(arbeit: () => Promise<void>) {
    this.laedt.set(true);
    this.fehler.set(null);
    try {
      await arbeit();
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      this.fehler.set(fehlertext(e));
      if (e?.status === 410) this.schritt.set(1);
    } finally {
      this.laedt.set(false);
    }
  }

  starten() {
    return this.schrittAusfuehren(async () => {
      this.vorgang.set(await this.api.post('/api/demo-idp/vorgaenge', { zweck: this.zweck() }));
      this.ausweise.set(await this.api.get('/api/demo-idp/ausweise'));
      this.schritt.set(2);
    });
  }

  auflegen(a: Testausweis) {
    return this.schrittAusfuehren(async () => {
      const r = await this.api.post<{ verbleibendeVersuche: number }>(`/api/demo-idp/vorgaenge/${this.vorgang()!.id}/ausweis`, { ausweisId: a.id });
      this.gewaehlt.set(a);
      this.versuche.set(r.verbleibendeVersuche);
      this.pin = '';
      this.schritt.set(3);
    });
  }

  pinSenden() {
    return this.schrittAusfuehren(async () => {
      try {
        const r = await this.api.post<{ code: string; zweck: string }>(`/api/demo-idp/vorgaenge/${this.vorgang()!.id}/pin`, { pin: this.pin });
        this.schritt.set(4);
        const ziel = r.zweck === 'GESUNDHEITSID'
          ? { pfad: '/epa', query: { gesundheitsidCode: r.code } }
          : { pfad: '/anmelden/ausweis', query: { code: r.code, verfahren: r.zweck === 'ANMELDUNG_GESUNDHEITSID' ? 'GESUNDHEITSID' : 'EID' } };
        setTimeout(() => this.router.navigate([ziel.pfad], { queryParams: ziel.query, replaceUrl: true }), 600);
      } catch (ausnahme) {
        const e = apiFehler(ausnahme);
        this.pin = '';
        const m = /Verbleibende Versuche: (\d)/.exec(fehlertext(e));
        if (m) this.versuche.set(Number(m[1]));
        if (e?.status === 423) this.versuche.set(0);
        throw e;
      }
    });
  }

  abbrechen() {
    this.router.navigate([this.zweck() === 'GESUNDHEITSID' ? '/epa' : '/anmelden']);
  }
}
