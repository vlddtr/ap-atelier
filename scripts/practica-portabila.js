// practica-portabila.js — PRACTICA FĂRĂ BAZA COMPLETĂ. Două trepte de rezervă, cu aceeași interfață:
//   „pachet"  references/practica-portabila/p-NN.jsonl.gz — considerente extrase din baza completă
//             (toate curțile de apel + CNSC cu verdict marcat ori cu soartă cunoscută la instanță),
//             cu citare, verdict, soarta la instanță și normele aplicate. Călătorește prin git.
//   „corpus"  deciziile incluse de la început în skill (references/jurisprudenta-cnsc|ca) — puține.
// Baza completă rămâne treapta întâi (motor.js); acestea servesc pe orice mașină care nu o are.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const REF = path.join(__dirname, '..', 'references');
const fold = s => s.toLowerCase().replace(/[şș]/g, 's').replace(/[ţț]/g, 't').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const MARK = /asupra cauzei de fata,? constata|consiliul[^.]{0,80}constata urmatoarele|analizand (actele|sustinerile|cererea|plangerea|recursul|motivele)|examinand (plangerea|actele|recursul|cererea)|curtea (retine|constata|apreciaza) (ca|urmatoarele)/;

function dirPachet() {
  const d = process.env.PRACTICA_PORTABILA || path.join(REF, 'practica-portabila');
  try { return fs.existsSync(d) && fs.readdirSync(d).some(f => /^p-\d+\.jsonl\.gz$/.test(f)) ? d : null; } catch (e) { return null; }
}
function manifest() { const d = dirPachet(); if (!d) return null; try { return JSON.parse(fs.readFileSync(path.join(d, 'MANIFEST.json'), 'utf8')); } catch (e) { return {}; } }
// parcurge pachetul fără a-l ține tot în memorie
function fiecarePachet(fn) {
  const d = dirPachet(); if (!d) return 0; let n = 0;
  for (const f of fs.readdirSync(d).filter(f => /^p-\d+\.jsonl\.gz$/.test(f)).sort()) {
    for (const ln of zlib.gunzipSync(fs.readFileSync(path.join(d, f))).toString('utf8').split('\n')) { if (!ln) continue; n++; if (fn(JSON.parse(ln)) === false) return n; }
  }
  return n;
}
// corpusul inclus în skill, adus la forma de „considerente": paragrafele de după începutul considerentelor
function fiecareCorpus(fn) {
  let n = 0;
  for (const [sub, organ] of [['jurisprudenta-cnsc/decizii', 'CNSC'], ['jurisprudenta-cnsc/decizii-noi', 'CNSC'], ['jurisprudenta-ca/decizii', 'Curte de apel']]) {
    const d = path.join(REF, sub); if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter(x => x.endsWith('.txt'))) {
      const t = fs.readFileSync(path.join(d, f), 'utf8'); const ft = fold(t); const m = MARK.exec(ft);
      const corp = m ? t.slice(Math.min(t.length, Math.round(m.index * t.length / ft.length))) : t;
      const id = f.replace(/\.txt$/, ''); const bucati = []; let cur = '';
      for (const p of corp.split(/\n\s*\n|\n(?=[A-ZĂÂÎȘȚ])/)) { cur += (cur ? ' ' : '') + p.replace(/\s+/g, ' ').trim(); if (cur.length > 1800) { bucati.push(cur); cur = ''; } }
      if (cur.length > 300) bucati.push(cur);
      for (let i = 0; i < bucati.length; i++) { n++; if (fn({ id: id + '#' + (i + 1), bo: id, organ, citare: (organ === 'CNSC' ? 'CNSC, ' : 'Curte de apel, ') + id + ' (corpusul skill-ului — ia numărul și data din antetul deciziei)', citabil: 0, verdict: null, soarta: [], norme: [], text: bucati[i] }) === false) return n; }
    }
  }
  return n;
}
function treapta() { return dirPachet() ? 'pachet' : 'corpus'; }
const fiecare = fn => (dirPachet() ? fiecarePachet(fn) : fiecareCorpus(fn));
// rădăcina unui cuvânt, tolerantă la diacritice, pentru căutare direct pe textul cu diacritice
const stem = w => (w.length > 7 ? w.slice(0, -2) : w.length > 5 ? w.slice(0, -1) : w);
const tol = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/a/g, '[aăâ]').replace(/i/g, '[iî]').replace(/s/g, '[sșş]').replace(/t/g, '[tțţ]');
function cauta(cuvinte, { norma, organ, din, exclude, toate = false, limita = 400 } = {}) {
  const st = cuvinte.map(stem); const res = st.map(s => new RegExp('(?<![a-zăâîșțşţ0-9])' + tol(s), 'i'));
  const nq = norma ? fold(norma).replace(/legea nr\.\s*/, 'l.').replace(/\s+/g, '') : null;
  const prag = toate ? st.length : Math.max(2, Math.ceil(st.length * 0.5)); const out = [];
  fiecare(u => {
    if (exclude && (exclude.has(u.bo) || exclude.has(u.id))) return;
    if (organ && !fold(u.organ).includes(fold(organ))) return;
    if (din && !((/^BO(\d{4})/.exec(u.bo) || [])[1] >= String(din) || (/(\d{4})\)?\s*$/.exec(u.citare) || [])[1] >= String(din) || (/din \d{2}\.\d{2}\.(\d{4})/.exec(u.citare) || [])[1] >= String(din))) return;
    if (nq && !(u.norme || []).some(x => fold(x).replace(/\s+/g, '').includes(nq))) return;
    let cov = 0; for (const r of res) if (r.test(u.text)) cov++;
    if (cov >= prag) out.push(Object.assign({ cov }, u));
  });
  out.sort((a, b) => b.cov - a.cov || (b.citabil || 0) - (a.citabil || 0));
  return out.slice(0, limita);
}
function decizie(ref) {
  const r = String(ref).trim(); const nr = (/(\d{1,5}\/C\d{1,2}\/[\d, \/]+)/.exec(r) || [])[1]; const us = [];
  fiecare(u => { if (u.bo === r || u.id === r || (nr && u.citare.includes(nr.trim().replace(/[,\s]+$/, ''))) || (!nr && r.length > 8 && u.citare.includes(r))) us.push(u); });
  if (!us.length) return null;
  return { id: us[0].bo, citare: us[0].citare.replace(/ \(corpusul.*$/, ''), organ: us[0].organ, text: us.map(u => u.text).join('\n\n'), soarta: (us.find(u => (u.soarta || []).length) || { soarta: [] }).soarta.map(x => ({ s: x[0], h: x[1] })), partial: true, suspect: us.some(u => u.cs) };
}
module.exports = { dirPachet, manifest, treapta, fiecare, cauta, decizie, stem, fold, MARK };
