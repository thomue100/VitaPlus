import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../core/services/guards';
import { einrichtungGuard, portalGastGuard, portalGuard } from './portal-teile';

/**
 * Partnerportal – Zugang für externe Vertriebspartner (Unternehmen) und ihre Vermittler. Eigene Shell, eigene Anmeldung und eigene
 * öffentliche Seiten; aus der Online-Geschäftsstelle werden nur Sitzung, HTTP-Interceptoren und gemeinsame Bausteine verwendet.
 */
export const PORTAL_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./portal-shell.component').then(m => m.PortalShellComponent),
    children: [
      // Öffentlich
      { path: 'anmelden', canActivate: [portalGastGuard], title: 'Anmelden – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalAnmeldenComponent) },
      { path: 'registrieren', canActivate: [portalGastGuard], title: 'Als Partner registrieren – VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalRegistrierenComponent) },
      { path: 'aktivieren', title: 'E-Mail-Adresse bestätigen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalAktivierenComponent) },
      { path: 'einladung', title: 'Einladung annehmen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalEinladungComponent) },
      { path: 'passwort-vergessen', canActivate: [portalGastGuard], title: 'Passwort vergessen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalPasswortVergessenComponent) },
      { path: 'passwort-neu', title: 'Neues Passwort – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalPasswortNeuComponent) },
      { path: 'einrichtung', canActivate: [einrichtungGuard], title: 'Authenticator-App einrichten – Partnerportal der VitaPlus', loadComponent: () => import('./portal-zugang').then(m => m.PortalEinrichtungComponent) },

      // Angemeldet
      {
        path: '', canActivate: [portalGuard], children: [
          { path: '', title: 'Übersicht – Partnerportal der VitaPlus', loadComponent: () => import('./portal-start.component').then(m => m.PortalStartComponent) },
          { path: 'vermittlungen', title: 'Vermittlungen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-vermittlungen').then(m => m.PortalVermittlungenComponent) },
          { path: 'vermittlungen/neu', title: 'Interessent übermitteln – Partnerportal der VitaPlus', canDeactivate: [ungespeichertGuard], loadComponent: () => import('./portal-vermittlungen').then(m => m.PortalUebermittelnComponent) },
          { path: 'vermittlungen/:id', title: 'Vermittlung – Partnerportal der VitaPlus', loadComponent: () => import('./portal-vermittlungen').then(m => m.PortalVermittlungComponent) },
          { path: 'abrechnungen', title: 'Abrechnungen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-abrechnungen').then(m => m.PortalAbrechnungenComponent) },
          { path: 'abrechnungen/:id', title: 'Abrechnung – Partnerportal der VitaPlus', loadComponent: () => import('./portal-abrechnungen').then(m => m.PortalAbrechnungComponent) },
          { path: 'dokumente', title: 'Dokumente – Partnerportal der VitaPlus', loadComponent: () => import('./portal-dokumente.component').then(m => m.PortalDokumenteComponent) },
          { path: 'nachrichten', title: 'Nachrichten – Partnerportal der VitaPlus', loadComponent: () => import('./portal-nachrichten').then(m => m.PortalNachrichtenComponent) },
          { path: 'nachrichten/neu', title: 'Neue Nachricht – Partnerportal der VitaPlus', loadComponent: () => import('./portal-nachrichten').then(m => m.PortalNachrichtSchreibenComponent) },
          { path: 'nachrichten/:id', title: 'Nachricht – Partnerportal der VitaPlus', loadComponent: () => import('./portal-nachrichten').then(m => m.PortalNachrichtComponent) },
          { path: 'unternehmen', title: 'Unternehmen und Vermittler – Partnerportal der VitaPlus', loadComponent: () => import('./portal-unternehmen.component').then(m => m.PortalUnternehmenComponent) },
          { path: 'benachrichtigungen', title: 'Benachrichtigungen – Partnerportal der VitaPlus', loadComponent: () => import('./portal-konto').then(m => m.PortalBenachrichtigungenComponent) },
          { path: 'konto', title: 'Mein Zugang – Partnerportal der VitaPlus', loadComponent: () => import('./portal-konto').then(m => m.PortalKontoComponent) },
        ],
      },
      { path: '**', redirectTo: '' },
    ],
  },
];
