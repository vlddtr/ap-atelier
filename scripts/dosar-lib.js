// dosar-lib.js — SPAȚIUL DE LUCRU al unui dosar: textul fiecărui document, pe pagini, extras O SINGURĂ
// DATĂ (cu OCR local pentru scanuri), plus starea, fișele și harta, ținute pe disc în afara folderului
// dosarului. Motiv măsurat (dec. 2026): costul unei sesiuni = numărul de apeluri × mărimea contextului
// recitit la fiecare apel (300–430 de mii de tokeni × 700–1.500 de apeluri). Contextul îl umflă paginile
// citite ca imagine (aceeași pagină redeschisă de 8–10 ori) și documentele recitite după fiecare
// rezumare. Ce stă pe disc nu se mai recitește în context.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { pdfPages, quiet } = require('./extract-lib.js');

const PRAG = 200; // sub atâtea caractere, pagina e tratată ca „fără text"
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const fold = s => s.toLowerCase().replace(/[şș]/g, 's').replace(/[ţț]/g, 't').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function wsPath(folder) {
  const base = process.env.DOSARE_CLAUDE || path.join(os.homedir(), '.claude', 'dosare');
  const abs = path.resolve(folder);
  const slug = fold(path.basename(abs)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dosar';
  return path.join(base, slug + '-' + sha(abs.toLowerCase()).slice(0, 8));
}
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('~$') || e.name === 'desktop.ini' || e.name === 'Thumbs.db') continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
const keyOf = rel => sha(rel.toLowerCase()).slice(0, 12);
const IMG = /\.(jpe?g|png|tiff?|bmp)$/i, WORD = /\.(docx|doc)$/i, TXT = /\.(txt|md)$/i;

async function extractUnits(file) {
  if (/\.pdf$/i.test(file)) return (await pdfPages(file)).map((t, i) => ({ loc: 'pag. ' + (i + 1), n: i + 1, text: t, src: t.length >= PRAG ? 'text' : 'gol' }));
  if (IMG.test(file)) return [{ loc: 'imagine', n: 1, text: '', src: 'gol' }];
  let text = null;
  if (WORD.test(file)) { const mammoth = require('mammoth'); text = (await quiet(() => mammoth.extractRawText({ buffer: fs.readFileSync(file) }))).value; }
  else if (TXT.test(file)) text = fs.readFileSync(file, 'utf8');
  if (text === null) return null;
  let chars = 0, k = 0; const out = [];
  for (const p of text.split(/\n+/)) { const s = p.replace(/\s+/g, ' ').trim(); if (!s) continue; k++; out.push({ loc: `¶ ${k}, ≈pag. ${Math.floor(chars / 2600) + 1}`, n: k, text: s, src: 'text' }); chars += s.length; }
  return out;
}
function ocr(file, pages, tmp) {
  if (process.platform !== 'win32') return {};
  fs.mkdirSync(tmp, { recursive: true }); for (const f of fs.readdirSync(tmp)) fs.unlinkSync(path.join(tmp, f));
  const ps = path.join(__dirname, 'ocr-pagini.ps1');
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps, '-OutDir', tmp].concat(IMG.test(file) ? ['-Image', file] : ['-Pdf', file, '-Pages', pages.join(',')]);
  // procesul poate ieși cu cod nenul la închidere deși a scris paginile — contează fișierele produse
  try { execFileSync('powershell', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20 * 60 * 1000 }); } catch (e) { /* vezi fișierele */ }
  const out = {}; for (const f of fs.readdirSync(tmp)) { const m = /^p(\d+)\.txt$/.exec(f); if (m) out[+m[1]] = fs.readFileSync(path.join(tmp, f), 'utf8').replace(/\s+\n/g, '\n').trim(); }
  return out;
}
// Construiește sau împrospătează memoria de text. Întoarce starea fiecărui document.
async function build(folder, { ocrOn = true, ocrMax = 300, log = () => {} } = {}) {
  const ws = wsPath(folder); const td = path.join(ws, 'text'); fs.mkdirSync(td, { recursive: true }); fs.mkdirSync(path.join(ws, 'fise'), { recursive: true });
  let budget = ocrMax; const docs = []; const gemeni = new Map();
  const amprenta = (f, st) => { const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(Math.min(262144, st.size)); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); return st.size + ':' + sha(b); };
  for (const f of walk(folder)) {
    const rel = path.relative(folder, f), st = fs.statSync(f), cf = path.join(td, keyOf(rel) + '.json');
    let c = null, stare = 'neschimbat';
    if (fs.existsSync(cf)) { try { c = JSON.parse(fs.readFileSync(cf, 'utf8')); } catch (e) { c = null; } if (c && (c.size !== st.size || Math.abs(c.mtime - st.mtimeMs) > 2000)) { c = null; stare = 'MODIFICAT'; } }
    if (!c) {
      if (stare !== 'MODIFICAT') stare = 'NOU';
      const amp = amprenta(f, st); let units = null, err = null;
      if (gemeni.has(amp)) units = JSON.parse(JSON.stringify(gemeni.get(amp).units));
      else { try { units = await extractUnits(f); } catch (e) { err = String(e.message).slice(0, 80); } }
      c = { rel, size: st.size, mtime: st.mtimeMs, units, err, amp };
    }
    if (c.units && ocrOn && budget > 0) {
      const need = c.units.filter(u => u.src === 'gol').map(u => u.n).slice(0, budget);
      if (need.length && (/\.pdf$/i.test(f) || IMG.test(f))) {
        log(`   OCR ${need.length} pag. — ${rel.slice(-60)}`);
        for (let i = 0; i < need.length; i += 40) {
          const got = ocr(f, need.slice(i, i + 40), path.join(ws, '_ocr'));
          for (const u of c.units) if (got[u.n] != null && u.src === 'gol') { u.text = got[u.n]; u.src = got[u.n].length >= 80 ? 'ocr' : 'ilizibil'; }
        }
        budget -= need.length;
      }
    }
    if (c.amp && c.units) gemeni.set(c.amp, c);
    fs.writeFileSync(cf, JSON.stringify(c), 'utf8');
    docs.push({ rel, key: keyOf(rel), stare, c });
  }
  return { ws, docs, ocrRamase: docs.reduce((a, d) => a + (d.c.units ? d.c.units.filter(u => u.src === 'gol').length : 0), 0) };
}
// Textul din memorie (fără reconstrucție). null dacă dosarul nu a fost deschis încă.
function load(folder) {
  const td = path.join(wsPath(folder), 'text'); if (!fs.existsSync(td)) return null;
  const m = new Map();
  for (const f of fs.readdirSync(td)) { try { const c = JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')); if (c.rel && fs.existsSync(path.join(folder, c.rel))) m.set(c.rel, c); } catch (e) { /* intrare stricată */ } }
  return m;
}
module.exports = { wsPath, build, load, keyOf, fold, PRAG };
