#!/usr/bin/env node
/*
 * build-practica-portabila.js — construiește PACHETUL PORTABIL de practică din baza completă.
 * Se rulează pe mașina care are baza (motor.js --diag), rar (când baza s-a îmbogățit), apoi se comite.
 *   node scripts/build-practica-portabila.js [--out <folder>]
 * Ce intră: considerentele (motivare) ale curților de apel + considerentele CNSC cu verdict marcat
 * ori cu soartă cunoscută la instanță. Textele se curăță de nume (lista privată de tokeni + numele în
 * majuscule după „Asocierea/intimata/contestatoarea" + identificatori), ca în restul skill-ului.
 */
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const ML = require('./motor-lib.js'); const { anonymize } = require('./anon-lib.js');
const argv = process.argv.slice(2); const iO = argv.indexOf('--out');
const OUT = iO >= 0 ? argv[iO + 1] : path.join(__dirname, '..', 'references', 'practica-portabila');
const db = ML.open(); if (!db || !db.baza) { console.error('Baza completă nu e conectată pe această mașină (node scripts/motor.js --diag).'); process.exit(3); }
const L = 'A-Za-zĂÂÎȘȚăâîșț0-9';
const tf = path.join(__dirname, '..', 'setup', 'tokens-clienti.txt');
const toks = fs.existsSync(tf) ? fs.readFileSync(tf, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#') && !s.startsWith('[')).sort((a, b) => b.length - a.length) : [];
const tokRe = toks.length ? new RegExp('(?<![' + L + '])(?:' + toks.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\-–]+')).join('|') + ')(?![' + L + '])', 'gi') : null;
const STOP = /^(CNSC|ANAP|SEAP|SICAP|DUAE|TVA|CPV|UE|CJUE|ICCJ|ÎCCJ|PNRR|POR|SRL|SA|S\.R\.L\.|S\.A\.|PARTE|AUTORITATE|OPERATOR|ECONOMIC|NR|ART|LOT|LOTUL|DE|IN|ÎN|SI|ȘI|LA|CU)$/;
const roleRe = /\b(Asocierea|Asocierii|asocierea|asocierii|intimata|Intimata|intimatei|contestatoarea|Contestatoarea|contestatoarei|petenta|Petenta|petentei|intervenienta|Intervenienta|intervenientei|liderul|liderului)\s+((?:S\.?C\.?\s+)?[A-ZĂÂÎȘȚ][A-ZĂÂÎȘȚ0-9&.]{2,}(?:\s*[-–]\s*[A-ZĂÂÎȘȚ][A-ZĂÂÎȘȚ0-9&.]{1,}|\s+[A-ZĂÂÎȘȚ][A-ZĂÂÎȘȚ0-9&.]{2,}){0,8}(?:\s+S\.?R\.?L\.?|\s+S\.?A\.?)?)/g;
// persoane fizice (reprezentanți, experți) și e-mailuri — listele de tokeni nu le văd
const FUNC = /^(Președinte|Presedinte|Primar|Director|Manager|Ministru|Prefect|Judecător|Judecator|Avocat|Inginer|Expert|Administrator|Consilier|Secretar|Grefier|Arhitect|Diriginte|Șef|Sef|Doctor|Profesor|Notar|Executor|Lichidator|Auditor|Contabil|Reprezentant|Coordonator|Responsabil|Specialist|Proiectant|Președintele|Directorul|General|Executiv|Adjunct|Tehnic|Economic|Comercial)$/;
const NUME = '[A-ZĂÂÎȘȚ][a-zăâîșțA-ZĂÂÎȘȚ]+(?:[- ][A-ZĂÂÎȘȚ][a-zăâîșțA-ZĂÂÎȘȚ]+){0,3}';
const reRep = new RegExp('(reprezentat[ăa]?\\s+(?:legal\\s+|convențional\\s+|conventional\\s+)?(?:de|prin)(?:\\s+c[ăa]tre)?(?:\\s+(?:dl\\.?|dna\\.?|domnul|doamna|avocat|av\\.))?)\\s+(' + NUME + ')', 'g');
const reTit = new RegExp('\\b(dl\\.?|dlui|d-lui|dna\\.?|dnei|d-nei|domnul|domnului|doamna|doamnei|Dl\\.?|Dna\\.?|Domnul|Doamna)\\s+(' + NUME + ')', 'g');
const reMail = /[\wăâîșțĂÂÎȘȚ.+-]+@[\w-]+(?:\.[\w-]+)+|\b[\w.]+gmail\.com\b/g;
function curata(t) {
  t = t.replace(reRep, (m, pre, nume) => (FUNC.test(nume.split(/[ -]/)[0]) ? m : pre + ' [PERSOANĂ]'));
  t = t.replace(reTit, (m, tit, nume) => (FUNC.test(nume.split(/[ -]/)[0]) ? m : tit + ' [PERSOANĂ]'));
  t = t.replace(reMail, '[EMAIL]');
  if (tokRe) t = t.replace(tokRe, '[PARTE]');
  t = t.replace(roleRe, (m, r, name) => (STOP.test(name.replace(/^S\.?C\.?\s+/, '').split(/[\s\-–]+/)[0]) ? m : r + ' [PARTE]'));
  return anonymize(t).replace(/\[PARTE\](?:\s*[-–]\s*\[PARTE\])+/g, '[PARTE]');
}
console.log('Citesc baza din ' + db.dir + ' …');
const ctl = new Map(); for (const r of db.baza.prepare('SELECT unitate u, soarta s, citare h FROM control').all()) { if (!ctl.has(r.u)) ctl.set(r.u, []); if (ctl.get(r.u).length < 2) ctl.get(r.u).push([r.s, curata(r.h || '')]); }
const nor = new Map(); for (const r of db.baza.prepare('SELECT unitate u, norma n FROM norme').all()) { if (!nor.has(r.u)) nor.set(r.u, []); if (nor.get(r.u).length < 12) nor.get(r.u).push(r.n); }
const susp = new Set(); if (db.texte) for (const d of db.texte.prepare("SELECT id, citare, text FROM doc WHERE organ = 'CNSC'").iterate()) { try { if (ML.citareSuspecta(d.citare, ML.decode(d.text))) susp.add(d.id); } catch (e) { /* text ilizibil */ } }
console.log('Decizii CNSC cu citare îndoielnică: ' + susp.size);
const rows = db.baza.prepare("SELECT id, bo, organ, citare, citabil, verdict, text FROM unitati WHERE fel = 'motivare' AND (organ <> 'CNSC' OR verdict IS NOT NULL OR id IN (SELECT unitate FROM control)) ORDER BY organ, bo").all();
fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) if (/^p-\d+\.jsonl\.gz$/.test(f)) fs.unlinkSync(path.join(OUT, f));
let buf = [], sz = 0, k = 0, n = 0, bytes = 0; const dec = new Set(); const pe = {};
const flush = () => { if (!buf.length) return; k++; const gz = zlib.gzipSync(Buffer.from(buf.join('\n') + '\n', 'utf8'), { level: 9 }); fs.writeFileSync(path.join(OUT, 'p-' + String(k).padStart(2, '0') + '.jsonl.gz'), gz); bytes += gz.length; buf = []; sz = 0; };
for (const r of rows) {
  const text = curata(ML.decode(r.text)); if (text.length < 200) continue;
  const u = { id: r.id, bo: r.bo, organ: r.organ, citare: curata(r.citare || ''), citabil: r.citabil, verdict: r.verdict || null, soarta: ctl.get(r.id) || [], norme: nor.get(r.id) || [], text }; if (susp.has(r.bo)) u.cs = 1;
  const ln = JSON.stringify(u); buf.push(ln); sz += ln.length; n++; dec.add(r.bo); pe[r.organ === 'CNSC' ? 'CNSC' : 'instanțe'] = (pe[r.organ === 'CNSC' ? 'CNSC' : 'instanțe'] || 0) + 1;
  if (sz > 45e6) flush();
  if (n % 8000 === 0) console.log('  ' + n + ' considerente …');
}
flush();
fs.writeFileSync(path.join(OUT, 'MANIFEST.json'), JSON.stringify({ construit: new Date().toISOString().slice(0, 10), considerente: n, decizii: dec.size, pe_organ: pe, fisiere: k, criteriu: 'motivare: toate curțile de apel + CNSC cu verdict marcat ori cu soartă cunoscută la instanță', nota: 'extras din baza completă; textele sunt curățate de nume' }, null, 2), 'utf8');
console.log(`Gata: ${n} considerente din ${dec.size} decizii, ${k} fișiere, ${(bytes / 1e6).toFixed(1)} MB comprimat → ${OUT}`);
