import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { inject as besucherstatistik } from '@vercel/analytics';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { KonfigurationFehlt, laufzeitLaden } from './app/core/laufzeit';

// Besucherstatistik (Vercel Web Analytics) nur im Produktions-Build
if (!isDevMode()) {
  besucherstatistik({ mode: 'production' });
}

// Erst die Laufzeitkonfiguration (Adresse des Backends, Demo-Betrieb) laden, dann starten
laufzeitLaden()
  .then(() => bootstrapApplication(App, appConfig))
  .catch((err) => (err instanceof KonfigurationFehlt ? konfigurationFehlt(err) : console.error(err)));

/** Ohne Konfiguration weiß die Anwendung nicht, wo das Backend liegt: klarer Hinweis statt einer leeren Seite. */
function konfigurationFehlt(fehler: KonfigurationFehlt) {
  console.error('Konfiguration konnte nicht geladen werden:', fehler.message);
  document.title = 'Konfiguration konnte nicht geladen werden – VitaPlus';
  const hinweis = document.createElement('main');
  hinweis.className = 'karte';
  hinweis.style.cssText = 'max-width:560px;margin:3rem auto;padding:1.5rem';
  const titel = document.createElement('h1');
  titel.textContent = 'Konfiguration konnte nicht geladen werden';
  const text = document.createElement('p');
  text.textContent = 'Die Online-Geschäftsstelle kann gerade nicht starten. Bitte versuchen Sie es später erneut.';
  hinweis.append(titel, text);
  (document.querySelector('app-root') ?? document.body).replaceChildren(hinweis);
}
