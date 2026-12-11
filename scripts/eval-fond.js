#!/usr/bin/env node
/*
 * eval-fond.js — banc de probă pentru CORECTITUDINEA PE FOND: cazuri „oarbe" tăiate din decizii reale.
 *
 * Fiecare decizie CNSC are două părți: redarea susținerilor părților și analiza proprie a Consiliului,
 * cu soluția. ATENȚIE la graniță: formula „Consiliul … constată următoarele" vine imediat după petit,
 * iar susținerile sunt redate DUPĂ ea. Granița corectă este începutul analizei proprii („Din examinarea
 * materialului probator …, Consiliul reține următoarele", „Din analiza susținerilor părților …").
 * (Prima rulare, 11.12.2026, a tăiat la prima formulă și a produs cazuri care conțineau doar petitul.) Unealta ia decizii pentru care baza știe și soarta la
 * curtea de apel, le taie la graniță și scrie:
 *     caz-<id>.orb.txt     ce a avut Consiliul în față (fără considerente, fără soluție)
 *     caz-<id>.cheie.txt   considerentele, soluția și ce a hotărât instanța
 * Analiza se face pe fișierul orb, într-o sesiune care NU vede cheia; apoi se compară cu cheia după
 * grila din eval/fond/grader.md. Așa se măsoară dacă o schimbare a skill-ului face analiza mai
 * corectă pe fond, nu doar mai bine scrisă.
 *
 *   node scripts/eval-fond.js --genereaza 10 --out <folder în afara skill-ului> [--soarta desfiintata|mentinuta] [--seed 7]
 */
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const argv = process.argv.slice(2); const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const N = +opt('genereaza', 0), OUT = opt('out'), SOARTA = opt('soarta', ''), SEED = +opt('seed', 1), DIN = +opt('din', 0), MAXC = +opt('max-car', 200000);
if (!N || !OUT) { console.error('Folosire: node scripts/eval-fond.js --genereaza N --out <folder> [--soarta desfiintata|mentinuta] [--seed 1]'); process.exit(2); }
if (path.resolve(OUT).toLowerCase().startsWith(path.resolve(__dirname, '..').toLowerCase())) { console.error('Scrie cazurile ÎN AFARA folderului skill-ului (nu intră în repo).'); process.exit(2); }
const cand = [process.env.MOTOR_ARGUMENTE && path.join(process.env.MOTOR_ARGUMENTE, '_app', 'date'), process.env.MOTOR_ARGUMENTE && path.join(process.env.MOTOR_ARGUMENTE, 'cod-si-baze', '_app', 'date'), 'C:\\Baza de date\\_app\\date', ...'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(L => L + ':\\Motor-argumente\\cod-si-baze\\_app\\date')].filter(Boolean);
const dir = cand.find(d => { try { return fs.existsSync(path.join(d, 'baza.db')) && fs.existsSync(path.join(d, 'texte.db')); } catch (e) { return false; } });
if (!dir) { console.error('Baza de jurisprudență nu e conectată (vezi motor.js --diag).'); process.exit(3); }
const emit = process.emitWarning; process.emitWarning = (w, ...r) => (/SQLite/i.test(String(w)) ? undefined : emit.call(process, w, ...r));
const { DatabaseSync } = require('node:sqlite');
const baza = new DatabaseSync(path.join(dir, 'baza.db'), { readOnly: true }), texte = new DatabaseSync(path.join(dir, 'texte.db'), { readOnly: true });
let sql = "SELECT u.bo, min(c.soarta) soarta, min(c.citare) hot, group_concat(DISTINCT c.citare) toate FROM control c JOIN unitati u ON u.id = c.unitate WHERE u.organ = 'CNSC' AND c.soarta NOT IN ('de_verificat')";
if (SOARTA) sql += " AND c.soarta LIKE '" + SOARTA.replace(/[^a-z_]/gi, '') + "%'";
if (DIN) sql += " AND u.bo >= 'BO" + DIN + "'";
sql += ' GROUP BY u.bo HAVING count(DISTINCT c.soarta) = 1 ORDER BY u.bo';
const rows = baza.prepare(sql).all();
let seed = SEED; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
fs.mkdirSync(OUT, { recursive: true });
const MARK = /(CONSILIUL NAȚIONAL DE SOLUȚIONARE A CONTESTAȚIILOR,?\s*)?asupra cauzei de fa[țţ][ăa],?\s*constat[ăa]\s*(urm[ăa]toarele)?\s*:?/i;
const fold = s => s.toLowerCase().replace(/[şș]/g, 's').replace(/[ţț]/g, 't').replace(/[ăâ]/g, 'a').replace(/î/g, 'i'); // păstrează lungimea
const ANALIZA = /(din examinarea (materialului probator|inscrisurilor|documentelor|actelor)|analizand (sustinerile|criticile|actele|documentele|contestati|cauza|cele|aspectele|materialul)|examinand (sustinerile|materialul|actele|documentele|contestati|criticile)|luand in considerare (sustinerile|aspectele|cele|motivele|actele)|vazand (sustinerile|actele|documentele)|fata de sustinerile partilor|procedand la (solutionarea|analiza)|trecand la solutionarea|din analiza (documentelor|actelor|sustinerilor|dosarului))[^.]{0,260}?consiliul[^.]{0,120}?(retine|constata|apreciaza|urmatoarele)/g;
let k = 0;
for (const r of rows) {
  if (k >= N) break;
  const d = texte.prepare('SELECT id, citare, text, solutie FROM doc WHERE id = ?').get(r.bo); if (!d) continue;
  let t; try { t = zlib.inflateSync(Buffer.from(d.text)).toString('utf8'); } catch (e) { continue; }
  const m = MARK.exec(t); if (!m || t.length < 12000 || t.length > MAXC) continue;
  const ft = fold(t); ANALIZA.lastIndex = m.index + 1500; const g = ANALIZA.exec(ft);
  if (!g) continue;                                    // fără început identificabil al analizei proprii
  const cut = g.index; if (cut / t.length < 0.25 || cut / t.length > 0.85 || t.length - cut < 4000) continue;
  const orb = t.slice(0, cut).trim(), cheie = t.slice(cut).trim();
  // de exclus din căutări: decizia însăși, TOATE hotărârile de instanță legate de ea și orice hotărâre care
  // îi citează numărul (prima rulare a lăsat să treacă o a doua hotărâre a curții din aceeași cauză)
  const exc = new Set([d.id]); for (const m2 of String(r.toate || '').matchAll(/cod RJ ([0-9a-z]+)/gi)) exc.add(m2[1]);
  const nrd = (/nr\.\s*(\d{1,5})\/(C\d{1,2})\/([\d]+)/.exec(d.citare || '') || []).slice(1);
  if (nrd.length === 3) { try { for (const x of texte.prepare('SELECT d.id FROM ftx JOIN doc d ON d.rowid = ftx.rowid WHERE ftx MATCH ? LIMIT 20').all('"' + nrd.join(' ') + '"')) exc.add(x.id); } catch (e) { /* fără potriviri */ } }
  // hotărârile din aceeași cauză reproduc aceleași fapte: orice document care conține o secvență de 9 cuvinte
  // consecutive din caz (din 14 mostre) e socotit „din aceeași cauză" și exclus
  const cuv = orb.replace(/[^A-Za-zĂÂÎȘȚăâîșț0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  for (let s = 0; s < 14; s++) {
    const i0 = Math.floor((s + 0.5) / 14 * Math.max(1, cuv.length - 9)); const fraza = cuv.slice(i0, i0 + 9);
    if (fraza.length < 9 || fraza.some(w => w.length < 2) || fraza.filter(w => w.length > 5).length < 4) continue;
    try { for (const x of texte.prepare('SELECT d.id FROM ftx JOIN doc d ON d.rowid = ftx.rowid WHERE ftx MATCH ? LIMIT 8').all('"' + fraza.join(' ') + '"')) exc.add(x.id); } catch (e) { /* frază nepotrivită pentru FTS */ }
  }
  fs.writeFileSync(path.join(OUT, `caz-${d.id}.exclude.txt`), [...exc].join(','), 'utf8');
  fs.writeFileSync(path.join(OUT, `caz-${d.id}.orb.txt`), `CAZ ORB ${d.id}\nAi în față ce a avut Consiliul: contestația, punctul de vedere, intervențiile. NU ai considerentele și nici soluția.\nSarcina: pentru FIECARE critică spune dacă e întemeiată, pe ce temei (articol verificat), ce document ar decide și ce soluție se impune; marchează certitudinea. Nu căuta decizia în nicio bază.\n\n${orb}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT, `caz-${d.id}.cheie.txt`), `CHEIE ${d.id} — ${d.citare}\nSoluția Consiliului: ${d.solutie || '?'}\nSoarta la instanță: ${String(r.soarta).replace(/_/g, ' ')} — ${r.hot}\n\n${cheie}\n`, 'utf8');
  k++; console.log(`  caz-${d.id}  | ${t.length} caractere | soluție: ${d.solutie || '?'} | la instanță: ${String(r.soarta).replace(/_/g, ' ')}`);
}
console.log(`\n${k} cazuri scrise în ${OUT}. Analiza se face pe *.orb.txt într-o sesiune care nu vede *.cheie.txt; notarea după eval/fond/grader.md.`);
