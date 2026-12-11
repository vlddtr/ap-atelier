#!/usr/bin/env node
/*
 * cauta-dosar.js — caută un punct în TOATE documentele unui dosar și arată unde și ce scrie.
 *
 * La ce servește (întrebări puse zilnic și la care răspunsul din memorie a fost greșit):
 *   „noi ce am susținut despre asta în plângere / în întâmpinare / la Consiliu?"   (coerența pozițiilor proprii)
 *   „unde în dispozitiv / în raport / în ofertă scrie asta?"                        (locatorul exact)
 *   „oferta noastră are aceeași problemă pe care o reproșăm?"                       (testul oglinzii)
 *
 *   node scripts/cauta-dosar.js <folder> "<termeni>" [--doar "<fragment din numele fișierului>"]
 *                               [--fara "<fragment>"] [--oricare] [--max 40]
 *
 * Termenii: toți trebuie să apară în același paragraf (PDF: pe aceeași pagină); se potrivesc la
 * început de cuvânt, fără diacritice (garant → garanție, garanției). "frază între ghilimele" = exact.
 * Numerele se potrivesc exact (30 nu prinde 300). --oricare = e destul un termen.
 *
 * IMPORTANT: documentele fără strat de text (scanuri) NU pot fi căutate. Sunt listate la final —
 * „nu am găsit" nu înseamnă „nu există" cât timp lista aceea nu e goală.
 * Tipărește doar în terminal; nu scrie nimic în folderul dosarului.
 */
const fs = require('fs');
const path = require('path');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const VAL = ['doar', 'fara', 'max'];
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && VAL.includes(argv[i - 1].slice(2))));
const [dir, query] = pos;
if (!dir || !query || !fs.existsSync(dir)) { console.error('Folosire: node scripts/cauta-dosar.js <folder> "<termeni>" [--doar "<nume fișier>"] [--fara "<nume>"] [--oricare] [--max 40]'); process.exit(2); }
const MAX = +opt('max', 40), ORICARE = argv.includes('--oricare');
const fold = s => s.toLowerCase().replace(/[şș]/g, 's').replace(/[ţț]/g, 't').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const terms = [];
query.replace(/"([^"]+)"|(\S+)/g, (_, ph, w) => { terms.push(ph ? { ph: fold(ph) } : { w: fold(w) }); });
const reOf = t => t.ph ? new RegExp(t.ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')) : new RegExp('(?<![a-z0-9])' + t.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/\d$/.test(t.w) ? '(?![0-9])' : ''));
const RES = terms.map(reOf);

function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('~$')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
async function units(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.pdf') {
    const pages = await require('./extract-lib.js').pdfPages(file);
    return pages.map((t, i) => ({ loc: 'pag. ' + (i + 1), text: t }));
  }
  let text = null;
  if (ext === '.docx' || ext === '.doc') { const mammoth = require('mammoth'); text = (await mammoth.extractRawText({ buffer: fs.readFileSync(file) })).value; }
  else if (ext === '.txt' || ext === '.md') text = fs.readFileSync(file, 'utf8');
  if (text === null) return null;
  let chars = 0; const out = []; let k = 0;
  for (const p of text.split(/\n+/)) { const s = p.replace(/\s+/g, ' ').trim(); if (!s) continue; k++; out.push({ loc: `¶ ${k}, ≈pag. ${Math.floor(chars / 2600) + 1}`, text: s }); chars += s.length; }
  return out;
}
(async () => {
  const mem = require('./dosar-lib.js').load(dir);
  const doar = opt('doar') ? fold(opt('doar')) : null, fara = opt('fara') ? fold(opt('fara')) : null;
  let total = 0, files = 0; const necautate = [];
  console.log(`CĂUTARE ÎN DOSAR — „${query}"${doar ? ' | doar: ' + opt('doar') : ''}\n`);
  for (const f of walk(dir)) {
    const rel = path.relative(dir, f), fr = fold(rel);
    if ((doar && !fr.includes(doar)) || (fara && fr.includes(fara))) continue;
    let us; const c = mem && mem.get(rel);
    if (c && c.units) us = c.units.map(u => ({ loc: u.loc + (u.src === 'ocr' ? ' [OCR]' : ''), text: u.text }));
    else { try { us = await units(f); } catch (e) { necautate.push(rel + ' (eroare la citire)'); continue; } }
    if (us === null) { if (/\.(jpe?g|png|tiff?|zip|7z|rar|xlsx?|msg|eml)$/i.test(f)) necautate.push(rel + ' (' + path.extname(f).slice(1) + ')'); continue; }
    const chars = us.reduce((a, u) => a + u.text.length, 0);
    const goale = path.extname(f).toLowerCase() === '.pdf' ? us.filter(u => u.text.length < 200).length : 0;
    if (goale) necautate.push(`${rel} (${goale} din ${us.length} pagini fără text)`);
    if (!chars) continue;
    const hits = [];
    for (const u of us) { const ft = fold(u.text); const ok = ORICARE ? RES.some(r => r.test(ft)) : RES.every(r => r.test(ft)); if (!ok) continue; const m = RES.map(r => r.exec(ft)).filter(Boolean).sort((a, b) => a.index - b.index)[0]; hits.push({ loc: u.loc, ex: (m.index > 260 ? '…' : '') + u.text.slice(Math.max(0, m.index - 260), m.index + 420) + (u.text.length > m.index + 420 ? '…' : '') }); }
    if (!hits.length) continue;
    files++; console.log(`■ ${rel}  (${hits.length} ${hits.length === 1 ? 'loc' : 'locuri'})`);
    for (const h of hits.slice(0, 8)) { if (total >= MAX) break; total++; console.log(`   [${h.loc}] ${h.ex}\n`); }
    if (hits.length > 8) console.log(`   … și încă ${hits.length - 8} locuri în acest fișier (restrânge termenii sau --doar)\n`);
  }
  console.log(`REZULTAT: ${total} pasaje afișate din ${files} fișiere.${mem ? '' : ' (dosarul nu e deschis cu dosar.js: scanurile nu au fost căutate)'}`);
  if (necautate.length) { console.log(`\n⚠ NECĂUTATE (fără text sau alt format) — „nu am găsit" NU înseamnă „nu există" pentru acestea:`); necautate.forEach(n => console.log('   · ' + n)); }
  if (!total) console.log('Nimic găsit în documentele cu text. Încearcă un sinonim sau mai puțini termeni, apoi verifică vizual documentele necăutate.');
})();
