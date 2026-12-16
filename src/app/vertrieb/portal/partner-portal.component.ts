import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatumPipe } from '../../shared/pipes';
import { PARTNER_STIL } from '../partner/partner-bausteine';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { PORTAL_THEMEN, Portalkonto, Portalnachricht, PortalInternApi } from './portal-intern-api.service';

/** Partnerportal im Partner-Detail: Zugänge (einladen, sperren) und Nachrichten mit dem Partner. */
@Component({
  selector: 'vs-partner-portal',
  imports: [FormsModule, RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (meldung(); as m) { <div class="hinweis" [class.erfolg]="!m.fehler" [class.fehler]="m.fehler" role="alert" tabindex="-1" id="pp-meldung">{{ m.text }}</div> }
    <div class="spalten">
      <section class="vs-box">
        <h2>Zugänge zum Partnerportal</h2>
        <table class="tabelle vs-tabelle"><caption class="sr-only">Portalzugänge des Partners</caption>
          <thead><tr><th scope="col">Person</th><th scope="col">Art</th><th scope="col">Status</th><th scope="col">Letzte Anmeldung</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
          <tbody>
            @for (k of konten(); track k.id) {
              <tr><td>{{ k.name }}<div class="leise klein">{{ k.email }}</div></td>
                <td>{{ k.rolleText }}@if (k.vermittlerId) { <div class="leise klein">{{ k.vermittlerId }}</div> }</td>
                <td><span [class.mangel]="k.status === 'GESPERRT'">{{ k.statusText }}</span>@if (k.status === 'AKTIV' && !k.zweiFaktor) { <div class="leise klein">App noch nicht eingerichtet</div> }
                  @if (k.sperrgrund) { <div class="leise klein">{{ k.gesperrtDurch }}: {{ k.sperrgrund }}</div> }</td>
                <td class="nowrap">{{ k.letzteAnmeldung ? (k.letzteAnmeldung | datum: true) : '–' }}</td>
                <td><button type="button" class="btn link klein" (click)="sperren(k)">{{ k.status === 'GESPERRT' ? 'Entsperren' : 'Sperren' }}</button></td></tr>
            } @empty { <tr><td colspan="5" class="leise">Noch kein Zugang.</td></tr> }
          </tbody>
        </table>
        @if (darfPflegen()) {
          <form class="inline mt" (submit)="$event.preventDefault(); einladen()" aria-label="Unternehmenskonto einladen">
            <div class="feld"><label for="pk-vn">Vorname</label><input id="pk-vn" name="vorname" [(ngModel)]="neu.vorname" [attr.aria-invalid]="!!f()['vorname']" /></div>
            <div class="feld"><label for="pk-nn">Nachname</label><input id="pk-nn" name="nachname" [(ngModel)]="neu.nachname" [attr.aria-invalid]="!!f()['nachname']" /></div>
            <div class="feld wachsen"><label for="pk-mail">E-Mail</label><input id="pk-mail" name="email" type="email" [(ngModel)]="neu.email" [attr.aria-invalid]="!!f()['email']" /></div>
            <button type="submit" class="btn klein">Unternehmenskonto einladen</button>
          </form>
          @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
          <p class="hilfe">Vermittlerkonten lädt das Partnerunternehmen im Portal ein.</p>
        }
      </section>
      <section class="vs-box">
        <h2>Nachrichten im Partnerportal</h2>
        <table class="tabelle vs-tabelle"><caption class="sr-only">Nachrichten mit dem Partner</caption>
          <thead><tr><th scope="col">Betreff</th><th scope="col">Thema</th><th scope="col">Status</th><th scope="col">Geändert</th></tr></thead>
          <tbody>
            @for (n of nachrichten(); track n.id) {
              <tr [class.fett]="n.ungelesen"><td><a class="zeile" [routerLink]="['/vertrieb/portalnachrichten', n.id]">{{ n.betreff }}</a><div class="leise klein">{{ n.id }}{{ n.vermittlerId ? ' · ' + n.vermittlerId : '' }}</div></td>
                <td>{{ n.themaText }}</td><td>{{ n.statusText }}</td><td class="nowrap">{{ (n.geaendertAm ?? n.erstelltAm) | datum: true }}</td></tr>
            } @empty { <tr><td colspan="4" class="leise">Noch keine Nachrichten.</td></tr> }
          </tbody>
        </table>
        @if (!schreiben()) { <button type="button" class="btn klein mt" (click)="schreiben.set(true)">Nachricht an den Partner</button> }
        @else {
          <form class="formular mt" (submit)="$event.preventDefault(); senden()" aria-label="Nachricht an den Partner">
            <div class="inline">
              <div class="feld"><label for="pn-thema">Thema</label><select id="pn-thema" name="thema" [(ngModel)]="n.thema">@for (t of themen; track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select></div>
              <div class="feld"><label for="pn-vm">An</label><select id="pn-vm" name="vermittlerId" [(ngModel)]="n.vermittlerId">
                <option value="">Unternehmen</option>@for (v of vermittler(); track v.id) { <option [value]="v.id">{{ v.name }} ({{ v.id }})</option> }</select></div>
              <div class="feld"><label for="pn-bezug">Bezug</label><input id="pn-bezug" name="bezug" placeholder="VN-… oder AB-…" [(ngModel)]="n.bezug" /></div>
            </div>
            <div class="feld"><label for="pn-betreff">Betreff</label><input id="pn-betreff" name="betreff" [(ngModel)]="n.betreff" [attr.aria-invalid]="!!f()['betreff']" /></div>
            <div class="feld"><label for="pn-text">Nachricht</label><textarea id="pn-text" name="text" rows="4" [(ngModel)]="n.text" [attr.aria-invalid]="!!f()['text']"></textarea></div>
            @for (x of fehlerListe(); track x) { <p class="feldfehler">{{ x }}</p> }
            <div class="knopfreihe"><button type="submit" class="btn primaer klein">Senden</button><button type="button" class="btn link klein" (click)="schreiben.set(false)">Abbrechen</button></div>
            <p class="hilfe">Keine Gesundheits- oder Mitgliedsdaten von Interessenten in Nachrichten an Partner.</p>
          </form>
        }
      </section>
    </div>
  `,
  styles: [VS_STIL, PARTNER_STIL, `.formular { display: grid; gap: .5rem; } .feldfehler { color: var(--vp-fehler); font-size: .8rem; margin: 0; } tr.fett td { font-weight: 600; }`],
})
export class PartnerPortalComponent implements OnInit {
  private api = inject(PortalInternApi);
  readonly partnerId = input.required<string>();
  readonly vermittler = input<{ id: string; name: string }[]>([]);
  readonly darfPflegen = input(false);
  readonly konten = signal<Portalkonto[]>([]);
  readonly nachrichten = signal<Portalnachricht[]>([]);
  readonly meldung = signal<{ text: string; fehler: boolean } | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly fehlerListe = computed(() => [...new Set(Object.values(this.f()))]);
  readonly schreiben = signal(false);
  readonly themen = Object.entries(PORTAL_THEMEN);
  neu = { vorname: '', nachname: '', email: '' };
  n = { thema: 'RUECKFRAGE', vermittlerId: '', bezug: '', betreff: '', text: '' };

  async ngOnInit() {
    try {
      const [k, n] = await Promise.all([this.api.konten(this.partnerId()), this.api.nachrichtenZumPartner(this.partnerId())]);
      this.konten.set(k);
      this.nachrichten.set([...n].sort((a, b) => (b.geaendertAm ?? b.erstelltAm).localeCompare(a.geaendertAm ?? a.erstelltAm)));
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  private zeigen(text: string, fehler = false) {
    this.meldung.set({ text, fehler });
    setTimeout(() => document.getElementById('pp-meldung')?.focus());
  }

  async einladen() {
    this.f.set({});
    try {
      await this.api.einladen(this.partnerId(), this.neu);
      this.konten.set(await this.api.konten(this.partnerId()));
      this.zeigen(`${this.neu.vorname} ${this.neu.nachname} erhält eine Einladung per E-Mail.`);
      this.neu = { vorname: '', nachname: '', email: '' };
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.zeigen(x.text, true);
    }
  }

  async sperren(k: Portalkonto) {
    const sperren = k.status !== 'GESPERRT';
    let grund = '';
    if (sperren) {
      grund = prompt(`Portalzugang von ${k.name} sperren – Grund:`) ?? '';
      if (!grund.trim()) return;
    } else if (!confirm(`Portalzugang von ${k.name} entsperren?`)) {
      return;
    }
    try {
      await this.api.sperren(k.id, sperren, grund);
      this.konten.set(await this.api.konten(this.partnerId()));
      this.zeigen(sperren ? 'Der Zugang ist gesperrt; offene Sitzungen sind beendet.' : 'Der Zugang ist entsperrt.');
    } catch (e) {
      this.zeigen(fehlerAus(e).text, true);
    }
  }

  async senden() {
    this.f.set({});
    try {
      await this.api.anPartner(this.partnerId(), this.n);
      this.nachrichten.set(await this.api.nachrichtenZumPartner(this.partnerId()));
      this.n = { thema: 'RUECKFRAGE', vermittlerId: '', bezug: '', betreff: '', text: '' };
      this.schreiben.set(false);
      this.zeigen('Die Nachricht ist im Partnerportal; der Partner wird per E-Mail benachrichtigt.');
    } catch (e) {
      const x = fehlerAus(e);
      this.f.set(x.felder);
      this.zeigen(x.text, true);
    }
  }
}
