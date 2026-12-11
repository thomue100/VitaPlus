// Schreibt den Formularkatalog (Online-Anträge und Fragebögen) als JSON nach docs/api/formularkatalog.json.
//
//   npm run formularkatalog
//
// Das Backend liest dieselbe Datei (Kopie unter src/main/resources/formulare/), damit es dieselben Formulare
// ausliefert und nach denselben Regeln prüft.

import { buildSync } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZIEL = join(WURZEL, 'docs/api');

// esbuild über seine JavaScript-Schnittstelle (läuft auch unter Windows, wo .bin/esbuild kein ausführbares Programm ist)
const katalogJs = buildSync({
  stdin: { contents: "export * from './formular-katalog'; export * from './einmal-katalog';", resolveDir: join(WURZEL, 'src/app/core/formulare'), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', logLevel: 'error', write: false,
}).outputFiles[0].text;
const modul = await import('data:text/javascript;base64,' + Buffer.from(katalogJs).toString('base64'));

mkdirSync(ZIEL, { recursive: true });
writeFileSync(join(ZIEL, 'formularkatalog.json'), JSON.stringify({ formulare: modul.FORMULARE, einmalformulare: modul.EINMALFORMULARE }, null, 2) + '\n');
console.log(`Formularkatalog: ${modul.FORMULARE.length} Formulare, ${modul.EINMALFORMULARE.length} Fragebögen → docs/api/formularkatalog.json`);
