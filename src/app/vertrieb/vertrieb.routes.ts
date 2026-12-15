import { Routes } from '@angular/router';
import { angemeldetGuard, ungespeichertGuard, vertriebGuard } from '../core/services/guards';

/**
 * VitaSale – interner Bereich des Vertriebs. Eigene Shell und eigene Navigation; aus der Online-Geschäftsstelle werden nur
 * Anmeldung (SitzungService), HTTP-Interceptoren und gemeinsame Bausteine verwendet. Damit ließe sich der Ordner später als
 * eigene Anwendung ausliefern.
 */
export const VERTRIEB_ROUTES: Routes = [
  {
    path: '', canActivate: [angemeldetGuard, vertriebGuard],
    loadComponent: () => import('./vertrieb-shell.component').then(m => m.VertriebShellComponent),
    children: [
      { path: '', title: 'Pipeline – VitaSale', loadComponent: () => import('./pipeline.component').then(m => m.PipelineComponent) },
      { path: 'leads', title: 'Leads – VitaSale', loadComponent: () => import('./lead-liste.component').then(m => m.LeadListeComponent) },
      { path: 'leads/neu', title: 'Neuer Lead – VitaSale', canDeactivate: [ungespeichertGuard], loadComponent: () => import('./lead-formular.component').then(m => m.LeadFormularComponent) },
      { path: 'leads/:id', title: 'Lead – VitaSale', loadComponent: () => import('./lead-detail.component').then(m => m.LeadDetailComponent) },
      { path: 'leads/:id/bearbeiten', title: 'Lead bearbeiten – VitaSale', canDeactivate: [ungespeichertGuard], loadComponent: () => import('./lead-formular.component').then(m => m.LeadFormularComponent) },
      { path: 'cockpit', title: 'Cockpit – VitaSale', loadComponent: () => import('./cockpit.component').then(m => m.CockpitComponent) },
    ],
  },
];
