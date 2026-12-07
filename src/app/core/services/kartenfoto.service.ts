import { effect, inject, Injectable, Signal, signal, untracked, WritableSignal } from '@angular/core';
import { Api } from './api.service';
import { SitzungService } from './sitzung.service';

const PRAEFIX = 'vp_kartenfoto_';
/** Zielgröße des Vorschaubilds (Seitenverhältnis 5:6 des Fotofelds, reicht für hochauflösende Bildschirme) */
const BREITE = 200;
const HOEHE = 240;

/**
 * Lichtbilder der Gesundheitskarten.
 *
 * Jede Datei-ID wird höchstens einmal vom Server geladen und auf Kartengröße verkleinert.
 * Alle Kartenansichten (Startseite, Kartenverwaltung) teilen sich das Ergebnis, deshalb
 * erscheint das Foto beim Seitenwechsel sofort. Das Vorschaubild liegt zusätzlich im
 * sessionStorage, damit es auch nach dem Neuladen ohne Netzwerkzugriff dasteht. Beim
 * Abmelden wird alles verworfen.
 *
 * Eine Datei-ID verweist immer auf denselben Inhalt (ein neues Foto bekommt eine neue ID),
 * deshalb muss der Zwischenspeicher nie aktualisiert werden.
 */
@Injectable({ providedIn: 'root' })
export class KartenfotoService {
  private api = inject(Api);
  private sitzung = inject(SitzungService);
  private fotos = new Map<string, WritableSignal<string | null | false>>();

  constructor() {
    effect(() => {
      if (!this.sitzung.benutzer()) untracked(() => this.verwerfen());
    });
  }

  /** Bild als Data-URL; null, solange es lädt; false, wenn es nicht abrufbar ist. */
  foto(dateiId: string): Signal<string | null | false> {
    let s = this.fotos.get(dateiId);
    if (!s) {
      s = signal<string | null | false>(this.gespeichert(dateiId));
      this.fotos.set(dateiId, s);
      if (!s()) this.laden(dateiId, s);
    }
    return s.asReadonly();
  }

  /** Lädt die Lichtbilder im Voraus, z. B. sobald die Kartenliste da ist. */
  vorladen(dateiIds: (string | undefined | null)[]) {
    dateiIds.forEach(id => id && this.foto(id));
  }

  private async laden(dateiId: string, s: WritableSignal<string | null | false>) {
    try {
      const blob = await this.api.datei(`/api/dateien/${encodeURIComponent(dateiId)}/inhalt`);
      const url = await verkleinern(blob);
      if (this.fotos.get(dateiId) !== s) return; // inzwischen abgemeldet
      s.set(url);
      try {
        sessionStorage.setItem(PRAEFIX + dateiId, url);
      } catch {
        /* Speicher voll: dann eben nur im Arbeitsspeicher */
      }
    } catch {
      // Nicht abrufbar (z. B. ältere Karte ohne digitales Foto): Platzhalter bleibt, später erneut versuchen
      s.set(false);
      if (this.fotos.get(dateiId) === s) this.fotos.delete(dateiId);
    }
  }

  private gespeichert(dateiId: string): string | null {
    try {
      return sessionStorage.getItem(PRAEFIX + dateiId);
    } catch {
      return null;
    }
  }

  private verwerfen() {
    this.fotos.clear();
    try {
      Object.keys(sessionStorage).filter(k => k.startsWith(PRAEFIX)).forEach(k => sessionStorage.removeItem(k));
    } catch {
      /* kein Zugriff */
    }
  }
}

/** Schneidet das Bild mittig auf 5:6 zu und verkleinert es; Ergebnis als JPEG-Data-URL. */
async function verkleinern(blob: Blob): Promise<string> {
  const bild = await createImageBitmap(blob);
  try {
    const massstab = Math.max(BREITE / bild.width, HOEHE / bild.height);
    const b = Math.min(bild.width, BREITE / massstab);
    const h = Math.min(bild.height, HOEHE / massstab);
    const canvas = document.createElement('canvas');
    canvas.width = BREITE;
    canvas.height = HOEHE;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bild, (bild.width - b) / 2, (bild.height - h) / 2, b, h, 0, 0, BREITE, HOEHE);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bild.close();
  }
}
