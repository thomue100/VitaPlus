import { ChangeDetectionStrategy, Component, computed, inject, OnInit, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AUTO_GENEHMIGUNG_BIS, ERSTATTUNGEN, RECHNUNG_MAX_ALTER_MONATE } from '../../core/konfiguration';
import { Anhang, Vorgang } from '../../core/models';
import { fehlertext } from '../../core/services/auth.interceptor';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { SitzungService } from '../../core/services/sitzung.service';
import { UiService } from '../../core/services/ui.service';
import { Budget, Person, VorgangApi } from '../../core/services/vorgang-api.service';
import { berechneErstattung } from '../../core/util/berechnungen';
import { addMonate, alterAm, heute, toIso } from '../../core/util/datum';
import { anEchtesBackend } from '../../core/laufzeit';
import { Api } from '../../core/services/api.service';
import { DateienComponent, FeldfehlerComponent, StatusComponent } from '../../shared/bausteine';
import { EuroPipe } from '../../shared/pipes';
import { serverfehlerSetzen, VpValidatoren } from '../../shared/validatoren';
import { DatumEingabeComponent } from '../../shared/datum-eingabe.component';
import { apiFehler } from '../../core/api-typen';

@Component({
  selector: 'vp-erstattung',
  imports: [DatumEingabeComponent, ReactiveFormsModule, RouterLink, FeldfehlerComponent, DateienComponent, StatusComponent, EuroPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="seitenkopf"><div><h1>Kostenerstattung</h1><p class="leise">Reichen Sie Rechnungen für Zusatzleistungen Ihres Tarifs ein.</p></div>
      <a class="btn" routerLink="/rechner/erstattung">Erstattungsrechner</a></div>

    @if (!sitzung.benutzer()?.bank) {
      <div class="hinweis warnung" role="alert">Für Erstattungen benötigen wir Ihre Bankverbindung. <a routerLink="/profil">Jetzt hinterlegen</a></div>
    }

    @if (ergebnis(); as v) {
      <div class="karte hervor" role="status">
        <h2>{{ v.status === 'GENEHMIGT' ? 'Ihre Erstattung ist genehmigt!' : 'Vielen Dank – Ihre Rechnung ist eingegangen' }}</h2>
        <p>Vorgangsnummer <strong>{{ v.vorgangsnummer }}</strong>, <vp-status [wert]="v.status" /></p>
        @if (v.status === 'GENEHMIGT') { <p>Wir überweisen Ihnen {{ v.betragErstattet | euro }} in den nächsten Tagen.</p> }
        @else { <p>Voraussichtliche Erstattung: {{ v.daten['voraussichtlich'] | euro }}. Die Bearbeitung dauert in der Regel 5 bis 10 Werktage.</p> }
        <div class="aktionen"><a class="btn primaer" [routerLink]="['/vorgaenge', v.id]">Zum Vorgang</a><button class="btn" type="button" (click)="neu()">Weitere Rechnung einreichen</button></div>
      </div>
    } @else {
      <div class="raster-2">
        <form class="karte" [formGroup]="form" (ngSubmit)="einreichen()" novalidate>
          <div class="feldgruppe">
            <div class="feld breit"><label for="er-leistung" class="pflicht">Leistung</label>
              <select id="er-leistung" formControlName="leistung"><option value="">Bitte wählen</option>
                @for (r of regeln; track r.code) { <option [value]="r.code" [disabled]="r.quote[tarif()] === 0">{{ r.bezeichnung }}{{ r.quote[tarif()] === 0 ? ' (nicht in Ihrem Tarif)' : '' }}</option> }</select>
              <vp-feldfehler [control]="form.controls.leistung" />
              @if (regel()?.hinweis) { <span class="hilfe">{{ regel()?.hinweis }}</span> }</div>
            <div class="feld"><label for="er-person" class="pflicht">Behandelte Person</label>
              <select id="er-person" formControlName="patientId">@for (p of personen(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></div>
            <div class="feld"><label for="er-datum" class="pflicht">Rechnungsdatum</label><vp-datum id="er-datum" formControlName="rechnungsdatum" [min]="minDatum" [max]="maxDatum" />
              <vp-feldfehler [control]="form.controls.rechnungsdatum" /></div>
            <div class="feld"><label for="er-nr" class="pflicht">Rechnungsnummer</label><input id="er-nr" formControlName="rechnungsnummer" /><vp-feldfehler [control]="form.controls.rechnungsnummer" /></div>
            <div class="feld"><label for="er-betrag" class="pflicht">Rechnungsbetrag (€)</label><input id="er-betrag" type="number" min="0.01" step="0.01" formControlName="betrag" inputmode="decimal" />
              <vp-feldfehler [control]="form.controls.betrag" /></div>
            <div class="feld breit"><label for="er-le" class="pflicht">Praxis / Leistungserbringer</label><input id="er-le" formControlName="leistungserbringer" /><vp-feldfehler [control]="form.controls.leistungserbringer" /></div>
            @if (form.value.leistung === 'OSTEO') {
              <div class="feld"><label for="er-sitz">Anzahl Sitzungen auf der Rechnung</label><input id="er-sitz" type="number" min="1" max="6" formControlName="sitzungen" /></div>
              <label class="auswahl"><input type="checkbox" formControlName="verordnungVorhanden" /> <span class="pflicht">Eine ärztliche Verordnung liegt vor</span></label>
            }
            @if (form.value.leistung === 'REISEIMPF') {
              <div class="feld"><label for="er-ziel" class="pflicht">Reiseziel</label><input id="er-ziel" formControlName="reiseziel" /><vp-feldfehler [control]="form.controls.reiseziel" /></div>
            }
            <div class="feld breit"><label for="er-bem">Bemerkung (optional)</label><textarea id="er-bem" formControlName="bemerkung" maxlength="500" rows="2"></textarea></div>
            <div class="breit"><vp-dateien label="Rechnung und Belege" [pflicht]="true" [max]="5" [(dateien)]="belege" (dateienChange)="belegeGeaendert($event)" /></div>
          </div>
          @if (belegHinweis(); as h) {
            <div class="hinweis" [class.info]="!h.duplikat" [class.warnung]="!!h.duplikat" role="status">
              @if (h.duplikat) { <strong>{{ h.duplikat }}</strong><br /> }
              {{ h.text }}@if (h.uebernommen.length) { <br /><span class="klein">Übernommen: {{ h.uebernommen.join(', ') }}</span> }
            </div>
          }
          @if (belegFehler()) { <div class="hinweis fehler">Bitte laden Sie mindestens einen Beleg hoch.</div> }
          @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
          <div class="aktionen"><button class="btn primaer" type="submit" [disabled]="sendet() || !sitzung.benutzer()?.bank">Rechnung einreichen</button></div>
        </form>

        <aside class="karte hervor" aria-live="polite">
          <h2>Ihre voraussichtliche Erstattung</h2>
          @if (vorschau(); as v) {
            <p class="kennzahl">{{ v.betrag | euro }}</p>
            @for (g of v.gruende; track g) { <div class="hinweis warnung klein">{{ g }}</div> }
            @if (budget(); as b) {
              <dl class="daten klein">
                <dt>Erstattungssatz</dt><dd>{{ b.quote }} %</dd>
                <dt>Jahresbudget {{ b.jahr }}</dt><dd>{{ b.jahresMax | euro }}</dd>
                <dt>Bereits verbraucht</dt><dd>{{ b.bereitsErstattet | euro }}</dd>
                @if (b.maxAnzahl) { <dt>Inanspruchnahmen</dt><dd>{{ b.anzahl }} von {{ b.maxAnzahl }}</dd> }
              </dl>
            }
            @if (v.moeglich && v.betrag <= autoGrenze && form.value.patientId === 'SELBST') { <p class="klein">Beträge bis {{ autoGrenze | euro }} genehmigen wir in der Regel sofort.</p> }
          } @else { <p class="leise">Wählen Sie eine Leistung und geben Sie den Rechnungsbetrag ein.</p> }
          <p class="klein leise">Rechnungen können bis zu {{ maxMonate }} Monate nach Rechnungsdatum eingereicht werden.</p>
        </aside>
      </div>
    }`,
})
export class ErstattungComponent implements OnInit, HatUngespeicherteAenderungen {
  readonly sitzung = inject(SitzungService);
  private api = inject(VorgangApi);
  private ui = inject(UiService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly regeln = ERSTATTUNGEN;
  readonly autoGrenze = AUTO_GENEHMIGUNG_BIS;
  readonly maxMonate = RECHNUNG_MAX_ALTER_MONATE;
  readonly minDatum = toIso(addMonate(heute(), -RECHNUNG_MAX_ALTER_MONATE));
  readonly maxDatum = toIso(heute());
  readonly tarif = computed(() => this.sitzung.benutzer()!.tarif);
  readonly personen = signal<Person[]>([]);
  readonly belege = signal<Anhang[]>([]);
  readonly ergebnis = signal<Vorgang | null>(null);
  readonly fehler = signal<string | null>(null);
  readonly sendet = signal(false);
  readonly belegFehler = signal(false);
  /** Ergebnis der automatischen Belegerkennung (nur echtes Backend) */
  readonly belegHinweis = signal<{ text: string; duplikat: string | null; uebernommen: string[] } | null>(null);
  private readonly belegleser = anEchtesBackend('POST', '/api/erstattung/beleg');
  private readonly gelesen = new Set<string>();
  private gApi = inject(Api);

  form = this.fb.nonNullable.group({
    leistung: ['', Validators.required], patientId: ['SELBST'], rechnungsdatum: ['', [Validators.required, VpValidatoren.nichtZukunft]],
    rechnungsnummer: ['', [Validators.required, Validators.maxLength(40)]], betrag: [null as number | null, [Validators.required, Validators.min(0.01), Validators.max(10000)]],
    leistungserbringer: ['', [Validators.required, Validators.maxLength(120)]], sitzungen: [1], verordnungVorhanden: [false], reiseziel: [''], bemerkung: [''],
  });

  /** Aktuelle Eingaben – ab dem ersten Moment (nicht erst nach dem Laden der Personen) */
  readonly werte = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Budget hängt nur von Leistung, Person und Jahr ab – nicht bei jedem Tastendruck neu laden */
  private readonly budgetSchluessel = computed(
    () => {
      const w = this.werte();
      if (!w.leistung) return undefined;
      return { leistung: w.leistung, person: w.patientId || 'SELBST', jahr: (w.rechnungsdatum || toIso(heute())).substring(0, 4) };
    },
    { equal: (a, b) => a?.leistung === b?.leistung && a?.person === b?.person && a?.jahr === b?.jahr },
  );
  /** Lädt das Budget; eine veraltete Antwort (Leistung inzwischen gewechselt) wird verworfen */
  private readonly budgetRessource = resource({
    params: () => this.budgetSchluessel(),
    loader: ({ params }) => this.api.budget(params.leistung, params.person, params.jahr),
  });
  readonly budget = computed<Budget | null>(() => (this.budgetRessource.hasValue() ? this.budgetRessource.value() : null));

  readonly regel = computed(() => ERSTATTUNGEN.find(r => r.code === this.werte().leistung));
  readonly vorschau = computed(() => {
    const w = this.werte();
    const b = this.budget();
    if (!w.leistung || !w.betrag) return null;
    const person = this.personen().find(p => p.id === w.patientId);
    const alter = person ? alterAm(person.geburtsdatum) : 30;
    return berechneErstattung(w.leistung, this.tarif(), Number(w.betrag), b?.bereitsErstattet || 0, b?.anzahl || 0, alter);
  });

  /** Neu hochgeladene Belege lesen und leere Felder mit dem Vorschlag füllen */
  async belegeGeaendert(liste: Anhang[]) {
    if (!this.belegleser) return;
    for (const a of liste) {
      if (this.gelesen.has(a.id)) continue;
      this.gelesen.add(a.id);
      try {
        const r = await this.gApi.post<{ lesbar: boolean; hinweis: string | null; duplikat: string | null;
          vorschlag: { betrag: number | null; rechnungsdatum: string | null; rechnungsnummer: string | null; leistungserbringer: string | null } }>(
          '/api/erstattung/beleg', { dateiId: a.id });
        const uebernommen: string[] = [];
        const c = this.form.controls;
        const setzen = (name: string, feld: { value: unknown; setValue: (v: any) => void; markAsDirty: () => void }, wert: unknown) => {
          if (wert === null || wert === undefined || wert === '' || (feld.value !== null && feld.value !== '')) return;
          feld.setValue(wert);
          feld.markAsDirty();
          uebernommen.push(name);
        };
        setzen('Rechnungsdatum', c.rechnungsdatum, r.vorschlag.rechnungsdatum);
        setzen('Rechnungsnummer', c.rechnungsnummer, r.vorschlag.rechnungsnummer);
        setzen('Rechnungsbetrag', c.betrag, r.vorschlag.betrag);
        setzen('Leistungserbringer', c.leistungserbringer, r.vorschlag.leistungserbringer);
        this.belegHinweis.set({ text: r.hinweis ?? '', duplikat: r.duplikat, uebernommen });
      } catch {
        // Erkennung ist ein Komfort – Fehler blockieren das Einreichen nicht
      }
    }
  }

  async ngOnInit() {
    // Vor dem ersten await abonnieren: Eingaben während des Ladens dürfen nicht verloren gehen
    this.form.controls.leistung.valueChanges.subscribe(l => {
      this.form.controls.reiseziel.setValidators(l === 'REISEIMPF' ? Validators.required : null);
      this.form.controls.reiseziel.updateValueAndValidity({ emitEvent: false });
    });
    this.personen.set(await this.api.personen());
  }

  ungespeichert() {
    return this.form.dirty && !this.ergebnis();
  }

  async einreichen() {
    this.form.markAllAsTouched();
    this.belegFehler.set(!this.belege().length);
    if (this.form.invalid || !this.belege().length) return;
    this.sendet.set(true);
    this.fehler.set(null);
    try {
      const v = await this.api.erstattung({ ...this.form.getRawValue(), anhaenge: this.belege() });
      this.ergebnis.set(v);
      this.form.markAsPristine();
    } catch (ausnahme) {
      const e = apiFehler(ausnahme);
      if (e?.error?.code === 'BANK_FEHLT') {
        this.ui.fehler(fehlertext(e));
        this.router.navigate(['/profil']);
        return;
      }
      if (!serverfehlerSetzen(this.form, e)) this.fehler.set(fehlertext(e));
    } finally {
      this.sendet.set(false);
    }
  }

  neu() {
    this.ergebnis.set(null);
    this.form.reset({ leistung: '', patientId: 'SELBST', sitzungen: 1, verordnungVorhanden: false });
    this.belege.set([]);
    // Budget: Leistung ist jetzt leer → Resource ruht; bei erneuter Auswahl wird der verbrauchte Betrag frisch geladen
  }
}
