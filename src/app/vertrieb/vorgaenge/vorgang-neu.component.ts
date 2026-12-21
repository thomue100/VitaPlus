import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HatUngespeicherteAenderungen } from '../../core/services/guards';
import { SitzungService } from '../../core/services/sitzung.service';
import { Beschwerdekataloge, BeschwerdenApi } from '../beschwerden/beschwerden-api.service';
import { UiService } from '../../core/services/ui.service';
import { SymbolComponent } from '../../shared/symbol.component';
import { KundenApi, KundenVorgang } from '../kunden/kunden-api.service';
import { fehlerAus, VS_STIL } from '../vertrieb-bausteine';
import { NeuerVorgang, VorgaengeApi, Vorgangskataloge } from './vorgaenge-api.service';
import { VORGANG_STIL } from './vorgang-stil';

/**
 * Vorgang anlegen – aus dem Arbeitskorb, der Versichertenübersicht (?kunde=) oder einem Kontakt (?kunde=&kontakt=).
 * Abteilung und Frist ergeben sich aus der Vorgangsart; ein Antrag im Fachsystem lässt sich verknüpfen (nur Anzeige des Stands).
 */
@Component({
  selector: 'vs-vorgang-neu',
  imports: [FormsModule, RouterLink, SymbolComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vs-seitenkopf">
      <h1>Vorgang anlegen</h1>
      <div class="rechts"><a class="btn klein" [routerLink]="zurueck()">Abbrechen</a></div>
    </div>
    @if (fehler()) { <div class="hinweis fehler" role="alert">{{ fehler() }}</div> }
    <form class="vs-box formular-dicht neu" (submit)="$event.preventDefault(); speichern()" aria-label="Neuer Vorgang" novalidate>
      <div class="zwei">
        <div class="feld"><label for="vn-kunde">Kunden-ID <span aria-hidden="true">*</span></label>
          <span class="mit-knopf">
            <input id="vn-kunde" name="kundenId" [(ngModel)]="d.kundenId" (ngModelChange)="geaendert = true; person.set(null)" placeholder="K-…"
              [attr.aria-invalid]="f()['kundenId'] ? true : null" [attr.aria-describedby]="f()['kundenId'] ? 'vn-kunde-f' : 'vn-person'" />
            <button type="button" class="btn klein" (click)="personLaden()">Prüfen</button>
          </span>
          @if (f()['kundenId']) { <span id="vn-kunde-f" class="feldfehler">{{ f()['kundenId'] }}</span> }
          <span id="vn-person" class="klein" [class.leise]="!person()" role="status">@if (person(); as p) { <strong>{{ p }}</strong> } @else { Person über die Kunden-ID prüfen }</span>
        </div>
        <div class="feld"><label for="vn-art">Vorgangsart <span aria-hidden="true">*</span></label>
          <select id="vn-art" name="art" [(ngModel)]="d.art" (ngModelChange)="artGewaehlt()" [attr.aria-invalid]="f()['art'] ? true : null" aria-describedby="vn-art-h">
            <option value="">Bitte wählen</option>
            @for (a of arten(); track a.code) { <option [value]="a.code">{{ a.name }}{{ a.leistungsbezug ? ' (Leistungsbezug)' : '' }}</option> }
          </select>
          <span id="vn-art-h" class="klein leise">@if (art(); as a) { Frist {{ a.fristArbeitstage }} Arbeitstage (bei Priorität Normal) · Workflow „{{ workflowName(a.workflow) }}“@if (a.rechtsgrundlage) { · {{ a.rechtsgrundlage }} } }
            @else if (!katalog()?.rechte?.leistungsbezug) { Vorgänge mit Leistungsbezug legt die Kundenberatung an. }</span>
          @if (f()['art']) { <span class="feldfehler">{{ f()['art'] }}</span> }
        </div>
      </div>
      <div class="feld"><label for="vn-titel">Titel <span aria-hidden="true">*</span></label>
        <input id="vn-titel" name="titel" [(ngModel)]="d.titel" (ngModelChange)="geaendert = true" [maxlength]="katalog()?.grenzen?.titel ?? 150"
          [attr.aria-invalid]="f()['titel'] ? true : null" [attr.aria-describedby]="f()['titel'] ? 'vn-titel-f' : null" />
        @if (f()['titel']) { <span id="vn-titel-f" class="feldfehler">{{ f()['titel'] }}</span> }</div>
      @if (kiVorbelegt) { <p class="hinweis klein" id="vn-ki" role="note"><span class="ki-marke">KI</span> Vorbelegt aus den übernommenen Angaben eines Dokuments – bitte Vorgangsart, Titel und Beschreibung prüfen.</p> }
      <div class="feld"><label for="vn-text">Beschreibung</label>
        <textarea id="vn-text" name="beschreibung" rows="3" [(ngModel)]="d.beschreibung" (ngModelChange)="geaendert = true" [maxlength]="katalog()?.grenzen?.text ?? 5000"></textarea></div>
      @if (istBeschwerde()) {
        <fieldset class="beschwerdefelder">
          <legend>Beschwerde</legend>
          <div class="zwei">
            <div class="feld"><label for="vn-kategorie">Kategorie</label>
              <select id="vn-kategorie" name="kategorie" [(ngModel)]="d.kategorie" [attr.aria-invalid]="f()['kategorie'] ? true : null">
                <option value="">später festlegen</option>
                @for (x of liste('kategorien'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select>
              @if (f()['kategorie']) { <span class="feldfehler">{{ f()['kategorie'] }}</span> }</div>
            <div class="feld"><label for="vn-kanal">Eingangskanal</label>
              <select id="vn-kanal" name="kanal" [(ngModel)]="d.kanal" aria-describedby="vn-kanal-h">
                <option value="">{{ d.kontaktId ? 'wie der Kontakt' : 'Bitte wählen' }}</option>
                @for (x of liste('kanaele'); track x[0]) { <option [value]="x[0]">{{ x[1] }}</option> }</select>
              <span id="vn-kanal-h" class="klein leise">Eingangsbestätigung binnen {{ bk()?.grenzen?.bestaetigungArbeitstage ?? 2 }} Arbeitstagen.</span></div>
          </div>
          <label class="haken"><input type="checkbox" id="vn-aufsicht" name="aufsicht" [(ngModel)]="d.aufsicht" /> Über die Aufsichtsbehörde eingegangen (Priorität mindestens Hoch)</label>
          @if (frueher().length) {
            <p class="klein warn-t" id="vn-wiederholung">Wiederholungsbeschwerde: {{ frueher().length }} frühere Beschwerde(n) in {{ bk()?.grenzen?.wiederholungMonate ?? 12 }} Monaten
              ({{ frueher().join(', ') }}) – Priorität mindestens Hoch.</p>
          }
        </fieldset>
      }
      <div class="drei">
        <div class="feld"><label for="vn-prio">Priorität</label>
          <select id="vn-prio" name="prioritaet" [(ngModel)]="d.prioritaet">
            @for (p of prioListe(); track p[0]) { <option [value]="p[0]">{{ p[1] }}</option> }</select></div>
        <div class="feld"><label for="vn-abt">Abteilung</label>
          <select id="vn-abt" name="abteilung" [(ngModel)]="d.abteilung">
            @for (a of abtListe(); track a[0]) { <option [value]="a[0]">{{ a[1] }}</option> }</select></div>
        <div class="feld"><label for="vn-bearb">Bearbeitung</label>
          <select id="vn-bearb" name="bearbeiterId" [(ngModel)]="d.bearbeiterId" [attr.aria-invalid]="f()['bearbeiterId'] ? true : null">
            <option value="">Noch niemandem zuweisen</option>
            @for (m of zuweisbar(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select>
          @if (f()['bearbeiterId']) { <span class="feldfehler">{{ f()['bearbeiterId'] }}</span> }</div>
      </div>
      @if (fachvorgaenge().length) {
        <div class="feld"><label for="vn-fach">Antrag im Fachsystem (optional)</label>
          <select id="vn-fach" name="fachvorgangId" [(ngModel)]="d.fachvorgangId" aria-describedby="vn-fach-h"><option value="">Keiner</option>
            @for (v of fachvorgaenge(); track v.id) { <option [value]="v.id">{{ v.nummer }} – {{ v.typText }}{{ v.titel ? ': ' + v.titel : '' }} ({{ v.statusText }})</option> }</select>
          <span id="vn-fach-h" class="klein leise">Über die Leistung entscheidet die Sachbearbeitung im Fachsystem; der Vorgang zeigt nur deren Stand.</span></div>
      }
      @if (d.kontaktId) { <p class="klein leise">Der Kontakt {{ d.kontaktId }} wird mit dem neuen Vorgang verknüpft.</p> }
      <div class="knoepfe">
        <button type="submit" class="btn primaer" [disabled]="arbeitet()"><vp-symbol name="check" [groesse]="16" /> Vorgang anlegen</button>
      </div>
    </form>
  `,
  styles: [VS_STIL, VORGANG_STIL, `
    .ki-marke { background: #6b4fbb; color: #fff; border-radius: 999px; padding: 0 .4rem; font-size: .72rem; font-weight: 600; }
    .neu { max-width: 60rem; }
    .mit-knopf { display: flex; gap: .4rem; }
    .mit-knopf input { flex: 1; }
    .beschwerdefelder { border: 1px solid var(--vp-rand); border-radius: 8px; padding: .5rem .75rem .25rem; margin: 0 0 .5rem; }
    .beschwerdefelder legend { font-weight: 600; padding: 0 .3rem; }
    .haken { display: flex; gap: .4rem; align-items: center; margin: .25rem 0 .5rem; }
  `],
})
export class VorgangNeuComponent implements OnInit, HatUngespeicherteAenderungen {
  private api = inject(VorgaengeApi);
  private kunden = inject(KundenApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ui = inject(UiService);
  private cdr = inject(ChangeDetectorRef);
  private sitzung = inject(SitzungService);
  private beschwerden = inject(BeschwerdenApi);

  readonly katalog = signal<Vorgangskataloge | null>(null);
  readonly person = signal<string | null>(null);
  readonly fachvorgaenge = signal<KundenVorgang[]>([]);
  readonly fehler = signal<string | null>(null);
  readonly f = signal<Record<string, string>>({});
  readonly arbeitet = signal(false);
  readonly artCode = signal('');
  readonly bk = signal<Beschwerdekataloge | null>(null);
  readonly frueher = signal<string[]>([]);
  /** Das Beschwerdemanagement hat keine 360°-Sicht; es prüft die Person über die Beschwerde-Schnittstelle. */
  readonly bm = computed(() => this.sitzung.benutzer()?.rolle === 'BESCHWERDEMANAGEMENT');
  readonly istBeschwerde = computed(() => this.artCode() === 'BESCHWERDE');
  geaendert = false;
  kiVorbelegt = false;
  private gespeichert = false;
  d: NeuerVorgang = { kundenId: '', art: '', titel: '', beschreibung: '', prioritaet: 'NORMAL', abteilung: '', bearbeiterId: '', fachvorgangId: '', kontaktId: '',
    kategorie: '', kanal: '', aufsicht: false };

  readonly arten = computed(() => (this.katalog()?.arten ?? []).filter(a => a.aktiv));
  readonly art = computed(() => this.arten().find(a => a.code === this.artCode()) ?? null);
  readonly prioListe = computed(() => Object.entries(this.katalog()?.prioritaeten ?? {}));
  readonly abtListe = computed(() => Object.entries(this.katalog()?.abteilungen ?? {}));
  readonly zuweisbar = computed(() => (this.katalog()?.mitarbeitende ?? []).filter(m => (!this.art()?.leistungsbezug || m.leistungsbezug) && (!m.nurBeschwerden || this.istBeschwerde())));
  readonly zurueck = computed(() => this.bm() ? ['/vertrieb/beschwerden'] : this.d.kundenId && this.route.snapshot.queryParamMap.get('kunde') ? ['/vertrieb/kunden', this.d.kundenId] : ['/vertrieb/vorgaenge']);

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    this.d.kundenId = q.get('kunde') ?? '';
    this.d.kontaktId = q.get('kontakt') ?? '';
    const art = q.get('art') ?? '';
    const fach = q.get('fach') ?? '';
    const text = (q.get('text') ?? '').slice(0, 2000);
    if (text) { this.d.beschreibung = text; this.d.titel = (q.get('titel') ?? '').slice(0, 150); this.kiVorbelegt = true; }
    this.api.kataloge().then(k => {
      this.katalog.set(k);
      this.d.abteilung = Object.keys(k.abteilungen)[0] ?? '';
      const vorwahl = art || (this.bm() ? 'BESCHWERDE' : '');
      if (vorwahl && k.arten.some(a => a.code === vorwahl && a.aktiv)) { this.d.art = vorwahl; this.artGewaehlt(); this.geaendert = false; }
      if (fach) this.d.fachvorgangId = fach;
      this.cdr.markForCheck();
    }).catch(e => this.fehler.set(fehlerAus(e).text));
    this.beschwerden.uebersicht().then(k => { this.bk.set(k); this.cdr.markForCheck(); }).catch(() => undefined);
    if (this.d.kundenId) this.personLaden();
  }

  ungespeichert() {
    return this.geaendert && !this.gespeichert;
  }

  liste(art: 'kategorien' | 'kanaele'): [string, string][] {
    return Object.entries(this.bk()?.kataloge?.[art] ?? {});
  }

  workflowName(code: string) {
    return this.katalog()?.workflows.find(w => w.code === code)?.name ?? code;
  }

  artGewaehlt() {
    this.geaendert = true;
    this.artCode.set(this.d.art);
    const a = this.art();
    if (a) this.d.abteilung = a.abteilung;
    if (a?.leistungsbezug && this.d.bearbeiterId && !this.zuweisbar().some(m => m.id === this.d.bearbeiterId)) this.d.bearbeiterId = '';
  }

  async personLaden() {
    const id = this.d.kundenId.trim();
    if (!id) { this.f.set({ kundenId: 'Bitte geben Sie die Kunden-ID an.' }); return; }
    try {
      if (this.bm()) {
        const p = await this.beschwerden.person(id);
        this.person.set(p.name);
        this.fachvorgaenge.set(p.fachvorgaenge as KundenVorgang[]);
        this.frueher.set(p.beschwerden.map(b => b.nummer));
      } else {
        const u = await this.kunden.uebersicht(id);
        const s = u.stammdaten;
        this.person.set(s ? `${s.vorname} ${s.nachname}` : id);
        this.fachvorgaenge.set(u.vorgaenge?.offen ?? []);
        const grenze = new Date();
        grenze.setMonth(grenze.getMonth() - (this.bk()?.grenzen?.wiederholungMonate ?? 12));
        this.frueher.set([...(u.servicevorgaenge?.offen ?? []), ...(u.servicevorgaenge?.abgeschlossen ?? [])]
          .filter(x => x.art === 'BESCHWERDE' && new Date(x.erstellt) >= grenze).map(x => x.nummer));
      }
      this.f.update(x => { const { kundenId, ...rest } = x; return rest; });
    } catch (e) {
      this.person.set(null);
      this.fachvorgaenge.set([]);
      this.frueher.set([]);
      this.f.update(x => ({ ...x, kundenId: fehlerAus(e).text }));
    }
    this.cdr.markForCheck();
  }

  async speichern() {
    this.f.set({});
    this.fehler.set(null);
    this.arbeitet.set(true);
    try {
      const { kategorie, kanal, aufsicht, ...rest } = this.d;
      const v = await this.api.anlegen({ ...rest, kundenId: this.d.kundenId.trim(), ...(this.istBeschwerde() ? { kategorie, kanal, aufsicht } : {}) });
      this.gespeichert = true;
      this.ui.erfolg(`Vorgang ${v.nummer} angelegt.`);
      this.router.navigate(['/vertrieb/vorgaenge', v.id]);
    } catch (e) {
      const x = fehlerAus(e);
      if (Object.keys(x.felder).length) this.f.set(x.felder); else this.fehler.set(x.text);
      const erstes = Object.keys(x.felder)[0];
      const ziel = { kundenId: 'vn-kunde', art: 'vn-art', kategorie: 'vn-kategorie', titel: 'vn-titel', bearbeiterId: 'vn-bearb', abteilung: 'vn-abt', prioritaet: 'vn-prio' }[erstes ?? ''];
      if (ziel) setTimeout(() => document.getElementById(ziel)?.focus());
    } finally {
      this.arbeitet.set(false);
    }
  }
}
