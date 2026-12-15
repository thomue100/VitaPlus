import { Routes } from '@angular/router';
import { angemeldetGuard, rollenGuard, ungespeichertGuard, vertriebGuard } from '../core/services/guards';

/** Leads und Pipeline */
const LEADS = rollenGuard('VERTRIEB', 'AUSSENDIENST', 'VERTRIEBSLEITUNG');
/** Partnermanagement (ohne Auditor) */
const PARTNER = rollenGuard('PARTNERBETREUER', 'COMPLIANCE', 'VERTRIEBSLEITUNG');
/** Partner anlegen und Stammdaten pflegen */
const PFLEGE = rollenGuard('PARTNERBETREUER', 'VERTRIEBSLEITUNG');
/** Vergütung: Vermittlungen, Abrechnungen, Regelwerk, Kontrollen */
const VERGUETUNG = rollenGuard('ABRECHNUNG', 'COMPLIANCE', 'VERTRIEBSLEITUNG');
/** Revisionsprotokoll */
const PROTOKOLL = rollenGuard('AUDITOR', 'COMPLIANCE', 'VERTRIEBSLEITUNG');

/**
 * VitaSale – interner Bereich des Vertriebs. Eigene Shell und eigene Navigation; aus der Online-Geschäftsstelle werden nur
 * Anmeldung (SitzungService), HTTP-Interceptoren und gemeinsame Bausteine verwendet. Damit ließe sich der Ordner später als
 * eigene Anwendung ausliefern. Welche Bereiche erscheinen, hängt von der Rolle ab.
 */
export const VERTRIEB_ROUTES: Routes = [
  {
    path: '', canActivate: [angemeldetGuard, vertriebGuard],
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
      { path: 'protokoll', title: 'Protokoll – VitaSale', canActivate: [PROTOKOLL], loadComponent: () => import('./partner/protokoll.component').then(m => m.ProtokollComponent) },
    ],
  },
];
