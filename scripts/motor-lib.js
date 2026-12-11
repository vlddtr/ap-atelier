// motor-lib.js — acces comun la baza de jurisprudență (motorul de argumente), pentru uneltele care
// VERIFICĂ o citare: decizia există, pasajul se regăsește literal, e în considerente, n-a fost desființată.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { normFlat } = require('./extract-lib.js');
const fold = s => s.toLowerCase().replace(/[şș]/g, 's').replace(/[ţț]/g, 't').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function locate() {
  if (process.env.MOTOR_FARA_BAZA) return null;
  const c = []; const env = process.env.MOTOR_ARGUMENTE;
  if (env) c.push(path.join(env, 'cod-si-baze', '_app', 'date'), path.join(env, '_app', 'date'), env);
  for (const L of 'DEFGHIJKLMNOPQRSTUVWXYZ') c.push(L + ':\\Motor-argumente\\cod-si-baze\\_app\\date', L + ':\\Jurisprudenta Achizitii\\_app\\date');
  c.push('C:\\Baza de date\\_app\\date', 'C:\\Motor-argumente\\cod-si-baze\\_app\\date');
  for (const d of c) { try { if (fs.existsSync(path.join(d, 'texte.db'))) return d; } catch (e) { /* unitate absentă */ } }
  return null;
}
function open() {
  const dir = locate(); if (!dir) return null;
  const emit = process.emitWarning; process.emitWarning = (w, ...r) => (/SQLite/i.test(String(w)) ? undefined : emit.call(process, w, ...r));
  let DatabaseSync; try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) { return null; }
  const o = f => (fs.existsSync(path.join(dir, f)) ? new DatabaseSync(path.join(dir, f), { readOnly: true }) : null);
  return { dir, baza: o('baza.db'), texte: o('texte.db') };
}
function decode(v) {
  if (v == null) return ''; if (typeof v === 'string') return v;
  const b = Buffer.from(v); if (b[0] === 0x78) { try { return zlib.inflateSync(b).toString('utf8'); } catch (e) { /* nu e zlib */ } }
  return b.toString('utf8');
}
// CITARE SUSPECTĂ: în textul deciziei nu există nicio dată din cele 200 de zile dinaintea datei din citare.
// Măsurat la 11.12.2026: ~10% din deciziile CNSC cu dată în citare (1.516 din 14.551) — numărul și data
// din citare aparțin probabil altei decizii cu același număr de buletin din alt an. Tot atunci e îndoielnică
// și soarta la instanță legată de ea.
function citareSuspecta(citare, text) {
  const m = /din (\d{2})\.(\d{2})\.(\d{4})/.exec(citare || ''); if (!m || !/CNSC/.test(citare)) return false;
  const dc = Date.UTC(+m[3], +m[2] - 1, +m[1]);
  const ds = [...String(text).matchAll(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/g)].map(x => Date.UTC(+x[3], +x[2] - 1, +x[1]));
  if (ds.length < 3) return false;
  return !ds.some(x => x <= dc + 5 * 864e5 && x >= dc - 200 * 864e5);
}
const MARK = /asupra cauzei de fata,? constata|consiliul[^.]{0,80}constata urmatoarele|analizand (actele|sustinerile|cererea|plangerea|recursul|motivele)|examinand (plangerea|actele|recursul|cererea)|curtea (retine|constata|apreciaza) (ca|urmatoarele)/;
// găsește hotărârea după id (BO2024_585), după numărul deciziei (1324/C7/1535) sau după un fragment de citare
function decizie(db, ref) {
  if (!db || !db.texte) return null;
  const r = String(ref).trim(); let row = db.texte.prepare('SELECT id, citare, organ, an, solutie, text FROM doc WHERE id = ?').get(r);
  if (!row) { const m = /(\d{1,5}\/C\d{1,2}\/[\d, \/]+)/.exec(r) || /nr\.\s*([\d\/A-Za-z]+)[^\d]{1,12}(\d{2}\.\d{2}\.\d{4})/.exec(r); const key = m ? m[1].trim().replace(/[,\s]+$/, '') : r; row = db.texte.prepare('SELECT id, citare, organ, an, solutie, text FROM doc WHERE citare LIKE ? LIMIT 1').get('%' + key + '%'); }
  if (!row) return null;
  const soarta = db.baza ? db.baza.prepare('SELECT DISTINCT c.soarta s, c.citare h FROM control c JOIN unitati u ON u.id = c.unitate WHERE u.bo = ?').all(row.id) : [];
  const text = decode(row.text);
  return { id: row.id, citare: row.citare, organ: row.organ, an: row.an, solutie: row.solutie, text, soarta, suspect: citareSuspecta(row.citare, text) };
}
// pasajul se regăsește literal? în ce parte a hotărârii?
function verificaCitat(dec, citat) {
  const T = fold(normFlat(dec.text));
  const segs = fold(normFlat(citat)).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|\(\s*\.\.\.\s*\)|…|\.\.\.)\s*/).filter(s => s.length >= 20);
  if (!segs.length) return { gasit: false, motiv: 'citat prea scurt (min. 40 de caractere exacte)' };
  let pos = -1; for (const s of segs) { const p = T.indexOf(s); if (p < 0) return { gasit: false, motiv: 'nu se regăsește literal: „' + s.slice(0, 60) + '…"' }; if (pos < 0) pos = p; }
  const m = MARK.exec(T);
  return { gasit: true, sectiune: !m ? 'nedeterminat' : pos >= m.index ? 'considerente' : 'sustineri' };
}
// SURSA de practică disponibilă pe această mașină, în trepte: baza completă → pachetul portabil → corpusul din skill
function sursa() {
  const db = open();
  if (db && db.texte) return { tip: 'baza', nume: 'baza completă', decizie: ref => decizie(db, ref), verifica: verificaCitat };
  const P = require('./practica-portabila.js'); const tip = P.treapta();
  return { tip, nume: tip === 'pachet' ? 'pachetul portabil' : 'corpusul din skill', decizie: ref => P.decizie(ref),
    verifica: (dec, citat) => { const T = fold(normFlat(dec.text)); const segs = fold(normFlat(citat)).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|\(\s*\.\.\.\s*\)|…|\.\.\.)\s*/).filter(s => s.length >= 20); if (!segs.length) return { gasit: false, motiv: 'citat prea scurt (min. 40 de caractere exacte)' }; for (const s of segs) if (!T.includes(s)) return { gasit: false, motiv: 'nu se regăsește în considerentele incluse: „' + s.slice(0, 60) + '…"' }; return { gasit: true, sectiune: 'considerente' }; } };
}
module.exports = { locate, open, decode, decizie, verificaCitat, fold, MARK, sursa, citareSuspecta };
