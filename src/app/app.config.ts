import { APP_BASE_HREF, registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeDe from '@angular/common/locales/de';
import { ApplicationConfig, ErrorHandler, inject, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/services/auth.interceptor';
import { backendInterceptor } from './core/services/backend.interceptor';
import { FehlerProtokollierung } from './core/services/fehler-protokollierung';
import { SitzungService } from './core/services/sitzung.service';

registerLocaleData(localeDe);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    provideHttpClient(withInterceptors([authInterceptor, backendInterceptor])),
    { provide: LOCALE_ID, useValue: 'de-DE' },
    // Kein <base> im Dokument: die Content-Security-Policy verbietet es (base-uri 'none'). Alle Adressen sind absolut.
    { provide: APP_BASE_HREF, useValue: '/' },
    { provide: ErrorHandler, useClass: FehlerProtokollierung },
    provideAppInitializer(() => inject(SitzungService).wiederherstellen()),
  ],
};
