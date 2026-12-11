#!/usr/bin/env node
/*
 * dosar.js — deschide un dosar ÎN ECONOMIE: textul se extrage o singură dată (scanurile trec prin OCR
 * local), iar starea lucrului stă pe disc, în afara folderului dosarului.
 *
 *   node scripts/dosar.js deschide <folder> [--fara-ocr] [--ocr-max 300]
 *        construiește/împrospătează memoria de text; arată ce e NOU sau MODIFICAT de la ultima
 *        deschidere, ce pagini au rămas fără text, ce fișe există și STAREA lucrului (stare.md)
 *   node scripts/dosar.js text <folder> "<fragment din numele documentului>" [--pag 3-7]
 *        textul paginilor cerute, din memorie (nu tot documentul)
 *
 * În spațiul de lucru (calea e afișată) scrii cu unealta Write:
 *   stare.md          obiectivul, stadiul, ce s-a decis, ce a corectat utilizatorul, ce urmează — se
 *                     RECITEȘTE după orice rezumare a contextului, în locul documentelor
 *   fise/<cheie>.md   fișa fiecărui document citit integral: fapte cu pagină, citate exacte utile
 *   harta.json        harta cauzei
 * Regula: un document cu fișă NU se mai recitește; se caută în el (cauta-dosar.js) sau i se cer
 * paginile (dosar.js text). Textul din OCR servește la citit și căutat; orice citat ori cifră care
 * intră în act dintr-o pagină OCR se verifică vizual pe ACEA pagină (o imagine, nu tot documentul).
 */
const fs = require('fs');
const path = require('path');
const { wsPath, build, load, fold } = require('./dosar-lib.js');
const argv = process.argv.slice(2);
const cmd = argv[0], folder = argv[1];
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
if (!cmd || !folder || !fs.existsSync(folder)) { console.error('Folosire: node scripts/dosar.js deschide <folder> [--fara-ocr] [--ocr-max 300]   |   text <folder> "<document>" [--pag 3-7]'); process.exit(2); }

(async () => {
  if (cmd === 'deschide') {
    const { ws, docs, ocrRamase } = await build(folder, { ocrOn: !argv.includes('--fara-ocr'), ocrMax: +opt('ocr-max', 300), log: m => console.error(m) });
    let P = 0, T = 0, O = 0, G = 0; const noi = [];
    console.log(`DOSAR — ${path.resolve(folder)}\nSpațiu de lucru: ${ws}\n`);
    for (const d of docs) {
      const u = d.c.units; const fisa = fs.existsSync(path.join(ws, 'fise', d.key + '.md'));
      if (!u) { console.log(`  [${fisa ? 'fișă' : '    '}]    —      | ${d.rel}  ↳ ${d.c.err ? 'eroare: ' + d.c.err : 'format necitit automat — deschide manual'}`); continue; }
      const pdf = /\.pdf$/i.test(d.rel) || /\.(jpe?g|png|tiff?|bmp)$/i.test(d.rel);
      const t = u.filter(x => x.src === 'text').length, o = u.filter(x => x.src === 'ocr').length, g = u.filter(x => x.src === 'gol' || x.src === 'ilizibil').length;
      const pg = pdf ? u.length : Math.max(1, Math.round(u.reduce((a, x) => a + x.text.length, 0) / 2600));
      P += pg; if (pdf) { T += t; O += o; G += g; } else T += pg;
      if (d.stare !== 'neschimbat') noi.push(d.rel);
      console.log(`  [${fisa ? 'fișă' : '    '}] ${String(pg).padStart(4)} pag${pdf && (o || g) ? ` (text ${t} · OCR ${o} · de citit vizual ${g})` : ''} | ${d.stare === 'neschimbat' ? '' : d.stare + ' | '}${d.rel}${fisa ? '' : '\n           ↳ fișa se scrie la: fise/' + d.key + '.md'}`);
    }
    console.log(`\nTOTAL: ${docs.length} fișiere · ${P} pagini · text ${T} · OCR ${O} · de citit vizual ${G}${ocrRamase ? ` (din care ${ocrRamase} încă netrecute prin OCR — rulează din nou comanda, eventual în fundal, cu --ocr-max mai mare)` : ''}`);
    if (noi.length && noi.length < docs.length) console.log(`NOI SAU MODIFICATE de la ultima deschidere (${noi.length}) — doar acestea se citesc acum: ${noi.slice(0, 12).join(' ; ')}${noi.length > 12 ? ' …' : ''}`);
    const sf = path.join(ws, 'stare.md');
    if (fs.existsSync(sf)) console.log('\n===== STAREA LUCRULUI (stare.md) =====\n' + fs.readFileSync(sf, 'utf8').slice(0, 7000));
    else console.log(`\nNu există încă stare.md. După analiză, scrie-l la: ${sf}\n(obiectivul clientului, stadiul, ce a decis și ce a corectat utilizatorul, ce urmează, unde e ultimul livrabil).`);
    if (fs.existsSync(path.join(ws, 'harta.json'))) console.log('Harta cauzei: ' + path.join(ws, 'harta.json'));
    return;
  }
  if (cmd === 'text') {
    const m = load(folder); if (!m) { console.error('Dosarul nu a fost deschis încă: node scripts/dosar.js deschide <folder>'); process.exit(2); }
    const q = fold(argv[2] || ''); const hit = [...m.values()].filter(c => fold(c.rel).includes(q));
    if (hit.length !== 1) { console.error(hit.length ? 'Mai multe documente se potrivesc:\n  ' + hit.map(c => c.rel).join('\n  ') : 'Niciun document cu „' + argv[2] + '" în nume.'); process.exit(1); }
    const c = hit[0]; const [a, b] = (opt('pag', '1-999999')).split('-').map(Number); const z = b || a;
    const us = (c.units || []).filter(u => (/^pag/.test(u.loc) ? u.n : +(/≈pag\. (\d+)/.exec(u.loc) || [0, u.n])[1]) >= a && (/^pag/.test(u.loc) ? u.n : +(/≈pag\. (\d+)/.exec(u.loc) || [0, u.n])[1]) <= z);
    console.log(`${c.rel} — ${us.length} unități (pag. ${a}-${z === 999999 ? 'sfârșit' : z})\n`);
    let lastPg = null;
    for (const u of us) {
      if (/^pag/.test(u.loc)) console.log(`— ${u.loc}${u.src === 'ocr' ? ' [OCR — citatul se verifică vizual]' : u.src !== 'text' ? ' [FĂRĂ TEXT — de citit vizual]' : ''} —\n${u.text}\n`);
      else { const pg = (/≈pag\. (\d+)/.exec(u.loc) || [])[1]; if (pg !== lastPg) { console.log(`— ≈pag. ${pg} —`); lastPg = pg; } console.log(`[¶ ${u.n}] ${u.text}`); }
    }
    return;
  }
  console.error('Comandă necunoscută: ' + cmd); process.exit(2);
})();
