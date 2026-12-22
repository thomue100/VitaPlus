import { Routes } from '@angular/router';
import { rollenGuard, ungespeichertGuard, vertriebGastGuard, vertriebGuard } from '../core/services/guards';

/** Leads und Pipeline */
const LEADS = rollenGuard('VERTRIEB', 'AUSSENDIENST', 'VERTRIEBSLEITUNG');
/** Partnermanagement (ohne Auditor) */
const PARTNER = rollenGuard('PARTNERBETREUER', 'COMPLIANCE', 'VERTRIEBSLEITUNG');
/** Partner anlegen und Stammdaten pflegen */
const PFLEGE = rollenGuard('PARTNERBETREUER', 'VERTRIEBSLEITUNG');
/** Vergütung: Vermittlungen, Abrechnungen, Regelwerk, Kontrollen */
const VERGUETUNG = rollenGuard('ABRECHNUNG', 'COMPLIANCE', 'VERTRIEBSLEITUNG');
/** Kundenservice: Versichertenübersicht (360°) und Kontaktcenter */
const KUNDENSERVICE = rollenGuard('KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER');
/** Konfiguration des Vorgangsmanagements */
const CRM_ADMIN = rollenGuard('CRM_ADMINISTRATOR');
/** Wissensmanagement: lesen (alle internen außer dem Auditor) und redigieren */
const WISSEN = rollenGuard('KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER', 'WISSENSREDAKTION', 'CRM_ADMINISTRATOR', 'VERTRIEB', 'AUSSENDIENST', 'VERTRIEBSLEITUNG',
  'PARTNERBETREUER', 'COMPLIANCE', 'ABRECHNUNG');
const REDAKTION = rollenGuard('WISSENSREDAKTION', 'TEAMLEITER');
/** Servicecenter: Dashboard, Teams und Mitarbeitende (Kundenservice und CRM-Administration) */
const SERVICECENTER = rollenGuard('KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER', 'CRM_ADMINISTRATOR');
/** Revisionsprotokoll */
const PROTOKOLL = rollenGuard('AUDITOR', 'COMPLIANCE', 'VERTRIEBSLEITUNG');
/** Vorgänge: Kundenservice; das Beschwerdemanagement sieht nur Beschwerden */
const VORGAENGE = rollenGuard('KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER', 'BESCHWERDEMANAGEMENT');
/** Beschwerdecockpit und Qualitätsbericht */
const BESCHWERDEN = rollenGuard('BESCHWERDEMANAGEMENT', 'TEAMLEITER');
/** Marketing: Kampagnen, Vorlagen, Strecken; Compliance gibt frei */
const MARKETING = rollenGuard('MARKETING', 'COMPLIANCE');
/** KI-Assistenz: Verzeichnis, Kennzahlen, Protokoll und Training (je nach Rolle) */
const KI = rollenGuard('KUNDENBERATER', 'SERVICECENTER', 'TEAMLEITER', 'CRM_ADMINISTRATOR', 'COMPLIANCE', 'AUDITOR', 'BESCHWERDEMANAGEMENT', 'WISSENSREDAKTION');
const DATENSCHUTZ = rollenGuard('DATENSCHUTZ', 'AUDITOR', 'CRM_ADMINISTRATOR');
const BERICHTE = rollenGuard('VERTRIEBSCONTROLLING', 'TEAMLEITER', 'MARKETING', 'VERTRIEBSLEITUNG', 'BESCHWERDEMANAGEMENT');

/**
 * VitaSale – interner Bereich des Vertriebs. Eigene Anmeldung (/vertrieb/anmelden), eigene Shell und eigene Navigation; aus der
 * Online-Geschäftsstelle werden nur die Sitzung (SitzungService), HTTP-Interceptoren und gemeinsame Bausteine verwendet. Damit ließe sich der Ordner später als
 * eigene Anwendung ausliefern. Welche Bereiche erscheinen, hängt von der Rolle ab.
 */
export const VERTRIEB_ROUTES: Routes = [
  { path: 'anmelden', canActivate: [vertriebGastGuard], title: 'Anmelden – VitaSale', loadComponent: () => import('./vertrieb-anmelden.component').then(m => m.VertriebAnmeldenComponent) },
  {
    path: '', canActivate: [vertriebGuard],
    loadComponent: () => import('./vertrieb-shell.component').then(m => m.VertriebShellComponent),
    children: [
      { path: '', title: 'Pipeline – VitaSale', canActivate: [LEADS], loadComponent: () => import('./pipeline.component').then(m => m.PipelineComponent) },
      { path: 'leads', title: 'Leads – VitaSale', canActivate: [LEADS], loadComponent: () => import('./lead-liste.component').then(m => m.LeadListeComponent) },
      { path: 'leads/neu', title: 'Neuer Lead – VitaSale', canActivate: [LEADS], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./lead-formular.component').then(m => m.LeadFormularComponent) },
      { path: 'leads/:id', title: 'Lead – VitaSale', canActivate: [LEADS], loadComponent: () => import('./lead-detail.component').then(m => m.LeadDetailComponent) },
      { path: 'leads/:id/bearbeiten', title: 'Lead bearbeiten – VitaSale', canActivate: [LEADS], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./lead-formular.component').then(m => m.LeadFormularComponent) },
      { path: 'cockpit', title: 'Cockpit – VitaSale', canActivate: [LEADS], loadComponent: () => import('./cockpit.component').then(m => m.CockpitComponent) },
      { path: 'partner', title: 'Partner – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./partner/partner-liste.component').then(m => m.PartnerListeComponent) },
      { path: 'partner/neu', title: 'Neuer Partner – VitaSale', canActivate: [PFLEGE], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./partner/partner-formular.component').then(m => m.PartnerFormularComponent) },
      { path: 'partner/uebersicht', title: 'Partner-Dashboard – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./partner/partner-dashboard.component').then(m => m.PartnerDashboardComponent) },
      { path: 'partner/:id', title: 'Partner – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./partner/partner-detail.component').then(m => m.PartnerDetailComponent) },
      { path: 'partner/:id/bearbeiten', title: 'Partner bearbeiten – VitaSale', canActivate: [PFLEGE], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./partner/partner-formular.component').then(m => m.PartnerFormularComponent) },
      { path: 'vermittler/:id', title: 'Vermittler – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./partner/vermittler-detail.component').then(m => m.VermittlerDetailComponent) },
      { path: 'partnertypen', title: 'Partnertypen – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./partner/partnertypen.component').then(m => m.PartnertypenComponent) },
      { path: 'verguetung', title: 'Vergütung – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/vermittlungen.component').then(m => m.VermittlungenComponent) },
      { path: 'verguetung/vermittlungen/:id', title: 'Vermittlung – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/vermittlung-detail.component').then(m => m.VermittlungDetailComponent) },
      { path: 'verguetung/abrechnungen', title: 'Abrechnungen – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/abrechnungen.component').then(m => m.AbrechnungenComponent) },
      { path: 'verguetung/abrechnungen/:id', title: 'Abrechnung – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/abrechnung-detail.component').then(m => m.AbrechnungDetailComponent) },
      { path: 'verguetung/buchungen', title: 'Buchungen – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/buchungen.component').then(m => m.BuchungenComponent) },
      { path: 'verguetung/regelwerk', title: 'Regelwerk der Vergütung – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/regelwerk.component').then(m => m.RegelwerkComponent) },
      { path: 'verguetung/kontrollen', title: 'Compliance-Kontrollen – VitaSale', canActivate: [VERGUETUNG], loadComponent: () => import('./verguetung/kontrollen.component').then(m => m.KontrollenComponent) },
      { path: 'portalnachrichten', title: 'Nachrichten aus dem Partnerportal – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./portal/portalnachrichten.component').then(m => m.PortalnachrichtenComponent) },
      { path: 'portalnachrichten/:id', title: 'Portalnachricht – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./portal/portalnachrichten.component').then(m => m.PortalnachrichtComponent) },
      { path: 'portaldokumente', title: 'Bibliothek des Partnerportals – VitaSale', canActivate: [PARTNER], loadComponent: () => import('./portal/bibliothek.component').then(m => m.BibliothekComponent) },
      { path: 'kunden', title: 'Kunden – VitaSale', canActivate: [KUNDENSERVICE], loadComponent: () => import('./kunden/kunden-suche.component').then(m => m.KundenSucheComponent) },
      { path: 'kontakte', title: 'Kontakte – VitaSale', canActivate: [KUNDENSERVICE], loadComponent: () => import('./kunden/kontakte.component').then(m => m.KontakteComponent) },
      { path: 'kontakte/:id', title: 'Kontakt – VitaSale', canActivate: [KUNDENSERVICE], loadComponent: () => import('./kunden/kontakt-detail.component').then(m => m.KontaktDetailComponent) },
      { path: 'kunden/:kundenId', title: 'Versichertenübersicht – VitaSale', canActivate: [KUNDENSERVICE], loadComponent: () => import('./kunden/kunden-uebersicht.component').then(m => m.KundenUebersichtComponent) },
      { path: 'vorgaenge', title: 'Vorgänge – VitaSale', canActivate: [VORGAENGE], loadComponent: () => import('./vorgaenge/vorgaenge.component').then(m => m.VorgaengeComponent) },
      { path: 'vorgaenge/neu', title: 'Neuer Vorgang – VitaSale', canActivate: [VORGAENGE], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./vorgaenge/vorgang-neu.component').then(m => m.VorgangNeuComponent) },
      { path: 'vorgaenge/:id', title: 'Vorgang – VitaSale', canActivate: [VORGAENGE], loadComponent: () => import('./vorgaenge/vorgang-detail.component').then(m => m.VorgangDetailComponent) },
      { path: 'einstellungen/vorgaenge', title: 'Einstellungen Vorgangsmanagement – VitaSale', canActivate: [CRM_ADMIN], loadComponent: () => import('./vorgaenge/vorgangs-einstellungen.component').then(m => m.VorgangsEinstellungenComponent) },
      { path: 'beschwerden', title: 'Beschwerden – VitaSale', canActivate: [BESCHWERDEN], loadComponent: () => import('./beschwerden/beschwerden.component').then(m => m.BeschwerdenComponent) },
      { path: 'datenschutz', title: 'Datenschutz – VitaSale', canActivate: [DATENSCHUTZ], loadComponent: () => import('./datenschutz/datenschutz.component').then(m => m.DatenschutzComponent) },
      { path: 'berichte', title: 'Berichte – VitaSale', canActivate: [BERICHTE], loadComponent: () => import('./berichte/berichte.component').then(m => m.BerichteComponent) },
      { path: 'berichte/:code', title: 'Bericht – VitaSale', canActivate: [BERICHTE], loadComponent: () => import('./berichte/bericht-detail.component').then(m => m.BerichtDetailComponent) },
      { path: 'marketing', title: 'Marketing – VitaSale', canActivate: [MARKETING], loadComponent: () => import('./marketing/marketing.component').then(m => m.MarketingComponent) },
      { path: 'marketing/kampagnen/neu', title: 'Neue Kampagne – VitaSale', canActivate: [MARKETING], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./marketing/kampagne-formular.component').then(m => m.KampagneFormularComponent) },
      { path: 'marketing/kampagnen/:id', title: 'Kampagne – VitaSale', canActivate: [MARKETING], loadComponent: () => import('./marketing/kampagne-detail.component').then(m => m.KampagneDetailComponent) },
      { path: 'marketing/kampagnen/:id/bearbeiten', title: 'Kampagne bearbeiten – VitaSale', canActivate: [MARKETING], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./marketing/kampagne-formular.component').then(m => m.KampagneFormularComponent) },
      { path: 'servicecenter', title: 'Servicecenter – VitaSale', canActivate: [SERVICECENTER], loadComponent: () => import('./servicecenter/servicecenter.component').then(m => m.ServicecenterComponent) },
      { path: 'wissen', title: 'Wissen – VitaSale', canActivate: [WISSEN], loadComponent: () => import('./wissen/wissen.component').then(m => m.WissenComponent) },
      { path: 'wissen/neu', title: 'Neuer Wissensartikel – VitaSale', canActivate: [REDAKTION], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./wissen/artikel-editor.component').then(m => m.ArtikelEditorComponent) },
      { path: 'wissen/:id', title: 'Wissensartikel – VitaSale', canActivate: [WISSEN], loadComponent: () => import('./wissen/artikel.component').then(m => m.ArtikelComponent) },
      { path: 'wissen/:id/entwurf', title: 'Entwurf bearbeiten – VitaSale', canActivate: [REDAKTION], canDeactivate: [ungespeichertGuard], loadComponent: () => import('./wissen/artikel-editor.component').then(m => m.ArtikelEditorComponent) },
      { path: 'ki', title: 'KI-Assistenz – VitaSale', canActivate: [KI], loadComponent: () => import('./assistenz/ki.component').then(m => m.KiComponent) },
      { path: 'protokoll', title: 'Protokoll – VitaSale', canActivate: [PROTOKOLL], loadComponent: () => import('./partner/protokoll.component').then(m => m.ProtokollComponent) },
    ],
  },
];
