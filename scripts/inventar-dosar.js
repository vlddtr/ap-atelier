#!/usr/bin/env node
/*
 * inventar-dosar.js — INVENTARUL DE CITIRE al unui dosar: ce fisiere exista, cate pagini are fiecare
 * si, mai ales, CATE PAGINI NU AU STRAT DE TEXT (scanuri, pagini rotite, tabele-imagine).
 *
 * De ce exista: un PV de evaluare de 302 pagini a fost „citit" doua sesiuni la rand, desi 229 de
 * pagini iesisera goale din extragere si nu le citise nimeni (nov. 2026). Regula in proza („citeste
 * integral") nu a prins; o numaratoare pe pagina prinde.
 *
 *   node scripts/inventar-dosar.js <folder> [--json] [--prag 200]
 *
 * Tipareste DOAR in terminal (niciun fisier in folderul dosarului). Raportul se arata utilizatorului
 * ca „read-receipt": documente, pagini, pagini fara text → de citit VIZUAL (unealta Read pe PDF, in
 * transe de pagini) inainte de orice concluzie.
 */
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--'));
const JSON_OUT = args.includes('--json');
const PRAG = +(args[args.indexOf('--prag') + 1]) || 200;
if (!dir || !fs.existsSync(dir)) { console.error('Folosire: node scripts/inventar-dosar.js <folder> [--json] [--prag 200]'); process.exit(2); }

const TEXT = ['.pdf', '.docx', '.doc', '.txt', '.md', '.rtf'];
const ARH = ['.zip', '.7z', '.rar'];
const IMG = ['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.bmp', '.heic'];
const ALT = ['.xls', '.xlsx', '.xlsm', '.csv', '.eml', '.msg', '.p7s', '.p7m', '.ppt', '.pptx', '.html', '.htm', '.xml'];

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('~$') || e.name === 'desktop.ini' || e.name === 'Thumbs.db') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function ranges(nums) { // [1,2,3,7,9,10] -> "1-3, 7, 9-10"
  const r = []; let a = null, b = null;
  for (const n of nums) { if (a === null) { a = b = n; } else if (n === b + 1) b = n; else { r.push(a === b ? '' + a : a + '-' + b); a = b = n; } }
  if (a !== null) r.push(a === b ? '' + a : a + '-' + b);
  return r.join(', ');
}

(async () => {
  const rows = [];
  for (const p of walk(dir)) {
    const ext = path.extname(p).toLowerCase();
    const rel = path.relative(dir, p);
    const kb = Math.round(fs.statSync(p).size / 1024);
    const row = { fisier: rel, ext, kb, tip: 'alt', pagini: null, faraText: [], caractere: 0, nota: '' };
    try {
      if (ext === '.pdf') {
        const lens = (await require('./extract-lib.js').pdfPages(p)).map(s => s.length);
        row.tip = 'pdf'; row.pagini = lens.length; row.caractere = lens.reduce((a, b) => a + b, 0);
        row.faraText = lens.map((n, i) => (n < PRAG ? i + 1 : 0)).filter(Boolean);
        if (row.faraText.length === row.pagini) row.nota = 'SCAN INTEGRAL — citire vizuală pagină cu pagină';
        else if (row.faraText.length) row.nota = `pagini fără text: ${ranges(row.faraText)} — citire vizuală`;
      } else if (ext === '.docx' || ext === '.doc') {
        const mammoth = require('mammoth');
        const r = await mammoth.extractRawText({ buffer: fs.readFileSync(p) });
        row.tip = 'word'; row.caractere = r.value.length; row.pagini = Math.max(1, Math.round(r.value.length / 2600));
        if (r.value.length < 50) row.nota = 'fără text extras — deschide manual (posibil .doc binar sau doar imagini)';
        else row.nota = 'pagini estimate (≈2.600 caractere/pagină)';
      } else if (TEXT.includes(ext)) {
        const s = fs.readFileSync(p, 'utf8'); row.tip = 'text'; row.caractere = s.length; row.pagini = Math.max(1, Math.round(s.length / 2600));
      } else if (ARH.includes(ext)) { row.tip = 'arhiva'; row.nota = 'ARHIVĂ NEDESFĂCUTĂ — dezarhivează într-un folder separat și reia inventarul'; }
      else if (IMG.includes(ext)) { row.tip = 'imagine'; row.pagini = 1; row.faraText = [1]; row.nota = 'imagine — citire vizuală'; }
      else if (ALT.includes(ext)) { row.tip = 'alt'; row.nota = 'nu se extrage automat — deschide manual (tabel / e-mail / semnătură)'; }
      else { row.nota = 'tip necunoscut — verifică dacă e relevant'; }
    } catch (e) { row.nota = 'EROARE la citire: ' + String(e.message).slice(0, 90) + ' — deschide manual'; row.tip = 'eroare'; }
    rows.push(row);
  }
  const tot = {
    documente: rows.length,
    pagini: rows.reduce((a, r) => a + (r.pagini || 0), 0),
    paginiFaraText: rows.reduce((a, r) => a + r.faraText.length, 0),
    arhive: rows.filter(r => r.tip === 'arhiva').length,
    manual: rows.filter(r => r.tip === 'alt' || r.tip === 'eroare').length,
  };
  if (JSON_OUT) { console.log(JSON.stringify({ folder: dir, prag: PRAG, tot, rows })); return; }
  console.log(`INVENTAR DE CITIRE — ${dir}\n`);
  for (const r of rows) {
    const pg = r.pagini === null ? '   —' : String(r.pagini).padStart(4);
    const ft = r.faraText.length ? String(r.faraText.length).padStart(4) : '   0';
    console.log(`[ ] ${pg} pag | ${ft} fără text | ${String(r.kb).padStart(6)} KB | ${r.fisier}${r.nota ? '\n        ↳ ' + r.nota : ''}`);
  }
  console.log(`\nTOTAL: ${tot.documente} fișiere · ${tot.pagini} pagini · ${tot.paginiFaraText} pagini FĂRĂ TEXT (sub ${PRAG} caractere) · ${tot.arhive} arhive nedesfăcute · ${tot.manual} de deschis manual`);
  if (tot.paginiFaraText || tot.arhive || tot.manual) {
    console.log('\n⚠ Dosarul NU e citit până când paginile fără text, arhivele și fișierele „de deschis manual" nu sunt parcurse.');
    console.log('  Paginile fără text se citesc VIZUAL (unealta Read pe PDF, în tranșe), nu se sar. Raportează utilizatorului „pagini citite X din Y".');
  } else console.log('\n✓ Toate paginile au strat de text. Citește fiecare document INTEGRAL (extract.js --chunk / Read pe tranșe) și bifează-l.');
})();
