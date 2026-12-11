import { HttpInterceptorFn, HttpParams, HttpResponse } from '@angular/common/http';
import { finalize, tap } from 'rxjs/operators';
import { laufzeit, sandboxErneuern, sandboxKennung } from '../laufzeit';
import { anfrageBeobachten } from './server-status';

/**
 * Leitet /api-Aufrufe an das Backend (`laufzeit.backend.basisUrl`, leer = gleicher Ursprung). Die Abfrageparameter stehen
 * danach in der URL; ohne Leeren der `params` hängt Angular sie ein zweites Mal an. Mit Demo-Werkzeugen arbeitet jeder
 * Browser in einem eigenen Testbestand des Backends (Header `X-VP-Sandbox`).
 */
export const backendInterceptor: HttpInterceptorFn = (req, next) => {
  const url = new URL(req.urlWithParams, window.location.origin);
  if (!url.pathname.startsWith('/api/')) return next(req);
  const headers = laufzeit.demo ? req.headers.set('X-VP-Sandbox', sandboxKennung()) : req.headers;
  const anfrage = req.clone({ url: laufzeit.backend.basisUrl + url.pathname + url.search, params: new HttpParams(), headers });
  const beendet = anfrageBeobachten();
  return next(anfrage).pipe(
    finalize(beendet),
    tap(ev => {
      // Nach „Testdaten zurücksetzen“ arbeitet der Browser mit einem neuen Testbestand weiter
      if (ev instanceof HttpResponse && url.pathname === '/api/demo/zuruecksetzen') sandboxErneuern();
    }),
  );
};
