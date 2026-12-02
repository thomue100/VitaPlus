/**
 * QR-Code-Erzeuger (ISO/IEC 18004) ohne externe Bibliothek: Byte-Modus (UTF-8), Fehlerkorrektur M, Versionen 1–10
 * (bis 213 Byte – genug für Links). Liefert die Module als Matrix (true = dunkel).
 */

const ECC_JE_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOECKE = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

function rohModule(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const rohCodewoerter = (ver: number) => Math.floor(rohModule(ver) / 8);
const datenCodewoerter = (ver: number) => rohCodewoerter(ver) - ECC_JE_BLOCK[ver] * BLOECKE[ver];

// ------------------------------------------------------------------ Reed-Solomon über GF(256), Polynom 0x11D

function mal(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function teiler(grad: number): number[] {
  const r = new Array(grad).fill(0);
  r[grad - 1] = 1;
  let wurzel = 1;
  for (let i = 0; i < grad; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mal(r[j], wurzel);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    wurzel = mal(wurzel, 0x02);
  }
  return r;
}

function rest(daten: number[], t: number[]): number[] {
  const r = new Array(t.length).fill(0);
  for (const b of daten) {
    const faktor = b ^ (r.shift() as number);
    r.push(0);
    t.forEach((c, i) => (r[i] ^= mal(c, faktor)));
  }
  return r;
}

// ------------------------------------------------------------------ Kodierung

function bits(daten: Uint8Array, ver: number): number[] {
  const b: number[] = [];
  const schreibe = (wert: number, n: number) => { for (let i = n - 1; i >= 0; i--) b.push((wert >>> i) & 1); };
  schreibe(0b0100, 4);
  schreibe(daten.length, ver <= 9 ? 8 : 16);
  daten.forEach(x => schreibe(x, 8));
  const kapazitaet = datenCodewoerter(ver) * 8;
  schreibe(0, Math.min(4, kapazitaet - b.length));
  schreibe(0, (8 - (b.length % 8)) % 8);
  for (let fuell = 0xec; b.length < kapazitaet; fuell ^= 0xec ^ 0x11) schreibe(fuell, 8);
  return b;
}

function codewoerter(daten: Uint8Array, ver: number): number[] {
  const b = bits(daten, ver);
  const cw: number[] = [];
  for (let i = 0; i < b.length; i += 8) cw.push(b.slice(i, i + 8).reduce((s, x) => (s << 1) | x, 0));
  const anzahl = BLOECKE[ver], ecc = ECC_JE_BLOCK[ver], roh = rohCodewoerter(ver);
  const kurze = anzahl - (roh % anzahl), kurzLaenge = Math.floor(roh / anzahl);
  const t = teiler(ecc);
  const bloecke: number[][] = [];
  for (let i = 0, k = 0; i < anzahl; i++) {
    const teil = cw.slice(k, k + kurzLaenge - ecc + (i < kurze ? 0 : 1));
    k += teil.length;
    const block = [...teil, ...rest(teil, t)];
    if (i < kurze) block.splice(kurzLaenge - ecc, 0, 0);
    bloecke.push(block);
  }
  const erg: number[] = [];
  for (let i = 0; i < bloecke[0].length; i++) {
    bloecke.forEach((blk, j) => { if (i !== kurzLaenge - ecc || j >= kurze) erg.push(blk[i]); });
  }
  return erg;
}

// ------------------------------------------------------------------ Matrix

function ausrichtung(ver: number, groesse: number): number[] {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const schritt = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let i = 0, pos = groesse - 7; i < n - 1; i++, pos -= schritt) r.splice(1, 0, pos);
  return r;
}

const MASKEN: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function matrix(ver: number, cw: number[], maske: number): boolean[][] {
  const g = ver * 4 + 17;
  const m: boolean[][] = Array.from({ length: g }, () => new Array(g).fill(false));
  const fest: boolean[][] = Array.from({ length: g }, () => new Array(g).fill(false));
  const setze = (x: number, y: number, dunkel: boolean) => { m[y][x] = dunkel; fest[y][x] = true; };

  for (let i = 0; i < g; i++) {
    setze(6, i, i % 2 === 0);
    setze(i, 6, i % 2 === 0);
  }
  const suchmuster = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < g && y >= 0 && y < g) setze(x, y, d !== 2 && d !== 4);
    }
  };
  suchmuster(3, 3);
  suchmuster(g - 4, 3);
  suchmuster(3, g - 4);
  const pos = ausrichtung(ver, g);
  pos.forEach((a, i) => pos.forEach((b, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setze(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  formatSetzen(m, fest, g, 0, setze);
  if (ver >= 7) {
    let r = ver;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const v = (ver << 12) | r;
    for (let i = 0; i < 18; i++) {
      const bit = ((v >>> i) & 1) === 1, a = g - 11 + (i % 3), b = Math.floor(i / 3);
      setze(a, b, bit);
      setze(b, a, bit);
    }
  }
  // Daten im Zickzack
  let i = 0;
  for (let rechts = g - 1; rechts >= 1; rechts -= 2) {
    if (rechts === 6) rechts = 5;
    for (let v = 0; v < g; v++) {
      for (let j = 0; j < 2; j++) {
        const x = rechts - j, hoch = ((rechts + 1) & 2) === 0, y = hoch ? g - 1 - v : v;
        if (!fest[y][x] && i < cw.length * 8) {
          m[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) if (!fest[y][x] && MASKEN[maske](x, y)) m[y][x] = !m[y][x];
  formatSetzen(m, fest, g, maske, setze);
  return m;
}

function formatSetzen(_m: boolean[][], _f: boolean[][], g: number, maske: number, setze: (x: number, y: number, d: boolean) => void) {
  const daten = (0 << 3) | maske; // Fehlerkorrektur M = 00
  let r = daten;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const b = ((daten << 10) | r) ^ 0x5412;
  const bit = (i: number) => ((b >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) setze(8, i, bit(i));
  setze(8, 7, bit(6));
  setze(8, 8, bit(7));
  setze(7, 8, bit(8));
  for (let i = 9; i < 15; i++) setze(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setze(g - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setze(8, g - 15 + i, bit(i));
  setze(8, g - 8, true);
}

/** Vereinfachte Bewertung (Läufe, 2×2-Blöcke, Ausgewogenheit) zur Wahl der Maske */
function strafe(m: boolean[][]): number {
  const g = m.length;
  let s = 0, dunkel = 0;
  for (let y = 0; y < g; y++) {
    for (const zeile of [true, false]) {
      let lauf = 1;
      for (let x = 1; x < g; x++) {
        const a = zeile ? m[y][x] : m[x][y], b = zeile ? m[y][x - 1] : m[x - 1][y];
        if (a === b) lauf++;
        else { if (lauf >= 5) s += lauf - 2; lauf = 1; }
      }
      if (lauf >= 5) s += lauf - 2;
    }
    for (let x = 0; x < g; x++) {
      if (m[y][x]) dunkel++;
      if (x < g - 1 && y < g - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3;
    }
  }
  return s + Math.floor(Math.abs(dunkel * 20 - g * g * 10) / (g * g)) * 10;
}

export function qrCode(text: string): boolean[][] {
  const daten = new TextEncoder().encode(text);
  let ver = 1;
  while (ver <= 10 && datenCodewoerter(ver) * 8 < 4 + (ver <= 9 ? 8 : 16) + daten.length * 8) ver++;
  if (ver > 10) throw new Error('Text zu lang für den QR-Code');
  const cw = codewoerter(daten, ver);
  let beste: boolean[][] | null = null, besteStrafe = Infinity;
  for (let maske = 0; maske < 8; maske++) {
    const m = matrix(ver, cw, maske);
    const p = strafe(m);
    if (p < besteStrafe) { beste = m; besteStrafe = p; }
  }
  return beste!;
}
