#!/usr/bin/env node
/*
 * motor.js — conector la BAZA DE JURISPRUDENTA a utilizatorului („motorul de argumente"):
 * ~150.000 de considerente indexate (CNSC + curti de apel + ICCJ + CJUE) si ~43.000 de hotarari
 * integrale, in doua baze SQLite cu index de text integral (FTS5). Baza NU calatoreste cu skill-ul
 * (zeci de GB, pe stick / disc / server); skill-ul doar o interogheaza cand e conectata.
 *
 *   node scripts/motor.js --diag                           unde e baza, ce tabele si cate randuri
 *   node scripts/motor.js "cumul utilaje"                  considerente (unitati de argument), BM25
 *        [--organ CNSC|CA|ICCJ|CJUE] [--din 2021] [--verdict admis|respins] [--fel motivare] [--max 12]
 *   node scripts/motor.js --integral "magazin online pret" cautare in textul integral al hotararilor
 *   node scripts/motor.js --doc BO2024_585 [--around "fraza"] [--chunk 2]   hotararea integrala
 *   node scripts/motor.js --norma "art. 210 alin. (3) L.98/2016" ["termeni"] considerentele care aplica norma
 *   node scripts/motor.js --teze "pret neobisnuit"         teze de argument, cu nr. de confirmari/desfiintari
 *   node scripts/motor.js --vecini <id unitate>            considerente apropiate (serie de decizii)
 *        [--citabil]  doar unitati cu citare completa (numar + data)
 *   node scripts/motor.js --confrunta "<teza in cuvinte>" [--norma "art. …"] [--organ …] [--din 2019]
 *        CONFRUNTAREA unei teze cu practica, intr-un singur apel: cate considerente apropiate au primit
 *        si cate au respins critica, daca practica e CONVERGENTA sau IMPARTITA, si cele mai apropiate
 *        considerente din fiecare tabara. Se ruleaza pentru FIECARE critica inainte de a o pune in act.
 *   node scripts/motor.js --rate "pret neobisnuit scazut justificare"   cum au fost solutionate criticile
 *        de acest fel (primite / respinse) si ce s-a intamplat cu deciziile la instanta — orientare, nu predictie
 *
 * Fiecare rezultat CNSC poarta SOARTA LA INSTANTA cand baza o are (mentinuta / desfiintata /
 * modificata in parte): o decizie desfiintata NU se citeaza ca practica a Consiliului.
 *
 * Interogarea: cuvinte simple = toate obligatorii, cu terminatie libera (utilaj → utilaje,
 * utilajelor); diacriticele nu conteaza. Sintaxa FTS5 se poate scrie direct: "cumul de utilaje",
 * a OR b, NEAR(pret scazut, 8).
 *
 * Unde cauta baza: variabila MOTOR_ARGUMENTE (folderul care contine cod-si-baze sau _app), apoi
 * X:\Motor-argumente pe orice litera de unitate, apoi C:\Baza de date. Daca nu e conectata, iese
 * cu cod 3 si spune ce sa faci (fallback: suggest-jurisprudenta.js pe corpusul din skill).
 *
 * REGULI DE FOLOSIRE (stil-corectii §10, biblioteca-locala.md „Motorul de argumente"):
 *   1. Un pasaj gasit se citeaza DOAR dupa ce ai verificat in hotararea integrala (--doc … --around)
 *      ca e VOCEA organului (considerentele), nu redarea sustinerilor unei parti.
 *   2. Se citeaza decizia (numar/buletin si data), nu numarul contestatiei si nu dosarul.
 *   3. Testul de potrivire a ratio-ului ramane obligatoriu (harta-combatere.md).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const argv = process.argv.slice(2);
const flag = n => argv.includes('--' + n);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const VALUED = ['organ', 'din', 'verdict', 'fel', 'max', 'doc', 'around', 'chunk', 'integral', 'norma', 'teze', 'vecini', 'confrunta'];
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && VALUED.includes(argv[i - 1].slice(2))));

function candidates() {
  const c = [];
  const env = process.env.MOTOR_ARGUMENTE;
  if (env) c.push(path.join(env, 'cod-si-baze', '_app', 'date'), path.join(env, '_app', 'date'), env);
  for (const L of 'DEFGHIJKLMNOPQRSTUVWXYZ') c.push(L + ':\\Motor-argumente\\cod-si-baze\\_app\\date', L + ':\\Jurisprudenta Achizitii\\_app\\date');
  c.push('C:\\Baza de date\\_app\\date', 'C:\\Motor-argumente\\cod-si-baze\\_app\\date');
  return c;
}
function locate() { if (process.env.MOTOR_FARA_BAZA) return null; for (const d of candidates()) { try { if (fs.existsSync(path.join(d, 'baza.db')) || fs.existsSync(path.join(d, 'texte.db'))) return d; } catch (e) { /* unitate absenta */ } } return null; }

const dir = locate();
if (!dir) {
  // fără baza completă: aceleași comenzi pe pachetul portabil de practică ori, în lipsa lui, pe corpusul din skill
  require('./motor-portabil.js').run(argv);
  process.exit(0);
}
if (false) {
  console.error('MOTORUL DE ARGUMENTE NU E CONECTAT (stick-ul / discul cu baza nu e montat).');
  console.error('  • conectează stick-ul sau setează MOTOR_ARGUMENTE=<folderul bazei>, apoi reia;');
  console.error('  • până atunci: node scripts/suggest-jurisprudenta.js "<temă>" (corpusul mic din skill).');
  console.error('  Spune-i utilizatorului că baza nu e conectată — nu declara „nu există jurisprudență".');
  process.exit(3);
}
const emit = process.emitWarning; process.emitWarning = (w, ...r) => (/SQLite/i.test(String(w)) ? undefined : emit.call(process, w, ...r));
let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) { console.error('Node fără modulul node:sqlite (trebuie Node ≥ 22.5). Alternativ: python -I -X utf8 + sqlite3.'); process.exit(4); }
const open = f => { const p = path.join(dir, f); return fs.existsSync(p) ? new DatabaseSync(p, { readOnly: true }) : null; };
const baza = open('baza.db'), texte = open('texte.db');
const cols = (db, t) => db.prepare(`PRAGMA table_info("${t}")`).all().map(r => r.name);
const tables = db => db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE '%\\_data' ESCAPE '\\' AND name NOT LIKE '%\\_idx' ESCAPE '\\' AND name NOT LIKE '%\\_docsize' ESCAPE '\\' AND name NOT LIKE '%\\_config' ESCAPE '\\' AND name NOT LIKE '%\\_content' ESCAPE '\\'").all().map(r => r.name);

function decode(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  const b = Buffer.from(v);
  if (b[0] === 0x78) { try { return zlib.inflateSync(b).toString('utf8'); } catch (e) { /* nu e zlib */ } }
  const s = b.toString('utf8');
  if (/[a-zăâîșț]{4,} [a-zăâîșț]{2,}/i.test(s.slice(0, 400))) return s;
  return '[TEXT SIGILAT — această copie a bazei ține textele sigilate; deschide-le cu _index/sigiliu.py (python -I -X utf8) sau folosește copia de lucru]';
}
function ftsQuery(q) {
  if (/["*()]|\b(AND|OR|NOT|NEAR)\b/.test(q)) return q;
  return q.split(/\s+/).filter(w => w.length > 1).map(w => '"' + w.replace(/"/g, '') + '"*').join(' AND ');
}
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function around(text, q, span = 420) {
  const ft = fold(text); const ws = fold(q).replace(/["*()]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(and|or|not|near)$/.test(w));
  let pos = 0, best = -1;
  const occ = ws.map(w => { const o = []; let i = ft.indexOf(w); while (i >= 0 && o.length < 60) { o.push(i); i = ft.indexOf(w, i + 1); } return o; });
  const anchor = occ.filter(o => o.length).sort((a, b) => a.length - b.length)[0] || [];
  for (const p0 of anchor) { const sc = occ.filter(o => o.some(x => Math.abs(x - p0) < 400)).length; if (sc > best) { best = sc; pos = p0; } }
  const a = Math.max(0, pos - span), b = Math.min(text.length, pos + span);
  return (a ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < text.length ? '…' : '');
}
// in ce parte a hotararii cade pasajul: sustinerile partilor sau considerentele organului
function sectiune(text, q) {
  const ft = fold(text); const ws = fold(q).replace(/["*()]/g, ' ').split(/\s+/).filter(w => w.length > 2);
  let pos = -1; for (const w of ws) { pos = ft.indexOf(w); if (pos >= 0) break; }
  if (pos < 0) return null;
  const m = /asupra cauzei de fata,? constata|consiliul[^.]{0,80}constata urmatoarele|analizand (actele|sustinerile|cererea|plangerea|recursul|motivele)|examinand (plangerea|actele|recursul|cererea)|curtea (retine|constata|apreciaza) (ca|urmatoarele)/.exec(ft);
  if (!m) return 'secțiune NEDETERMINATĂ automat — citește în jur și stabilește cine vorbește';
  return pos >= m.index ? 'pasajul e DUPĂ începutul considerentelor (organul vorbește; atenție, organul poate reda acolo și susținerile unei părți)'
    : '⚠ pasajul e ÎNAINTE de considerente = SUSȚINERILE PĂRȚILOR / expunerea cauzei — NU se citează ca reținere a organului';
}
const { citareSuspecta } = require('./motor-lib.js'); const _cs = new Map();
function suspecta(r) { if (!texte || !r || r.organ !== 'CNSC' || !r.bo) return ''; if (!_cs.has(r.bo)) { let s = false; try { const d = texte.prepare('SELECT citare, text FROM doc WHERE id = ?').get(r.bo); if (d) s = citareSuspecta(d.citare, decode(d.text)); } catch (e) { /* fără text */ } _cs.set(r.bo, s); } return _cs.get(r.bo) ? '\n   ⚠ CITARE DE VERIFICAT: datele din textul deciziei nu se potrivesc cu data din citare (în bază, numărul/data pot aparține altei decizii cu același număr de buletin); ia numărul și data din hotărârea de pe portalul CNSC înainte de a o cita' : ''; }
const soartaStmt = () => baza && tables(baza).includes('control') ? baza.prepare('SELECT soarta, citare, eticheta FROM control WHERE unitate = ? LIMIT 3') : null;
function soarta(st, id) {
  if (!st) return '';
  const rs = st.all(id); if (!rs.length) return '';
  const bad = rs.some(r => /desfiintat|modificat|diferite/.test(r.soarta));
  return '\n   ' + (bad ? '⚠ ' : '') + 'SOARTA LA INSTANȚĂ: ' + rs.map(r => `${r.soarta.replace(/_/g, ' ')} — ${r.citare}`).join(' ; ') + (bad ? '  → nu o cita ca practică a Consiliului fără să citești hotărârea instanței' : '');
}
const MAX = +opt('max', 12);
const EXC = new Set((process.env.MOTOR_EXCLUDE || '').split(',').map(s => s.trim()).filter(Boolean));
const neexclus = r => !EXC.size || !(EXC.has(r.bo) || EXC.has(r.id));
if (EXC.size) console.log('[MOTOR_EXCLUDE activ: ' + EXC.size + ' decizii scoase din rezultate]');

if (flag('diag')) {
  console.log('MOTOR DE ARGUMENTE — baza găsită în: ' + dir);
  for (const [n, db] of [['baza.db', baza], ['texte.db', texte]]) {
    if (!db) { console.log(`  ${n}: LIPSEȘTE`); continue; }
    console.log(`  ${n}:`);
    for (const t of tables(db)) { let c = '?'; try { c = db.prepare(`SELECT count(*) n FROM "${t}"`).get().n; } catch (e) { c = 'n/a'; } console.log(`    ${t.padEnd(16)} ${String(c).padStart(8)}  [${cols(db, t).join(', ')}]`); }
  }
  process.exit(0);
}

if (opt('doc')) {
  if (!texte) { console.error('texte.db lipsește din ' + dir); process.exit(3); }
  const id = opt('doc');
  if (EXC.has(id)) { console.error('Decizia „' + id + '" este exclusă (MOTOR_EXCLUDE).'); process.exit(1); }
  const row = texte.prepare('SELECT * FROM doc WHERE id = ? OR citare LIKE ? LIMIT 1').get(id, '%' + id + '%');
  if (row && EXC.has(row.id)) { console.error('Decizia este exclusă (MOTOR_EXCLUDE).'); process.exit(1); }
  if (!row) { console.error('Nicio hotărâre cu id/citare „' + id + '". Caută întâi cu --integral sau fără opțiuni.'); process.exit(1); }
  const text = decode(row.text);
  console.log(`# ${row.citare || row.id} | organ: ${row.organ || '?'} | an: ${row.an || '?'} | soluție: ${row.solutie || '?'} | ${text.length} caractere`);
  if (row.original) console.log('# sursa: ' + row.original);
  if (opt('around')) { const s = sectiune(text, opt('around')); if (s) console.log('# ' + s); console.log('\n' + around(text, opt('around'), 1600)); process.exit(0); }
  const SIZE = 12000, n = Math.max(1, Math.ceil(text.length / SIZE)), k = Math.min(n, Math.max(1, +opt('chunk', 1)));
  console.log(`# segment ${k} din ${n}${n > 1 ? ' — citește-le pe TOATE (--chunk 2 …) înainte de a cita' : ''}\n`);
  console.log(text.slice((k - 1) * SIZE, k * SIZE));
  process.exit(0);
}

if (opt('integral')) {
  if (!texte) { console.error('texte.db lipsește din ' + dir); process.exit(3); }
  const q = opt('integral');
  const organ = opt('organ'), din = +opt('din', 0);
  let sql = 'SELECT d.rowid r, d.id, d.organ, d.an, d.data, d.citare, d.solutie, d.text FROM ftx JOIN doc d ON d.rowid = ftx.rowid WHERE ftx MATCH ?';
  const p = [ftsQuery(q)];
  if (organ) { sql += ' AND upper(d.organ) LIKE ?'; p.push('%' + organ.toUpperCase() + '%'); }
  if (din) { sql += ' AND d.an >= ?'; p.push(din); }
  sql += ' ORDER BY bm25(ftx) LIMIT ?'; p.push(MAX);
  const rows = texte.prepare(sql).all(...p).filter(neexclus);
  console.log(`MOTOR (text integral) — „${q}" → ${rows.length} hotărâri${rows.length === MAX ? ' (limită; restrânge sau --max)' : ''}\n`);
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.citare || r.id} | ${r.organ || '?'} | ${r.an || ''} | soluție: ${r.solutie || '?'} | id: ${r.id}\n   ${around(decode(r.text), q, 300)}\n`));
  if (rows.length) console.log('→ Înainte de a cita: node scripts/motor.js --doc <id> --around "<frază>" — verifică VOCEA (considerentele organului, nu susținerile părții).');
  process.exit(0);
}

if (opt('teze')) {
  if (!baza) { console.error('baza.db lipsește din ' + dir); process.exit(3); }
  const ws = fold(opt('teze')).split(/\s+/).filter(w => w.length > 2);
  const all = baza.prepare('SELECT id, teza, context, confirmari, desfiintari, are_instanta, are_cjue, variante, articole, surse FROM teze').all();
  const hit = all.filter(r => { const ft = fold(r.teza + ' ' + (r.context || '')); return ws.every(w => ft.includes(w)); })
    .sort((a, b) => (b.confirmari - b.desfiintari) - (a.confirmari - a.desfiintari)).slice(0, MAX);
  console.log(`MOTOR (teze) — „${opt('teze')}" → ${hit.length} teze\n`);
  hit.forEach((r, i) => console.log(`${i + 1}. ${String(r.teza).replace(/\s+/g, ' ').slice(0, 420)}\n   confirmări: ${r.confirmari} | desființări: ${r.desfiintari} | variante: ${r.variante} | instanță: ${r.are_instanta ? 'da' : 'nu'} | CJUE: ${r.are_cjue ? 'da' : 'nu'} | id teză: ${r.id}\n   norme: ${String(r.articole || '').slice(0, 200)}\n`));
  console.log('→ O teză e un punct de pornire: ia unitățile ei (caută formularea cu motor.js "<termeni>") și verifică fiecare decizie înainte de a o cita.');
  process.exit(0);
}
if (opt('vecini')) {
  if (!baza) { console.error('baza.db lipsește din ' + dir); process.exit(3); }
  const rows = baza.prepare('SELECT u.id, u.citare, u.organ, u.bo, u.solutie, u.verdict, u.citabil, u.text, v.apropiere FROM vecini v JOIN unitati u ON u.id = v.vecin WHERE v.unitate = ? ORDER BY v.apropiere DESC LIMIT ?').all(opt('vecini'), MAX);
  const st = soartaStmt();
  console.log(`MOTOR (vecini) — considerente apropiate de ${opt('vecini')} → ${rows.length}\n`);
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.citare} | soluție: ${r.solutie || '?'} | verdict: ${r.verdict || '—'} | citabil: ${r.citabil} | id: ${r.id} | hotărâre: ${r.bo}${soarta(st, r.id)}\n   ${decode(r.text).replace(/\s+/g, ' ').slice(0, 420)}…\n`));
  process.exit(0);
}

if (opt('confrunta')) {
  if (!baza) { console.error('baza.db lipsește din ' + dir); process.exit(3); }
  const teza = opt('confrunta');
  const STOP = new Set('care pentru prin este sunt fost fiind acest aceasta aceste acestei acestui dintre asupra catre fara doar decat intr intre potrivit conform privind astfel avand fata cand daca numai precum unui unei unor altor orice toate poate trebuie caz cazul mod modul'.split(' '));
  const ws = [...new Set(fold(teza).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)))].slice(0, 14);
  if (ws.length < 2) { console.error('Scrie teza în cel puțin câteva cuvinte de conținut.'); process.exit(2); }
  // radacina cuvantului (fara ultimele 1-2 litere) + terminatie libera: „justificarea" prinde „justificat", „justificare"
  const stem = w => (w.length > 7 ? w.slice(0, -2) : w.length > 5 ? w.slice(0, -1) : w);
  const fq = ws.map(w => '"' + stem(w) + '"*').join(' OR ');
  let sql = "SELECT u.id, u.organ, u.bo, u.citare, u.citabil, u.verdict, u.text FROM fts JOIN unitati u ON u.rowid = fts.rowid" + (opt('norma') ? ' JOIN norme n ON n.unitate = u.id' : '') + " WHERE fts MATCH ? AND u.fel = 'motivare'";
  const pp = [fq];
  if (opt('norma')) { sql += ' AND n.norma LIKE ?'; pp.push('%' + opt('norma').replace(/Legea nr\.\s*/i, 'L.').replace(/\s+/g, '%') + '%'); }
  if (opt('organ')) { sql += ' AND upper(u.organ) LIKE ?'; pp.push('%' + opt('organ').toUpperCase() + '%'); }
  if (opt('din')) { sql += ' AND (u.bo >= ? OR substr(u.data, -4) >= ?)'; pp.push('BO' + opt('din'), String(opt('din'))); }
  sql += ' ORDER BY bm25(fts) LIMIT 400';
  let rows; try { rows = baza.prepare(sql).all(...pp).filter(neexclus); } catch (e) { console.error('Interogare respinsă: ' + e.message); process.exit(1); }
  // reordonare: cate cuvinte ale tezei apar efectiv in considerent
  for (const r of rows) { r.tx = decode(r.text); const ft = fold(r.tx); r.cov = ws.filter(w => ft.includes(stem(w))).length; }
  rows.sort((a, b) => b.cov - a.cov);
  const prag = Math.max(2, Math.ceil(ws.length * 0.5));
  const seenBo = new Set(); const uniq = rows.filter(r => r.cov >= prag && !seenBo.has(r.bo) && seenBo.add(r.bo));
  const cuV = uniq.filter(r => r.verdict === 'primit' || r.verdict === 'respins').slice(0, 40), ne = uniq.filter(r => !r.verdict).slice(0, 20);
  const top = cuV.concat(ne);
  const pr = cuV.filter(r => r.verdict === 'primit'), re = cuV.filter(r => r.verdict === 'respins');
  const nv = pr.length + re.length; const maj = Math.max(pr.length, re.length);
  const lectura = nv < 5 ? 'PUȚINE considerente cu verdict marcat — fără concluzie statistică; citește spețele' : maj / nv >= 0.8 ? `CONVERGENTĂ: în ${maj} din ${nv} decizii apropiate, critica formulată ACOLO a fost ${pr.length > re.length ? 'PRIMITĂ' : 'RESPINSĂ'}. Atenție la sens: critica de acolo poate fi a ofertantului respins ori a unui concurent — vezi în fiecare speță de ce parte a tezei tale stă` : `ÎMPĂRȚITĂ (${pr.length} primite, ${re.length} respinse) — soarta depinde de starea de fapt: citește ambele tabere și spune ce le desparte`;
  console.log(`CONFRUNTARE CU PRACTICA — „${teza}"${opt('norma') ? ' | ' + opt('norma') : ''}\n${top.length} decizii apropiate (min. ${prag} din ${ws.length} cuvinte ale tezei) · cu verdict: ${nv}\nPRACTICA: ${lectura}\n`);
  const stS = soartaStmt(); const N = +opt('max', 3);
  const show = (titlu, arr) => { if (!arr.length) { console.log(titlu + ': —\n'); return; } console.log(titlu + ':'); arr.slice(0, N).forEach(r => console.log(`  • ${r.citare}${r.citabil ? '' : ' [fără dată — ia-o din hotărâre]'} | hotărâre: ${r.bo}${soarta(stS, r.id)}${suspecta(r)}\n    ${around(r.tx, ws.map(stem).join(' '), 230)}\n`)); };
  show('CRITICA PRIMITĂ', pr); show('CRITICA RESPINSĂ', re); show('FĂRĂ VERDICT MARCAT (de citit pentru sens)', ne.filter(r => r.organ !== 'CNSC').concat(ne.filter(r => r.organ === 'CNSC')));
  console.log('CUM SE FOLOSEȘTE: (1) citește contextul fiecărui pasaj pe care te sprijini: motor.js --doc <hotărâre> --around "<frază>"; (2) notează în harta cauzei, la „practica", cel puțin o decizie favorabilă și una contrară, cu pasaj exact — unealta le verifică în bază; (3) practica convergentă nimerește soarta criticii în ~9 cazuri din 10 (măsurat pe bază), cea împărțită nu prezice nimic: acolo decide starea de fapt.');
  process.exit(0);
}

if (flag('rate')) {
  if (!baza) { console.error('baza.db lipsește din ' + dir); process.exit(3); }
  const qq = positional.join(' ').trim(); if (!qq) { console.error('Folosire: node scripts/motor.js --rate "<termeni>"'); process.exit(2); }
  const fq = ftsQuery(qq);
  const tot = baza.prepare('SELECT count(*) n FROM fts WHERE fts MATCH ?').get(fq).n;
  const v = baza.prepare("SELECT CASE WHEN u.organ = 'CNSC' THEN 'CNSC' ELSE 'instanță' END o, u.verdict v, count(*) n FROM fts JOIN unitati u ON u.rowid = fts.rowid WHERE fts MATCH ? AND u.verdict IS NOT NULL GROUP BY 1, 2").all(fq);
  const s = baza.prepare('SELECT c.soarta s, count(DISTINCT u.bo) n FROM fts JOIN unitati u ON u.rowid = fts.rowid JOIN control c ON c.unitate = u.id WHERE fts MATCH ? GROUP BY 1 ORDER BY 2 DESC').all(fq);
  console.log(`MOTOR (rate) — „${qq}": ${tot} considerente potrivite\n`);
  for (const o of ['CNSC', 'instanță']) {
    const r = v.filter(x => x.o === o); const sum = r.reduce((a, x) => a + x.n, 0);
    if (!sum) { console.log(`  ${o}: niciun considerent cu verdict marcat`); continue; }
    const g = k => (r.find(x => x.v === k) || { n: 0 }).n;
    console.log(`  ${o}: critica PRIMITĂ în ${g('primit')} · RESPINSĂ în ${g('respins')} · mixt ${g('mixt')}  (din ${sum} cu verdict marcat → primite ${Math.round(g('primit') / sum * 100)}%)`);
  }
  if (s.length) console.log('  Deciziile CNSC potrivite, ajunse la instanță: ' + s.map(x => `${x.s.replace(/_/g, ' ')} ${x.n}`).join(' · '));
  console.log('\nCUM SE CITEȘTE: orientare, nu predicție. Verdictul e marcat doar la o parte din considerente; termenii prind și spețe cu altă stare de fapt;');
  console.log('la instanță ajung mai ales cauzele discutabile. Spune utilizatorului cifra împreună cu aceste limite și citește 3-5 dintre spețe înainte de orice apreciere a șanselor.');
  process.exit(0);
}

const q = positional.join(' ').trim();
if (!q && !opt('norma')) { console.error('Folosire: node scripts/motor.js "<termeni>" [--organ CNSC|CA] [--din 2021] [--verdict admis] [--max 12] | --integral "<termeni>" | --doc <id> [--around "frază"] | --diag'); process.exit(2); }
if (!baza) { console.error('baza.db lipsește din ' + dir + ' — folosește --integral (texte.db).'); process.exit(3); }
const uc = cols(baza, 'unitati');
const has = c => uc.includes(c);
const SEL = 'u.id, u.organ, u.bo, u.data, u.citare, u.citabil, u.solutie, u.verdict, u.fel, u.autor, u.text';
let sql, p;
if (opt('norma')) {
  // cautare pe articol: forma din baza e „art. 210 alin. (3) L.98/2016" / „art. 134 alin. (5) HG 395/2016"
  const nq = '%' + opt('norma').replace(/Legea nr\.\s*/i, 'L.').replace(/\s+/g, '%') + '%';
  if (q) { sql = `SELECT DISTINCT ${SEL} FROM fts JOIN unitati u ON u.rowid = fts.rowid JOIN norme n ON n.unitate = u.id WHERE fts MATCH ? AND n.norma LIKE ?`; p = [ftsQuery(q), nq]; }
  else { sql = `SELECT DISTINCT ${SEL} FROM norme n JOIN unitati u ON u.id = n.unitate WHERE n.norma LIKE ?`; p = [nq]; }
} else { sql = `SELECT ${SEL} FROM fts JOIN unitati u ON u.rowid = fts.rowid WHERE fts MATCH ?`; p = [ftsQuery(q)]; }
if (flag('citabil')) sql += ' AND u.citabil = 1';
if (opt('organ') && has('organ')) { sql += ' AND upper(u.organ) LIKE ?'; p.push('%' + opt('organ').toUpperCase() + '%'); }
if (opt('verdict') && has('verdict')) { sql += ' AND lower(u.verdict) LIKE ?'; p.push('%' + opt('verdict').toLowerCase() + '%'); }
if (opt('fel') && has('fel')) { sql += ' AND lower(u.fel) LIKE ?'; p.push('%' + opt('fel').toLowerCase() + '%'); }
// unitatile CNSC nu au data (NULL): anul se filtreaza pe buletin (BO<an>_<nr>), nu pe data
if (opt('din')) { const an = +opt('din'); const conds = []; if (has('bo')) { conds.push("u.bo >= ?"); p.push('BO' + an); } if (has('data')) { conds.push("substr(u.data, -4) >= ?"); p.push(String(an)); } if (conds.length) sql += ' AND (' + conds.join(' OR ') + ')'; }
sql += (opt('norma') && !q ? ' ORDER BY u.citabil DESC, u.bo DESC' : ' ORDER BY bm25(fts)') + ' LIMIT ?'; p.push(MAX);
let rows;
try { rows = baza.prepare(sql).all(...p).filter(neexclus); } catch (e) { console.error('Interogare respinsă de FTS5: ' + e.message + '\nScrie cuvinte simple sau sintaxă FTS5 validă ("frază exactă", a OR b, NEAR(a b, 8)).'); process.exit(1); }
const st = soartaStmt();
console.log(`MOTOR (considerente) — ${opt('norma') ? 'norma „' + opt('norma') + '" ' : ''}${q ? '„' + q + '"' : ''} → ${rows.length} unități${rows.length === MAX ? ' (limită; restrânge sau --max)' : ''}\n`);
rows.forEach((r, i) => {
  const meta = [`soluția cauzei: ${r.solutie || '?'}`, r.verdict ? `critica: ${r.verdict}` : null, `fel: ${r.fel}`, `voce: ${r.autor}`, r.citabil ? null : 'NECITABIL ca atare (lipsește data — ia-o din hotărâre)', `hotărâre: ${r.bo}`, `id: ${r.id}`].filter(Boolean).join(' | ');
  const tx = decode(r.text);
  console.log(`${i + 1}. ${r.citare || r.bo || r.id}\n   ${meta}${soarta(st, r.id)}${suspecta(r)}\n   ${q ? around(tx, q, 360) : tx.replace(/\s+/g, ' ').slice(0, 700) + '…'}\n`);
});
if (rows.length) {
  console.log('→ ÎNAINTE DE A CITA un pasaj:');
  console.log('  1. verifică în hotărârea integrală că e vocea ORGANULUI, nu redarea susținerilor părții:  node scripts/motor.js --doc <BO…/id> --around "<frază din pasaj>"');
  console.log('  2. citează decizia (număr sau buletin + dată), nu numărul contestației și nu dosarul; în Word, identificarea stă în nota de subsol;');
  console.log('  3. aplică testul de potrivire a ratio-ului (harta-combatere.md) — tema comună nu ajunge.');
} else console.log('Niciun rezultat. Încearcă mai puțini termeni, un sinonim, sau --integral (textul integral al hotărârilor).');
