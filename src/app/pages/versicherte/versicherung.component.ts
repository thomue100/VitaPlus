import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Versicherungsstatus } from '../../core/api-typen';
import type { Kassenwahlmeldung } from '../../core/models';
import { Api } from '../../core/services/api.service';
import { DatumPipe } from '../../shared/pipes';

const ARTEN: Record<string, string> = { PFLICHT: 'Pflichtversicherung', FREIWILLIG: 'Freiwillige Versicherung', KVDR: 'Krankenversicherung der Rentner', STUDENT: 'Versicherung der Studierenden' };
const BESCHAEFTIGUNG: Record<string, string> = { ANGESTELLT: 'Beschäftigt', SELBSTSTAENDIG: 'Selbstständig', STUDENT: 'Studium', RENTNER: 'Rente' };

@Component({
  selector: 'vp-versicherung',
  imports: [RouterLink, DatumPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Meine Versicherung</h1><p class="leise">Status, Versicherungszeiten und Änderungen Ihrer Lebenssituation</p></div>
      <a class="btn" routerLink="/dokumente">Mitgliedsbescheinigung herunterladen</a></div>
    @if (v(); as v) {
      @if (v.status === 'GEKUENDIGT') { <div class="hinweis warnung">Ihre Mitgliedschaft ist gekündigt und endet am {{ v.mitgliedBis | datum }} @if (v.kuendigungVorgang) { (Vorgang {{ v.kuendigungVorgang }})}.</div> }
      <div class="raster-2">
        <section class="karte hervor"><h2>Versicherungsstatus</h2><dl class="daten">
          <dt>Status</dt><dd><span class="badge" [class.gruen]="v.status === 'AKTIV'" [class.gelb]="v.status === 'GEKUENDIGT'" [class.rot]="v.status === 'BEENDET'">{{ v.status === 'AKTIV' ? 'Versichert' : v.status === 'GEKUENDIGT' ? 'Gekündigt' : 'Beendet' }}</span></dd>
          <dt>Versicherungsart</dt><dd>{{ arten[v.versicherungsart ?? ''] || '–' }}</dd>
          <dt>Tätigkeit</dt><dd>{{ beschaeftigung[v.beschaeftigung] }}{{ v.arbeitgeber ? ' bei ' + v.arbeitgeber : '' }}</dd>
          <dt>Mitglied seit</dt><dd>{{ v.mitgliedSeit | datum }}</dd>
          <dt>Mitglied bis</dt><dd>{{ v.mitgliedBis ? (v.mitgliedBis | datum) : 'unbefristet' }}</dd>
          <dt>Tarif</dt><dd>{{ v.tarifName }}<br /><span class="klein leise">{{ v.tarifBeschreibung }}</span></dd>
          <dt>Pflegeversicherung</dt><dd>VitaPlus Pflegekasse</dd>
          <dt>Krankengeld</dt><dd>{{ v.krankengeldanspruch ? 'mit Anspruch' : 'ohne Anspruch' }}</dd>
        </dl></section>
        <section class="karte"><h2>Versicherungszeiten</h2>
          <ul class="zeitleiste">@for (z of v.zeiten; track z.von) { <li><strong>{{ z.von | datum }} – {{ z.bis ? (z.bis | datum) : 'heute' }}</strong><br />{{ z.art }}, {{ z.kasse }}</li> }</ul>
          @if (v.kundenberater; as k) { <h3>Ihr Ansprechpartner</h3><p>{{ k.name }} (Team {{ k.team }})<br />Telefon {{ k.telefon }}</p> }
        </section>
      </div>
      @if (meldungen().length) {
        <h2>Kassenwechsel</h2>
        @for (m of meldungen(); track m.id) {
          <section class="karte kassenwechsel" [attr.aria-label]="'Wechsel zur ' + m.andereKasse">
            <div class="titel-mit-status"><h3>Wechsel zur {{ m.andereKasse }} <span class="badge blau" title="Die andere Krankenkasse und das Meldeverfahren sind simuliert">Demo</span></h3>
              <span class="badge" [class.gruen]="m.status === 'WIRKSAM'" [class.gelb]="m.status === 'GEMELDET'" [class.blau]="m.status === 'BESTAETIGT'" [class.rot]="m.status === 'ABGELEHNT'">{{ statusText[m.status] }}</span></div>
            <ol class="schritte" aria-label="Ablauf des Meldeverfahrens">
              @for (s of kette; track s[0]) { <li [class.aktiv]="m.status === s[0]" [class.erledigt]="erreicht(m, s[0]) && m.status !== s[0]" [attr.aria-current]="m.status === s[0] ? 'step' : null"><span>{{ s[1] }}</span></li> }
            </ol>
            <dl class="daten">
              <dt>Mitglied der VitaPlus bis</dt><dd>{{ m.endeBisher | datum }}</dd>
              <dt>Mitglied der {{ m.andereKasse }} ab</dt><dd>{{ m.beginnNeu | datum }}</dd>
              @if (m.status === 'GEMELDET') { <dt>Antwort erwartet bis</dt><dd>{{ m.rueckmeldungBis | datum }}</dd> }
              @if (m.ablehnungsgrund) { <dt>Grund</dt><dd>{{ m.ablehnungsgrund }}</dd> }
            </dl>
            <ul class="zeitleiste klein">@for (s of m.verlauf; track $index) { <li><strong>{{ s.datum | datum }} · {{ s.von }}</strong><br />{{ s.text }}</li> }</ul>
          </section>
        }
      }
      <h2>Hat sich etwas geändert?</h2>
      <div class="raster">
        @for (e of verfuegbareEreignisse(); track e[0]) { <a class="kachel" [routerLink]="['/antraege/neu', e[0]]"><span class="titel">{{ e[1] }}</span><br /><span class="klein leise">{{ e[2] }}</span></a> }
      </div>
      <h2>Mitgliedschaft beenden</h2>
      <div class="karte"><p>Sie wechseln zu einer anderen gesetzlichen Krankenkasse? Dann müssen Sie nicht kündigen – die neue Kasse meldet sich bei uns. In allen anderen Fällen können Sie hier kündigen.</p>
        <a class="btn gefahr" routerLink="/antraege/neu/KUENDIGUNG">Mitgliedschaft kündigen</a></div>
    } @else { <p class="lade">Wird geladen …</p> }`,
})
export class VersicherungComponent implements OnInit {
  private api = inject(Api);
  readonly v = signal<Versicherungsstatus | null>(null);
  /** Kassenwechsel im Meldeverfahren mit der simulierten anderen Krankenkasse */
  readonly meldungen = signal<Kassenwahlmeldung[]>([]);
  readonly statusText: Record<string, string> = { GEMELDET: 'Gemeldet', BESTAETIGT: 'Bestätigt', WIRKSAM: 'Wirksam', ABGELEHNT: 'Abgelehnt' };
  readonly kette: [string, string][] = [['GEMELDET', 'Gemeldet'], ['BESTAETIGT', 'Bestätigt'], ['WIRKSAM', 'Wirksam']];
  erreicht(m: Kassenwahlmeldung, stufe: string) {
    const reihe = ['GEMELDET', 'BESTAETIGT', 'WIRKSAM'];
    return m.status !== 'ABGELEHNT' ? reihe.indexOf(m.status) >= reihe.indexOf(stufe) : stufe === 'GEMELDET';
  }
  readonly arten = ARTEN;
  readonly beschaeftigung = BESCHAEFTIGUNG;
  readonly ereignisse: [string, string, string][] = [
    ['ARBEITGEBERWECHSEL', 'Neuer Arbeitgeber', 'Jobwechsel melden'], ['BESCHAEFTIGUNGSENDE', 'Beschäftigung endet', 'Kündigung, Befristung, Aufhebung'],
    ['SELBSTSTAENDIGKEIT', 'Selbstständigkeit', 'Beginn oder Ende melden'], ['STUDIUM', 'Studium', 'Studienbescheinigung einreichen'],
    ['AUSBILDUNG', 'Ausbildung', 'Ausbildungsbeginn mitteilen'], ['RENTE', 'Rente', 'Renteneintritt melden'],
    ['AUSLAND', 'Auslandsaufenthalt', 'Studium, Arbeit oder Umzug ins Ausland'], ['ELTERNZEIT', 'Elternzeit', 'Elternzeit mitteilen'],
    ['EINKOMMEN', 'Einkommen', 'Einkommensänderung mitteilen'],
  ];

  /** Codes der Anträge, die der Person zur Verfügung stehen: Nur diese werden als Änderung angeboten */
  private readonly verfuegbar = signal<Set<string>>(new Set());
  readonly verfuegbareEreignisse = computed(() => this.ereignisse.filter(e => this.verfuegbar().has(e[0])));

  async ngOnInit() {
    const [v, formulare, meldungen] = await Promise.all([this.api.get<Versicherungsstatus>('/api/versicherung'),
      this.api.get<{ code: string; verfuegbar: boolean }[]>('/api/formulare'), this.api.get<Kassenwahlmeldung[]>('/api/kassenwahl/meldungen').catch(() => [])]);
    this.meldungen.set(meldungen);
    this.verfuegbar.set(new Set(formulare.filter(f => f.verfuegbar).map(f => f.code)));
    this.v.set(v);
  }
}
